/**
 * An in-memory stand-in for apps/api's night and Square up routes (apps/api/src/modules/night and
 * squareup), for screen tests. It follows the contract in packages/contracts: every request body is
 * parsed with the route's own schema and every answer is checked against the route's response
 * schema, so a screen that sends a wrong shape fails here the way it would fail on the server.
 * Made-up people only (packages/fixtures ids).
 *
 * `routed(base, as)` gives a client that answers the night and Square up routes here and sends every
 * other route on to `base` (the Plan fake). `as` is who is calling.
 */
import { ApiCallError, HOME_SAFE_ASK_EVERY_MIN, billChangedWords, routes, type Client, type RouteName, type SeenShare } from "@tonightly/contracts";
import { confirmReceived, markPaid, newShare, notReceived, recordReminder, waive, type Share } from "../logic/split";
import { squareUp as b23 } from "../logic/b23/squareup";

/** What a route's zod schema offers us here. */
interface Parser {
  parse(x: unknown): unknown;
}

const NIGHT_ROUTES = ["getNight", "nightHere", "nightHomeSafe", "nightAskHomeSafe", "nightWent", "getSquareUp", "createSquareUp", "squareUpShare", "squareUpPosted", "discardSquareUp", "listPlanGuests"] as const;
type NightRoute = (typeof NIGHT_ROUTES)[number];

interface Mark { hereAt: string | null; homeSafeAt: string | null; went: boolean | null }
interface Su {
  id: string; collectorId: string; mode: "even" | "custom" | "by_item"; status: "open" | "settled"; payTo: string | null;
  venueName: string | null; total: number; tip: number; order: string[]; shares: Share[]; paidIn: Record<string, "mpesa" | "cash">; postedAt: string | null; createdAt: string;
  payerGone?: boolean;
  /** Parts of members who deleted their account (pxleftshare). */
  left?: string[];
}

const err = (status: number, code: string, message: string) => new ApiCallError(status, code as never, message);

export function fakeNightApi(o: { members: string[]; now?: () => number; states?: Record<string, "in" | "maybe" | "out">; startsAt?: number; guests?: string[];
  /** Guests who came by the plan link: not members, listed to `organiser` only. */
  linkGuests?: Array<{ guestId: string; firstName: string; state: "invited" | "in" | "out"; approved?: boolean }>;
  organiser?: string;
}) {
  const now = o.now ?? Date.now;
  const marks = new Map<string, Mark>();
  let su: Su | null = null;
  let seq = 0;
  const log: Array<{ name: string; as: string; req: unknown }> = [];
  const failures = new Map<string, Array<ApiCallError>>();
  let offline = false;

  const iso = () => new Date(now()).toISOString();
  const mark = (id: string) => marks.get(id) ?? { hereAt: null, homeSafeAt: null, went: null };

  function nightView(planId: string, as: string) {
    const rows = [...marks.entries()].filter(([id]) => o.members.includes(id));
    const list = (pick: (m: Mark) => string | null) =>
      rows.filter(([, m]) => pick(m)).sort((a, b) => pick(a[1])!.localeCompare(pick(b[1])!)).map(([userId, m]) => ({ userId, at: pick(m)! }));
    const me = mark(as);
    return {
      planId,
      here: list((m) => m.hereAt),
      homeSafe: list((m) => m.homeSafeAt),
      went: { yes: rows.filter(([, m]) => m.went === true).length, no: rows.filter(([, m]) => m.went === false).length },
      me,
      ask: askedAt === null ? null : { lastAt: new Date(askedAt).toISOString(), nextAt: new Date(askedAt + HOME_SAFE_ASK_EVERY_MIN * 60_000).toISOString(), toMe: lastTo.includes(as) },
    };
  }
  // "Home safe?" asks (T42).
  let askedAt: number | null = null;
  const notified: string[] = [];
  let lastTo: string[] = [];
  const stateOf = (id: string) => o.states?.[id] ?? "in";

  function suView(as: string) {
    void as;
    if (!su) return { squareUp: null };
    const total = su.total;
    return {
      squareUp: {
        id: su.id, planId: PLAN_OF(), collectorId: su.payerGone ? null : su.collectorId, mode: su.mode, status: su.status, currency: "KES" as const,
        payTo: su.status === "open" && su.payTo && !su.payerGone ? { kind: "mpesa" as const, number: su.payTo } : null,
        venueName: su.venueName, billShillings: total - su.tip, tipShillings: su.tip, totalShillings: total,
        lines: su.order.map((id) => {
          const s = su!.shares.find((x) => x.memberId === id)!;
          const g = o.linkGuests?.find((x) => x.guestId === id);
          return { userId: id, share: s.amount, due: s.amount, state: s.state, remindersSent: s.remindersSent, paidIn: su!.paidIn[id] ?? null, guest: !!g, name: g?.firstName ?? null, ...(su!.left?.includes(id) ? { left: true } : {}), ...((su as { notArrived?: Record<string, "mpesa" | "cash"> }).notArrived?.[id] ? { notArrived: (su as { notArrived?: Record<string, "mpesa" | "cash"> }).notArrived![id] } : {}) };
        }),
        postedAt: su.postedAt, createdAt: su.createdAt, ...(su.payerGone ? { payerGone: true } : {}),
      },
    };
  }
  let planId = "";
  const PLAN_OF = () => planId;

  function handle(as: string, name: NightRoute, req: { params?: Record<string, string>; body?: unknown }): unknown {
    planId = req.params?.planId ?? planId;
    if (!o.members.includes(as)) throw err(403, "forbidden", "You're not in this Plan.");
    switch (name) {
      case "getNight":
        return nightView(planId, as);
      case "nightHere": {
        const m = mark(as);
        marks.set(as, { ...m, hereAt: m.hereAt ?? iso() });
        return nightView(planId, as);
      }
      case "nightHomeSafe": {
        const m = mark(as);
        marks.set(as, { ...m, homeSafeAt: m.homeSafeAt ?? iso() });
        return nightView(planId, as);
      }
      case "nightAskHomeSafe": {
        // As the API: only someone in, once the night has started; one ask per plan per HOME_SAFE_ASK_EVERY_MIN.
        if (o.startsAt !== undefined && now() < o.startsAt) throw err(409, "conflict", "You can ask once the night has started.");
        if (stateOf(as) !== "in") throw err(409, "conflict", "Only people who are in the plan can ask the crew.");
        if (askedAt !== null && now() - askedAt < HOME_SAFE_ASK_EVERY_MIN * 60_000) return { outcome: "too_soon", asked: 0, night: nightView(planId, as) };
        const to = o.members.filter((id) => id !== as && stateOf(id) === "in" && !(o.guests ?? []).includes(id) && !mark(id).homeSafeAt);
        if (!to.length) return { outcome: "nobody_to_ask", asked: 0, night: nightView(planId, as) };
        askedAt = now();
        notified.push(...to);
        lastTo = to;
        return { outcome: "sent", asked: to.length, night: nightView(planId, as) };
      }
      case "nightWent": {
        const m = mark(as);
        marks.set(as, { ...m, went: (req.body as { went: boolean }).went });
        return nightView(planId, as);
      }
      case "listPlanGuests":
        if (as !== (o.organiser ?? o.members[0])) throw err(403, "forbidden", "Only the organiser can see the guests.");
        return { guests: (o.linkGuests ?? []).map((g) => ({ guestId: g.guestId, firstName: g.firstName, state: g.state, kind: "light", theyKnow: true, claimed: false, approved: g.approved !== false })) };
      case "getSquareUp":
        return suView(as);
      case "createSquareUp": {
        const body = routes.createSquareUp.body!.parse(req.body) as { split: { members: string[]; mode: Su["mode"] } & Record<string, unknown>; payToNumber: string; venueName?: string | null };
        if (su?.status === "open" && !su.payerGone) throw err(409, "conflict", "This Plan already has a Square up. Start over first.");
        const members = body.split.members;
        if (members[0] !== as) throw err(400, "bad_request", "The person who paid the bill comes first in the split.");
        if (members.some((m) => !o.members.includes(m) && !o.linkGuests?.some((g) => g.guestId === m && g.approved !== false))) throw err(400, "bad_request", "Someone in the split isn't in this Plan.");
        const result = b23(toInput(body.split));
        su = {
          id: `55555555-0000-4000-8000-${String(++seq).padStart(12, "0")}`, collectorId: as, mode: body.split.mode, status: "open", payTo: body.payToNumber,
          venueName: body.venueName ?? null, total: result.totalShillings, tip: result.tipShillings, order: members,
          shares: result.lines.map((l) => {
            const s = newShare(l.memberId, l.due);
            return l.memberId === as && s.state === "owed" ? confirmReceived(s, { kind: "organiser", memberId: as }) : s;
          }),
          paidIn: {}, postedAt: null, createdAt: iso(),
        };
        return suView(as);
      }
      case "squareUpShare": {
        const { seen } = req.body as { seen?: SeenShare };
        const dueNow = su?.shares.find((s) => s.memberId === req.params!.userId)?.amount ?? null;
        if (seen && (su?.id !== seen.squareUpId || dueNow !== seen.due)) throw err(409, "conflict", billChangedWords(seen, dueNow));
        if (!su || su.payerGone || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        const target = req.params!.userId!;
        const idx = su.shares.findIndex((s) => s.memberId === target);
        if (idx < 0) throw err(404, "not_found", "They're not in this Square up.");
        const action = (req.body as { action: string }).action;
        const own = action === "mark_paid" || (action === "paid_cash" && as !== su.collectorId);
        if (own ? target !== as : as !== su.collectorId) throw err(403, "forbidden", action === "mark_paid" ? "Only the person who owes a share can mark it paid." : "Only the person who paid the bill can do that.");
        const cur = su.shares[idx]!;
        const org = { kind: "organiser" as const, memberId: as };
        try {
          su.shares[idx] =
            action === "mark_paid" || (action === "paid_cash" && target === as) ? markPaid(cur, { kind: "payer", memberId: as }) :
            action === "paid_cash" ? confirmReceived(cur, org) :
            action === "confirm" ? confirmReceived(cur, org) :
            action === "not_received" ? notReceived(cur, org) :
            action === "waive" ? waive(cur, org) :
            recordReminder(cur);
        } catch (e) {
          throw err(409, "conflict", `That can't be done now: ${(e as Error).message}.`);
        }
        const notArrived = ((su as { notArrived?: Record<string, "mpesa" | "cash"> }).notArrived ??= {});
        if (action === "not_received") { notArrived[target] = su.paidIn[target] ?? "mpesa"; delete su.paidIn[target]; }
        else if (action !== "remind") delete notArrived[target];
        if (action === "paid_cash" || action === "mark_paid") su.paidIn[target] = action === "paid_cash" ? "cash" : "mpesa";
        if (su.shares.every((s) => s.state === "confirmed" || s.state === "waived")) su = { ...su, status: "settled", payTo: null };
        return suView(as);
      }
      case "squareUpPosted": {
        if (!su || su.payerGone || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        if (su.collectorId !== as) throw err(403, "forbidden", "Only the person who paid the bill can do that.");
        su.postedAt = su.postedAt ?? iso();
        return suView(as);
      }
      case "discardSquareUp": {
        if (!su || su.payerGone || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        if (su.collectorId !== as) throw err(403, "forbidden", "Only the person who paid the bill can start over.");
        if (su.shares.some((s) => s.memberId !== su!.collectorId && (s.state === "marked_paid" || s.state === "confirmed"))) throw err(409, "conflict", "Someone has already paid, so this Square up can't start over.");
        su = null;
        return { ok: true };
      }
    }
  }

  function call(as: string, name: NightRoute, req: { params?: Record<string, string>; body?: unknown } = {}): unknown {
    const def = routes[name] as { body?: Parser; params?: Parser; response: Parser };
    log.push({ name, as, req });
    if (offline) throw new ApiCallError(0, "network", "Network request failed");
    const queued = failures.get(name);
    if (queued?.length) throw queued.shift()!;
    if (def.body) def.body.parse(req.body);
    if (def.params) def.params.parse(req.params);
    return def.response.parse(handle(as, name, req));
  }

  return {
    log,
    callsTo: (name: NightRoute) => log.filter((l) => l.name === name),
    setOffline(v: boolean) {
      offline = v;
    },
    /** The next `times` calls to this route fail with this error. */
    failNext(name: NightRoute, e: ApiCallError = new ApiCallError(503, "unavailable", "Try again in a moment."), times = 1) {
      failures.set(name, Array.from({ length: times }, () => e));
    },
    /** Someone else's phone acts on the same plan. */
    as(userId: string) {
      return { call: (name: NightRoute, req?: { params?: Record<string, string>; body?: unknown }) => call(userId, name, req) };
    },
    /** The state, for tests to look at. */
    squareUpNow: () => su,
    /** The person who paid leaves the plan with the Square up still open (pf37a). */
    payerGoes() {
      if (su) su = { ...su, payerGone: true };
    },
    /** Someone in the split deletes their account (pxleftshare): their part stays under an id of its own. */
    deletesAccount(userId: string, partId: string) {
      if (su) su = { ...su, left: [...(su.left ?? []), partId], order: su.order.map((x) => (x === userId ? partId : x)), shares: su.shares.map((s) => (s.memberId === userId ? { ...s, memberId: partId } : s)) };
    },
    /** Who got a "Home safe?" notification, once per ask. */
    notified,
    routed(base: Client, as: string): Client {
      return {
        async call(name: RouteName, req?: never) {
          if ((NIGHT_ROUTES as readonly string[]).includes(name)) {
            await Promise.resolve();
            return call(as, name as NightRoute, req as never) as never;
          }
          const out = (await base.call(name, req)) as { plan?: { members?: Array<{ userId: string; kind: string }> } };
          // Guests with no app: the Plan fake has none, so mark them on the way through.
          if (o.guests?.length && out?.plan?.members) {
            out.plan.members = out.plan.members.map((m) => (o.guests!.includes(m.userId) ? { ...m, kind: "guest" } : m));
          }
          return out as never;
        },
      } as Client;
    },
  };
}

function toInput(s: { mode: string } & Record<string, unknown>): Parameters<typeof b23>[0] {
  return s as never;
}
