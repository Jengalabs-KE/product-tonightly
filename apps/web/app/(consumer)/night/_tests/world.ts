// An in-memory stand-in for the plan, night and Square up routes of apps/api, for tests. It follows
// the contract in packages/contracts: every request is parsed with the route's own schemas and every
// answer is checked against the route's response schema, so a page that sends a wrong shape fails here
// the way it would fail on the server. It keeps the API's rules: only approved members of a Plan can
// read it (anyone else gets 404 "No such Plan."), the night opens once the Plan is decided, and only
// the person who owes a share can mark it paid. Made-up people and places only.
import { ApiCallError, HOME_SAFE_ASK_EVERY_MIN, billChangedWords, routes, type Client, type RouteName, type SeenShare } from "@tonightly/contracts";
import { confirmReceived, markPaid, newShare, notReceived, recordReminder, waive, type Share } from "../../../../../../services/payments/src/shares";
import { squareUp as b23, type SquareUpInput } from "../../../../../../services/payments/src/squareup";

export const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
export const WANJIRU = "11111111-1111-4111-8111-111111111111";
export const OTIENO = "22222222-2222-4222-8222-222222222222";
export const ACHIENG = "33333333-3333-4333-8333-333333333333";
export const STRANGER = "99999999-9999-4999-8999-999999999999";
export const PLAN = "44444444-4444-4444-8444-444444444444";
export const PITCH = "55555555-5555-4555-8555-555555555555";
export const PLACE = "66666666-6666-4666-8666-666666666666";
export const NAMES: Record<string, string> = { [ME]: "Amani", [WANJIRU]: "Wanjiru", [OTIENO]: "Otieno", [ACHIENG]: "Achieng" };

/** Saturday 5 December 2026, 7pm to 10pm in Nairobi (UTC+3). */
export const START = Date.parse("2026-12-05T19:00:00+03:00");
export const END = Date.parse("2026-12-05T22:00:00+03:00");

interface Parser { parse(x: unknown): unknown }
type Req = { params?: Record<string, string>; body?: unknown };

export interface WorldOptions {
  status?: string;
  /** Who is in the Plan (approved), organiser first. */
  members?: string[];
  /** Members who are guests with no app: they are never asked. */
  guests?: string[];
  organiser?: string;
  now?: () => number;
  /** Plan without a winner: nothing decided yet. */
  noWinner?: boolean;
  placeFails?: boolean;
  /** The place's own status now; open unless said. */
  placeStatus?: string;
  /** Guests who came by the plan link: not members, listed to the organiser only. */
  linkGuests?: Array<{ id: string; name: string; state?: "invited" | "in" | "out"; approved?: boolean }>;
}

const member = (userId: string, role: "organiser" | "member", state: "in" | "maybe" | "out", guest = false) => ({
  userId, firstName: NAMES[userId] ?? null, photoPath: null, kind: guest ? ("guest" as const) : ("member" as const), role, state, joinedVia: "app" as const,
  joinApproved: true, answered: true, joinedAt: "2026-12-01T08:00:00.000Z",
});

interface Mark { hereAt: string | null; homeSafeAt: string | null; went: boolean | null }
interface Su {
  id: string; collectorId: string; mode: "even" | "custom" | "by_item"; status: "open" | "settled"; payTo: string | null;
  venueName: string | null; total: number; tip: number; order: string[]; shares: Share[]; postedAt: string | null; createdAt: string;
}

const err = (status: number, code: string, message: string) => new ApiCallError(status, code as never, message);

export function makeWorld(o: WorldOptions = {}) {
  const now = o.now ?? (() => START - 3600_000);
  const status = o.status ?? "booked";
  const ids = o.members ?? [ME, WANJIRU, OTIENO, ACHIENG];
  const organiser = o.organiser ?? ids[0]!;
  const marks = new Map<string, Mark>();
  const chat: string[] = [];
  let su: Su | null = null;
  const paidIn = new Map<string, "mpesa" | "cash">();
  const notArrived = new Map<string, "mpesa" | "cash">();
  const linkGuests = o.linkGuests ?? [];
  let seq = 0;
  let offline = false;
  const log: Array<{ name: string; as: string; req: unknown }> = [];
  const failures = new Map<string, ApiCallError[]>();

  const planFor = (as: string) => ({
    id: PLAN, title: "Saturday dinner", occasion: "dinner", kind: "plan", status, crewId: null, cityId: null, areaId: null,
    planDate: "2026-12-05",
    proposedWindow: { start: new Date(START).toISOString(), end: new Date(END).toISOString() },
    agreedWindow: { start: new Date(START).toISOString(), end: new Date(END).toISOString() },
    deadline: null, extended: false,
    settings: { anonymousPitches: false, openVoting: true, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
    linkCode: "abc123", keycode: null, organiserId: organiser,
    myRole: as === organiser ? "organiser" : "member", myState: "in",
    members: ids.map((id, i) => member(id, id === organiser ? "organiser" : "member", i === 3 ? "maybe" : "in", (o.guests ?? []).includes(id))),
    pitchAllowance: { limit: 3, used: 1, left: 2 }, version: 4, createdAt: "2026-12-01T08:00:00.000Z",
  });
  const pitch = () => ({
    id: PITCH, placeId: PLACE, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags: [], status: "active",
    target: { name: "Saffron Yard", category: "food", areaId: null, priceBand: 2, pricePerHeadMinor: 180000, currency: "KES", startsAt: null, label: "verified", placeStatus: o.placeStatus ?? "open" },
    pitchedBy: null, mine: false, createdAt: "2026-12-01T09:00:00.000Z",
  });
  const result = () => ({
    planId: PLAN, status: o.noWinner ? "no_pitches" : "decided", winningPitchId: o.noWinner ? null : PITCH, runnerUpIds: [], reasons: [], summary: null, help: null,
    lockedHow: "organiser", tieBreak: null, tieMessage: null, canPickOther: false, needsOrganiserConfirm: false, organiserConfirmed: true,
    scores: [], engineVersion: "test", lockedAt: "2026-12-02T08:00:00.000Z",
  });
  const place = () => ({
    id: PLACE, name: "Saffron Yard", category: "food", subcategory: "grill", location: { lat: -1.2641, lng: 36.8029 }, areaId: null, priceBand: 2,
    pricePerHeadMinor: 180000, currency: "KES", status: o.placeStatus ?? "open", isClaimed: true, distanceM: null,
    address: "12 Riverside Lane, Westlands", cityId: null, phone: "+254000000111", whatsapp: "+254000000222", website: null, instagram: null,
    hours: null, bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null,
    credits: [{ source: "OpenStreetMap", licence: "ODbL", attribution: "© OpenStreetMap contributors" }],
  });

  const iso = () => new Date(now()).toISOString();
  const mark = (id: string) => marks.get(id) ?? { hereAt: null, homeSafeAt: null, went: null };
  function nightView(as: string) {
    const rows = [...marks.entries()].filter(([id]) => ids.includes(id));
    const list = (pick: (m: Mark) => string | null) => rows.filter(([, m]) => pick(m)).sort((a, b) => pick(a[1])!.localeCompare(pick(b[1])!)).map(([userId, m]) => ({ userId, at: pick(m)! }));
    const ask = askedAt === null ? null : { lastAt: new Date(askedAt).toISOString(), nextAt: new Date(askedAt + HOME_SAFE_ASK_EVERY_MIN * 60_000).toISOString() };
    return { planId: PLAN, here: list((m) => m.hereAt), homeSafe: list((m) => m.homeSafeAt), went: { yes: 0, no: 0 }, me: mark(as), ask };
  }
  // "Home safe?" asks (T42), as the API keeps them: one per Plan per HOME_SAFE_ASK_EVERY_MIN minutes.
  let askedAt: number | null = null;
  const notified: string[] = [];
  const stateOf = (id: string) => (ids.indexOf(id) === 3 ? "maybe" : "in");
  function askCrew(as: string) {
    if (!decided()) throw err(409, "conflict", "This Plan isn't decided yet. The night starts once it is.");
    if (now() < START && status !== "happened") throw err(409, "conflict", "You can ask once the night has started.");
    if (stateOf(as) !== "in") throw err(409, "conflict", "Only people who are in the plan can ask the crew.");
    if (askedAt !== null && now() - askedAt < HOME_SAFE_ASK_EVERY_MIN * 60_000) return { outcome: "too_soon", asked: 0, night: nightView(as) };
    const to = ids.filter((id) => id !== as && stateOf(id) === "in" && !(o.guests ?? []).includes(id) && !mark(id).homeSafeAt);
    if (!to.length) return { outcome: "nobody_to_ask", asked: 0, night: nightView(as) };
    askedAt = now();
    notified.push(...to);
    return { outcome: "sent", asked: to.length, night: nightView(as) };
  }
  function suView() {
    if (!su) return { squareUp: null };
    return {
      squareUp: {
        id: su.id, planId: PLAN, collectorId: su.collectorId, mode: su.mode, status: su.status, currency: "KES" as const,
        payTo: su.status === "open" && su.payTo ? { kind: "mpesa" as const, number: su.payTo } : null,
        venueName: su.venueName, billShillings: su.total - su.tip, tipShillings: su.tip, totalShillings: su.total,
        lines: su.order.map((id) => {
          const s = su!.shares.find((x) => x.memberId === id)!;
          const guest = linkGuests.find((g) => g.id === id);
          return { userId: id, share: s.amount, due: s.amount, state: s.state, remindersSent: s.remindersSent, guest: Boolean(guest), name: guest?.name ?? null, paidIn: paidIn.get(id) ?? null, ...(notArrived.has(id) ? { notArrived: notArrived.get(id) } : {}) };
        }),
        postedAt: su.postedAt, createdAt: su.createdAt,
      },
    };
  }

  const decided = () => ["locked", "booking", "booked", "happened"].includes(status);
  function handle(as: string, name: RouteName, req: Req): unknown {
    // The API's rule for every plan route: only approved members; anyone else gets "No such Plan."
    if (!ids.includes(as) && name !== "getPlace") throw err(404, "not_found", "No such Plan.");
    switch (name) {
      case "getPlan": return { plan: planFor(as) };
      case "listPitches": return { pitches: [pitch()] };
      case "getResult": return { result: result() };
      case "getPlace":
        if (o.placeFails) throw err(503, "unavailable", "Try again in a moment.");
        return { place: place() };
      case "postMessage": chat.push((req.body as { body: string }).body); return { message: { id: "77777777-7777-4777-8777-777777777777", authorId: as, authorKind: "user", kind: "text", body: (req.body as { body: string }).body, createdAt: iso() } };
      case "getNight": case "nightHere": case "nightHomeSafe": {
        if (!decided()) throw err(409, "conflict", "This Plan isn't decided yet. The night starts once it is.");
        if (name === "nightHere") marks.set(as, { ...mark(as), hereAt: mark(as).hereAt ?? iso() });
        if (name === "nightHomeSafe") marks.set(as, { ...mark(as), homeSafeAt: mark(as).homeSafeAt ?? iso() });
        return nightView(as);
      }
      case "nightAskHomeSafe": return askCrew(as);
      case "getSquareUp": return suView();
      case "listPlanGuests":
        if (as !== organiser) throw err(403, "forbidden", "Only the organiser can do that.");
        return { guests: linkGuests.map((g) => ({ guestId: g.id, kind: "light" as const, firstName: g.name, state: g.state ?? "in", theyKnow: false, claimed: true, approved: g.approved ?? true })) };
      case "createSquareUp": {
        if (!decided()) throw err(409, "conflict", "Square up opens once the Plan is decided.");
        const body = req.body as { split: { members: string[]; mode: Su["mode"] }; payToNumber: string; venueName?: string | null };
        if (su?.status === "open") throw err(409, "conflict", "This Plan already has a Square up. Start over first.");
        const members = body.split.members;
        if (members[0] !== as) throw err(400, "bad_request", "The person who paid the bill comes first in the split.");
        if (members.some((m) => !ids.includes(m) && !linkGuests.some((g) => g.id === m))) throw err(400, "bad_request", "Someone in the split isn't in this Plan.");
        const r = b23(body.split as unknown as SquareUpInput);
        paidIn.clear();
        su = {
          id: `88888888-0000-4000-8000-${String(++seq).padStart(12, "0")}`, collectorId: as, mode: body.split.mode, status: "open", payTo: body.payToNumber,
          venueName: body.venueName ?? null, total: r.totalShillings, tip: r.tipShillings, order: members,
          shares: r.lines.map((l) => { const s = newShare(l.memberId, l.due); return l.memberId === as && s.state === "owed" ? confirmReceived(s, { kind: "organiser", memberId: as }) : s; }),
          postedAt: null, createdAt: iso(),
        };
        return suView();
      }
      case "squareUpShare": {
        const { seen } = req.body as { seen?: SeenShare };
        const dueNow = su?.shares.find((s) => s.memberId === req.params!.userId)?.amount ?? null;
        if (seen && (su?.id !== seen.squareUpId || dueNow !== seen.due)) throw err(409, "conflict", billChangedWords(seen, dueNow));
        if (!su || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        const target = req.params!.userId!;
        const idx = su.shares.findIndex((s) => s.memberId === target);
        if (idx < 0) throw err(404, "not_found", "They're not in this Square up.");
        const action = (req.body as { action: string }).action;
        if (action === "paid_cash") {
          if (target !== as && as !== su.collectorId) throw err(403, "forbidden", "Only the person who owes a share, or who paid the bill, can say it was paid in cash.");
        } else if (action === "mark_paid" ? target !== as : as !== su.collectorId) throw err(403, "forbidden", action === "mark_paid" ? "Only the person who owes a share can mark it paid." : "Only the person who paid the bill can do that.");
        if (action === "remind" && linkGuests.some((g) => g.id === target)) throw err(409, "conflict", "A guest has no app to remind: send them the plan link.");
        const cur = su.shares[idx]!;
        const org = { kind: "organiser" as const, memberId: as };
        try {
          su.shares[idx] = action === "paid_cash" ? (as === su.collectorId ? confirmReceived(cur, org) : markPaid(cur, { kind: "payer", memberId: as }))
            : action === "mark_paid" ? markPaid(cur, { kind: "payer", memberId: as }) : action === "confirm" ? confirmReceived(cur, org)
            : action === "not_received" ? notReceived(cur, org) : action === "waive" ? waive(cur, org) : recordReminder(cur);
        } catch (e) { throw err(409, "conflict", `That can't be done now: ${(e as Error).message}.`); }
        if (action === "not_received") notArrived.set(target, paidIn.get(target) ?? "mpesa");
        else if (action !== "remind") notArrived.delete(target);
        if (action === "paid_cash") paidIn.set(target, "cash");
        if (action === "mark_paid") paidIn.set(target, "mpesa");
        if (action === "not_received" || action === "waive") paidIn.delete(target);
        if (su.shares.every((s) => s.state === "confirmed" || s.state === "waived")) su = { ...su, status: "settled", payTo: null };
        return suView();
      }
      case "squareUpPosted": {
        if (!su || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        if (su.collectorId !== as) throw err(403, "forbidden", "Only the person who paid the bill can do that.");
        su.postedAt = su.postedAt ?? iso();
        return suView();
      }
      case "discardSquareUp": {
        if (!su || su.status !== "open") throw err(404, "not_found", "This Plan has no open Square up.");
        if (su.collectorId !== as) throw err(403, "forbidden", "Only the person who paid the bill can start over.");
        if (su.shares.some((s) => s.memberId !== su!.collectorId && (s.state === "marked_paid" || s.state === "confirmed"))) throw err(409, "conflict", "Someone has already paid, so this Square up can't start over.");
        su = null;
        return { ok: true };
      }
      default: throw new Error(`the test world does not answer ${name}`);
    }
  }

  function call(as: string, name: RouteName, req: Req = {}): unknown {
    const def = routes[name] as unknown as { body?: Parser; params?: Parser; response: Parser };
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
    chat,
    callsTo: (name: RouteName) => log.filter((l) => l.name === name),
    setOffline(v: boolean) { offline = v; },
    failNext(name: RouteName, e: ApiCallError = new ApiCallError(503, "unavailable", "Try again in a moment."), times = 1) { failures.set(name, Array.from({ length: times }, () => e)); },
    squareUpNow: () => su,
    /** Who got a "Home safe?" notification, once per ask. */
    notified,
    /** A client for this person. */
    api(as: string): Client {
      return { async call(name: RouteName, req?: never) { await Promise.resolve(); return call(as, name, req) as never; } } as Client;
    },
  };
}
