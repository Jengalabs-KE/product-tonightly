/**
 * An in-memory stand-in for apps/api's Plan routes, for screen tests. Answers follow
 * packages/contracts (the test client validates every answer). Three people: you (the signed-in
 * account from B12's fakeApi) plus two made-up friends from packages/fixtures, who can pitch and
 * vote from the test ("as" helpers), so flows F-4 and F-5 run with three simulated members.
 */
import { decidesAtClose, type IDecideView } from "@tonightly/contracts";
import { buildWorld, personId, PEOPLE } from "@tonightly/fixtures";
import type { PlanComing } from "@tonightly/contracts";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";

export const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
export const WANJIRU = personId("wanjiru");
export const OTIENO = personId("otieno");
const first = (key: string) => PEOPLE.find((p) => p.key === key)!.first_name;
export const CREW_ID = "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d";

type Vote = "love" | "in" | "maybe" | "pass";
interface Member { userId: string; firstName: string | null; role: "organiser" | "cohost" | "member"; state: "invited" | "in" | "maybe" | "out"; joinApproved: boolean; joinedVia: "app" | "link" | "whatsapp" | "keycode"; joinedAt: string }
interface PitchRow { id: string; placeId: string; by: string; byTilly: boolean; status: "active" | "replaced" | "withdrawn"; createdAt: string; reason: string | null; flags: string[]; shut?: string }

const world = buildWorld();
type FixturePlace = Record<string, unknown> & { id: string; name: string; category: string };
export const PLACES = (world.tables.places as unknown as FixturePlace[]).filter((p) => p.category === "food" && p.status === "open").slice(0, 8);

/** A booking as the API answers it (`Booking` in packages/contracts/src/bookings.ts). */
export interface BookingRow {
  id: string; planId: string; placeId: string; route: "call" | "message" | "walk_in" | "agent"; state: string; label: string; code: string;
  slot: string; confirmedSlot: string | null; partySize: number; spendPerHeadMinor: null; approvalNeeded: { reasons: string[] } | null;
  insideStandingApproval: boolean; arrivedAt: null; createdAt: string; handoff?: null;
}

let seq = 0;
const uuid = () => {
  const n = (++seq).toString(16).padStart(12, "0");
  return `aaaaaaaa-bbbb-4ccc-8ddd-${n}`;
};

/** A made-up thing to do. */
export const EVENT = {
  id: "00000000-0000-4000-8000-0000000000e1", title: "Test Jazz Night", category: "music", startsAt: "2027-02-19T20:00:00+03:00", endsAt: null,
  placeId: null, venueText: "Test Hall", priceFromMinor: null, currency: null, status: "scheduled", label: "verified", lastChecked: "2027-02-01T09:00:00Z",
  description: null, ticketUrl: null, organiserName: null, performers: [], ageLimit: null, dressCode: null, cityId: null, timeZone: "Africa/Nairobi",
};
export const THING = {
  id: "00000000-0000-4000-8000-0000000000a1", title: "Test Forest Walk", kind: "outdoors", kindName: "Outdoors", areaName: "Test Area", placeName: null,
  priceMinMinor: null, priceMaxMinor: null, currency: null, checkedAt: "2027-02-01T09:00:00Z", placeId: null, location: null,
  dayParts: ["morning"], durationMinMinutes: null, durationMaxMinutes: null, bestAt: null, bookingMethod: "walk_in", bookingUrl: null,
  setting: "outdoor", groupMin: null, groupMax: null, ageLimit: null, goodWithKids: null, sources: [{ name: "Made-up source", url: null, checkedAt: null }],
};

export function fakePlanApi(opts: { now?: () => number } = {}) {
  const now = opts.now ?? Date.now;
  const auth = fakeApi({ newAccount: false });
  const iso = (ms = now()) => new Date(ms).toISOString();
  const calls: Array<{ method: string; path: string; body: unknown; as: string }> = [];
  let offline = false;
  /** Votes get "busy" (503) while every other route works. */
  let votesBusy = false;
  /** Why the API takes no more tables from this organiser, when it doesn't. */
  let bookingRefusal: string | null = null;
  const consents = new Map<string, { type: string; granted: boolean; wordingVersion: string; surface: string; at: string }>();
  const crews = [{ id: CREW_ID, name: "Friday crew", cityId: null, myRole: "owner" as const, members: [ME, WANJIRU, OTIENO], createdAt: iso() }];
  const names: Record<string, string> = { [ME]: "Amani", [WANJIRU]: first("wanjiru"), [OTIENO]: first("otieno") };

  interface PlanRow {
    id: string; title: string | null; occasion: string; status: string; crewId: string | null; planDate: string; proposedWindow: { start: string; end: string };
    agreedWindow: { start: string; end: string } | null; deadline: string; settings: Record<string, unknown>; linkCode: string; keycode: string;
    members: Member[]; pitches: PitchRow[]; votes: Map<string, Map<string, Vote>>; availability: Map<string, { answer: "works" | "other_time" | "cant"; ranges: Array<{ start: string; end: string }> }>;
    needs: Map<string, { budgetCapMinor: number | null; currency: string | null; notTonight: string[]; startAreaId: null; startPoint: null; diet: string[]; allergies: string[]; cantTravelAreaIds: string[] }>;
    messages: Array<{ id: string; authorId: string | null; authorKind: "user" | "tilly" | "system"; kind: string; body: string | null; createdAt: string }>;
    result: Record<string, unknown> | null; version: number; createdAt: string;
    /** T36: "Most people" and the line, oldest first. */
    seatLimit?: number | null;
    line?: Array<{ userId: string; offerUntil: string | null }>;
    /** A group-loop plan (the API's `loop` block), when it was made with a mode. */
    mode?: "simple" | "open";
    /** plan/25: makes a group-loop plan an "I decide" one (the API's `loop.iDecide`). */
    iDecide?: IDecideView;
    /** Join and pitch until (ms), and the places turned down by "Not this one". */
    pitchUntil?: number | null;
    rejects?: Set<string>;
    /** T37: the organiser's pinned note. */
    note?: { text: string; at: string } | null;
    /** The server's count of who is coming. Left out, as an older API does, until a test sets it. */
    coming?: PlanComing;
    /** What calling it off says to send the venue (a saved table). */
    toSend?: string[];
    /** The bookings the server holds, oldest first (apps/api/src/modules/bookings/self). */
    bookings?: BookingRow[];
    /** People told that the plan's place changed, and to which one. */
    placeChanged?: Array<{ to: string; pitchId: string }>;
  }
  const plans = new Map<string, PlanRow>();
  /** The status each plan had when it was called off (the API keeps it in plans.settings). */
  const calledOffFrom = new Map<string, string>();
  /** People who follow me, and people the server refuses to invite (it takes crew-mates and followers only). */
  const followers = new Set<string>();
  const refused = new Set<string>();

  const memberOut = (m: Member, p: PlanRow) => ({
    userId: m.userId, firstName: m.firstName, photoPath: null, kind: "member" as const, role: m.role, state: m.state, joinedVia: m.joinedVia,
    joinApproved: m.joinApproved, answered: p.availability.has(m.userId), joinedAt: m.joinedAt,
  });
  const limitFor = (p: PlanRow) => (p.settings.pitchLimit as number | null) ?? (p.members.length <= 4 ? 3 : p.members.length <= 8 ? 2 : 1);
  const allowance = (p: PlanRow, me: string) => {
    // The group loop: the organiser fills the list of 6, everyone else suggests one.
    const host = !!p.mode && p.members[0]!.userId === me;
    const limit = p.mode ? (host ? 6 : 1) : limitFor(p);
    const used = p.pitches.filter((x) => (host || x.by === me) && x.status === "active" && !x.byTilly).length;
    return { limit, used, left: Math.max(0, limit - used) };
  };
  /** The API's `loop.result`, in short: join and pitch, the wait, the suggestion with a second best, the next step. */
  const loopResult = (p: PlanRow, me: string) => {
    const place = (x: { pitchId: string; in: number; maybe: number; pass: number }) => ({ pitchId: x.pitchId, name: placeById(p.pitches.find((y) => y.id === x.pitchId)?.placeId ?? "")?.name ?? "A place", in: x.in, maybe: x.maybe, pass: x.pass, picks: 0 });
    const none = { kind: "wait_for_votes" as const, who: "group" as const, pitchId: null, until: null, also: [] as Array<"open_vote" | "just_pick"> };
    if (p.pitchUntil && p.pitchUntil > now()) {
      return { ready: false, because: "join_pitch" as const, phase: "join_pitch" as const, winner: null, reason: null, runnerUp: null, turnedDown: [], next: { ...none, kind: "wait_for_pitches" as const, until: new Date(p.pitchUntil).toISOString() } };
    }
    const t = totals(p).pitches
      .filter((x) => !p.rejects?.has(x.pitchId))
      .sort((a, b) => (b.love + b.in) * 2 + b.maybe - b.pass - ((a.love + a.in) * 2 + a.maybe - a.pass));
    const inCount = p.members.filter((m) => m.state === "in" || m.state === "maybe").length;
    const decided = p.status === "locked" || p.status === "booking" || p.status === "booked";
    const ready = decided || (totals(p).voters >= inCount && inCount > 0) || (p.mode === "simple" && (t.length > 0 || p.pitches.some((x) => x.status === "active")));
    const w = t[0] ? place(t[0]) : null;
    const ru = t[1] ? place(t[1]) : null;
    const next = decided ? { ...none, kind: "book" as const, who: "organiser" as const, pitchId: w?.pitchId ?? null }
      : !ready ? { ...none, until: p.deadline }
      : w ? { ...none, kind: "organiser_confirm" as const, who: "organiser" as const, pitchId: w.pitchId }
      : { ...none, kind: "offer_new_options" as const, who: "organiser" as const, also: p.mode === "simple" ? ["open_vote" as const, "just_pick" as const] : ["just_pick" as const] };
    void me;
    return { ready, because: ready ? ("all_voted" as const) : ("waiting" as const), phase: decided ? ("decided" as const) : ("vote" as const), winner: ready ? w : null, reason: ready && w ? `${w.name} has the most people in.` : null, runnerUp: ready ? ru : null, turnedDown: [...(p.rejects ?? [])], next };
  };
  /** As the API (plan/12 K2): 15 minutes after the vote closes, or as it closes when the start is near. */
  const lockAtOf = (p: PlanRow) =>
    !p.deadline ? null : decidesAtClose(p.deadline, (p.agreedWindow ?? p.proposedWindow)!.start) ? p.deadline : new Date(Date.parse(p.deadline) + 15 * 60_000).toISOString();
  const planOut = (p: PlanRow, me: string) => {
    const mine = p.members.find((m) => m.userId === me)!;
    return {
      id: p.id, title: p.title, occasion: p.occasion, kind: "plan", status: p.status, crewId: p.crewId, cityId: null, areaId: null, planDate: p.planDate,
      proposedWindow: p.proposedWindow, agreedWindow: p.agreedWindow, deadline: p.deadline, extended: false,
      settings: { anonymousPitches: true, openVoting: false, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false, ...p.settings },
      linkCode: p.linkCode, keycode: p.keycode, organiserId: p.members[0]!.userId, myRole: mine.role, myState: mine.state,
      members: p.members.map((m) => memberOut(m, p)), ...(p.coming ? { coming: p.coming } : {}), pitchAllowance: allowance(p, me), version: p.version, createdAt: p.createdAt,
      loop: p.mode
        ? {
            thenNote: null, mode: p.mode, shape: "pick_place", headCount: null, cutoff: p.deadline, lockAt: lockAtOf(p), rsvpBy: null,
            lockReason: p.result ? "organiser_pick" : null, decidedPitchId: (p.result?.winningPitchId as string | null) ?? null,
            slots: [], limitHiding: null, pinnedNote: p.note ?? null,
            pitchUntil: p.pitchUntil ? new Date(p.pitchUntil).toISOString() : null,
            result: loopResult(p, me),
            ...(p.iDecide ? { iDecide: p.iDecide } : {}),
          }
        : null,
      seats: seatsOut(p, me),
    };
  };
  const seatsOut = (p: PlanRow, me: string) => {
    const line = p.line ?? [];
    if ((p.seatLimit ?? null) === null && line.length === 0) return null;
    const entries = line.map((l, i) => ({ kind: "member" as const, id: l.userId, firstName: names[l.userId] ?? null, position: i + 1, offerUntil: l.offerUntil }));
    const mine = entries.find((e) => e.id === me);
    return {
      limit: p.seatLimit ?? null, going: p.members.filter((m) => m.state === "in").length, waiting: line.length,
      you: mine ? { position: mine.position, offerUntil: mine.offerUntil } : null,
      line: p.members[0]!.userId === me ? entries : null,
    };
  };
  const placeById = (id: string) => PLACES.find((x) => x.id === id) ?? null;
  const pitchOut = (x: PitchRow, me: string) => {
    const pl = placeById(x.placeId);
    return {
      id: x.id, placeId: x.placeId, eventId: null, byTilly: x.byTilly, note: null, source: x.byTilly ? "tilly" : "search", reason: x.reason, flags: x.flags, status: x.status,
      target: pl ? { name: pl.name, category: pl.category, areaId: null, priceBand: (pl.price_band as number | null) ?? null, pricePerHeadMinor: (pl.price_per_head_minor as number | null) ?? null, currency: (pl.currency as string | null) ?? "KES", startsAt: null, label: "verified" as const, ...(x.shut ? { placeStatus: x.shut } : {}) } : null,
      pitchedBy: x.byTilly ? null : x.by, mine: x.by === me, createdAt: x.createdAt,
    };
  };
  const totals = (p: PlanRow) => {
    const voters = new Set<string>();
    const pitches = p.pitches.filter((x) => x.status === "active").map((x) => {
      const t = { pitchId: x.id, love: 0, in: 0, maybe: 0, pass: 0, total: 0 };
      for (const [u, vs] of p.votes) {
        const v = vs.get(x.id);
        if (!v) continue;
        voters.add(u);
        t[v] += 1;
        t.total += 1;
      }
      return t;
    });
    return { planId: p.id, pitches, voters: voters.size };
  };
  const decide = (p: PlanRow, how: string) => {
    const t = totals(p).pitches.filter((x) => !p.rejects?.has(x.pitchId)).sort((a, b) => (b.love + b.in) * 2 + b.maybe - b.pass - ((a.love + a.in) * 2 + a.maybe - a.pass));
    p.status = "locked";
    p.version++;
    p.result = {
      planId: p.id, status: t.length ? "decided" : "no_pitches", winningPitchId: t[0]?.pitchId ?? null, runnerUpIds: t.slice(1, 3).map((x) => x.pitchId),
      reasons: t.length ? ["Most liked, nobody said no", "Fair travel for everyone"] : [], summary: null, help: t.length ? null : "Nobody pitched a place. Open the plan again and pitch one.",
      lockedHow: how, tieBreak: null, tieMessage: null, canPickOther: false, needsOrganiserConfirm: false, organiserConfirmed: false,
      scores: t.map((x, i) => ({ pitchId: x.pitchId, rank: i + 1, eligible: true, vetoed: false, canWin: true, parts: { quality: 0.8, freshness: 0.9, bookability: 0.85 }, votes: { love: x.love, in: x.in, maybe: x.maybe, pass: x.pass, none: 0 }, flags: [] })),
      engineVersion: "test", lockedAt: iso(),
    };
    // A group-loop result: the lock reason, counts per place and no scores.
    if (p.mode) {
      Object.assign(p.result, {
        lockedHow: how === "organiser" ? "organiser_pick" : how, scores: [],
        counts: t.map((x) => ({ pitchId: x.pitchId, in: x.in, maybe: x.maybe, pass: x.pass, picks: 0 })),
      });
    }
  };

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const err = (status: number, code: string, message: string) => json(status, { error: { code, message } });

  function handle(method: string, path: string, body: Record<string, unknown> | undefined, me: string, query: URLSearchParams): Response {
    const seg = path.split("/").filter(Boolean);
    if (path === "/me/consents" && method === "GET") return json(200, { consents: [...consents.values()] });
    if (path === "/me/consents") {
      const c = { type: String(body!.type), granted: !!body!.granted, wordingVersion: String(body!.wordingVersion), surface: String(body!.surface), at: iso() };
      consents.set(c.type, c);
      return json(201, { consent: c });
    }
    if (path === "/me/devices") return json(201, { device: { id: uuid(), platform: body!.platform, appVersion: body!.appVersion ?? null, lastSeen: iso() } });
    if (path === "/me/followers") {
      return json(200, { users: [...followers].map((id) => ({ id, handle: null, firstName: names[id] ?? null, photoPath: null, cityId: null, kind: "member", bio: null, favouriteCuisine: null, persona: null })) });
    }
    if (path === "/crews" && method === "GET") return json(200, { crews: crews.map((c) => ({ id: c.id, name: c.name, memberCount: c.members.length, myRole: c.myRole })) });
    if (seg[0] === "crews" && seg[1]) {
      const c = crews.find((x) => x.id === seg[1]);
      if (!c) return err(404, "not_found", "No such Crew.");
      return json(200, { crew: { id: c.id, name: c.name, cityId: null, usualDay: null, myRole: c.myRole, createdAt: c.createdAt, members: c.members.map((u, i) => ({ userId: u, role: i ? "member" : "owner", firstName: names[u] ?? null, photoPath: null, joinedAt: c.createdAt })) } });
    }
    if (path === `/events/${EVENT.id}`) return json(200, { event: EVENT });
    if (path === "/activities") return json(200, { activities: [THING] });
    if (seg[0] === "activities" && seg[1]) return seg[1] === THING.id ? json(200, { activity: THING }) : err(404, "not_found", "That thing to do isn't listed.");
    if (path === "/places") {
      const term = (query.get("q") ?? "").toLowerCase();
      const found = PLACES.filter((p) => p.name.toLowerCase().includes(term)).slice(0, 10);
      return json(200, { places: found.map((p) => ({ id: p.id, name: p.name, category: p.category, subcategory: null, location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: null, pricePerHeadMinor: (p.price_per_head_minor as number | null) ?? null, currency: "KES", status: "open", isClaimed: false, distanceM: null })) });
    }
    if (seg[0] === "places" && seg[1]) {
      const p = placeById(seg[1]);
      if (!p) return err(404, "not_found", "No such place.");
      return json(200, { place: { id: p.id, name: p.name, category: p.category, subcategory: null, location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: null, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null, address: (p.address as string | undefined) ?? null, cityId: null, phone: "+254000000111", whatsapp: "+254000000111", website: null, instagram: null, hours: null, bookingMethod: "whatsapp", groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [], ...(p.contact as object | undefined) } });
    }
    if (path === "/plans" && method === "GET") {
      return json(200, { plans: [...plans.values()].filter((p) => p.members.some((m) => m.userId === me)).map((p) => ({ id: p.id, title: p.title, occasion: p.occasion, status: p.status, planDate: p.planDate, deadline: p.deadline, myRole: p.members.find((m) => m.userId === me)!.role, myState: p.members.find((m) => m.userId === me)!.state, memberCount: p.members.length })) });
    }
    if (path === "/plans" && method === "POST") {
      const id = uuid();
      // A plan made from a thing to do carries its day and window in `request`.
      const req = body!.request as { planDate: string; window: unknown } | undefined;
      const b: Record<string, unknown> = req ? { ...body!, planDate: req.planDate, proposedWindow: req.window } : body!;
      const ids = [me, ...((b.memberIds as string[] | undefined) ?? [])];
      const p: PlanRow = {
        id, title: (b.title as string) ?? null, occasion: b.occasion as string, status: "gathering", crewId: (b.crewId as string) ?? null, planDate: b.planDate as string,
        proposedWindow: b.proposedWindow as PlanRow["proposedWindow"], agreedWindow: null,
        deadline: (b.deadline as string) ?? new Date(Math.min(Date.parse((b.proposedWindow as { start: string }).start) - 7200_000, now() + 3 * 3600_000)).toISOString(),
        settings: (b.settings as Record<string, unknown>) ?? {}, linkCode: `lnk${id.slice(-6)}`, keycode: "KPTRWZ",
        members: ids.map((u, i) => ({ userId: u, firstName: names[u] ?? null, role: i ? "member" : "organiser", state: i ? "invited" : "in", joinApproved: true, joinedVia: "app", joinedAt: iso() })),
        pitches: [], votes: new Map(), availability: new Map(), needs: new Map(), messages: [], result: null, version: 1, createdAt: iso(),
        ...(b.mode ? { mode: b.mode as "simple" | "open" } : {}),
      };
      plans.set(id, p);
      return json(201, { plan: planOut(p, me) });
    }
    if (seg[0] === "plans" && seg[1] === "join") {
      const p = [...plans.values()].find((x) => x.keycode === body!.keycode);
      if (p?.status === "cancelled" && !p.members.some((m) => m.userId === me)) return err(409, "plan_closed", `${p.members[0]!.firstName} called this plan off.`);
      if (!p) return err(404, "not_found", "That code doesn't match an open plan.");
      if (!p.members.some((m) => m.userId === me)) p.members.push({ userId: me, firstName: names[me] ?? null, role: "member", state: "in", joinApproved: true, joinedVia: "keycode", joinedAt: iso() });
      return json(200, { planId: p.id, joinApproved: true, state: "in" });
    }
    const p = seg[0] === "plans" ? plans.get(seg[1] ?? "") : undefined;
    if (!p || !p.members.some((m) => m.userId === me)) return err(404, "not_found", "No such Plan.");
    const sub = seg.slice(2).join("/");
    const open = ["gathering", "voting", "draft"].includes(p.status);
    const member = p.members.find((m) => m.userId === me)!;
    if (sub === "" && method === "GET") return json(200, { plan: planOut(p, me) });
    if (sub === "" && method === "PATCH" && body && "seatLimit" in body) {
      p.seatLimit = body.seatLimit as number | null;
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "seat" && method === "POST") {
      const l = (p.line ?? []).find((x) => x.userId === me);
      if (!l?.offerUntil) return err(409, "conflict", "No seat is offered to you right now. You keep your place in line.");
      p.line = p.line!.filter((x) => x.userId !== me);
      member.state = "in";
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "line" && method === "DELETE") {
      p.line = (p.line ?? []).filter((x) => x.userId !== me);
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "members" && method === "POST") {
      if ((body!.userIds as string[]).some((u) => refused.has(u))) return err(400, "bad_request", "You can invite only people you know on Plansy.");
      for (const u of body!.userIds as string[]) if (!p.members.some((m) => m.userId === u)) p.members.push({ userId: u, firstName: names[u] ?? null, role: "member", state: "invited", joinApproved: true, joinedVia: "app", joinedAt: iso() });
      return json(201, { plan: planOut(p, me) });
    }
    if (seg[2] === "members" && seg.length === 4 && method === "DELETE") {
      if (p.members[0]!.userId !== me && seg[3] !== me) return err(403, "forbidden", "Only the organiser can remove people.");
      p.members = p.members.filter((m) => m.userId !== seg[3]);
      return json(200, { ok: true });
    }
    if (seg[2] === "members" && seg[4] === "approve" && method === "POST") {
      const m = p.members.find((x) => x.userId === seg[3]);
      if (!m) return err(404, "not_found", "Not in this Plan.");
      m.joinApproved = true;
      return json(200, { member: memberOut(m, p) });
    }
    if (sub === "me/state") {
      member.state = body!.state as Member["state"];
      if (member.state === "out") p.availability.set(me, { answer: "cant", ranges: [] });
      return json(200, { member: memberOut(member, p) });
    }
    if (sub === "cancel") {
      calledOffFrom.set(p.id, p.status);
      p.status = "cancelled";
      return json(200, { plan: planOut(p, me), ...(p.toSend ? { toSend: p.toSend.map((messageToSend) => ({ bookingId: "77777777-7777-4777-8777-777777777771", placeId: PLACES[0]!.id, messageToSend })) } : {}) });
    }
    if (sub === "restore") {
      // The API's rules, in short: the organiser, a plan they called off, before its time.
      if (p.members[0]!.userId !== me) return err(403, "forbidden", "Only the organiser can do that.");
      if (p.status !== "cancelled") return err(409, "plan_closed", "This Plan is already on.");
      if (Date.parse(p.proposedWindow.start) <= now() + 60_000) return err(409, "plan_closed", "Its time has passed, so it can't be brought back.");
      const from = calledOffFrom.get(p.id) ?? "voting";
      const wasBooked = from === "booking" || from === "booked";
      p.status = wasBooked ? "locked" : from;
      calledOffFrom.delete(p.id);
      return json(200, { plan: planOut(p, me), restored: { from, to: p.status, bookingStaysCancelled: wasBooked } });
    }
    if (sub === "note" && method === "PUT") {
      // The API's rules, in short: the organiser only, at most 280 characters; Going and Maybe are told.
      if (p.members[0]!.userId !== me) return err(403, "forbidden", "Only the organiser can do that.");
      const text = typeof body!.text === "string" ? body!.text.trim() : "";
      if (text.length > 280) return err(400, "bad_request", "A note is at most 280 characters.");
      p.note = text ? { text, at: iso() } : null;
      const told = text ? p.members.filter((m) => m.userId !== me && (m.state === "in" || m.state === "maybe")).length : 0;
      return json(200, { note: p.note?.text ?? null, alerted: told });
    }
    if (sub === "window") {
      p.agreedWindow = body as PlanRow["proposedWindow"];
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "availability" && method === "PUT") {
      const a = { answer: body!.answer as "works" | "other_time" | "cant", ranges: ((body!.ranges as PlanRow["proposedWindow"][]) ?? []) };
      p.availability.set(me, a);
      member.state = a.answer === "cant" ? "out" : "in";
      return json(200, { availability: { userId: me, ...a } });
    }
    if (sub === "availability") {
      const works = [...p.availability.entries()].filter(([, a]) => a.answer === "works").map(([u]) => u);
      return json(200, { answers: [...p.availability.entries()].map(([u, a]) => ({ userId: u, ...a })), options: works.length ? [{ range: p.proposedWindow, available: works, missing: p.members.map((m) => m.userId).filter((u) => !works.includes(u)) }] : [] });
    }
    if (sub === "needs" && method === "GET") return json(200, { needs: p.needs.get(me) ?? null });
    if (sub === "needs" && method === "PUT") {
      const n = { budgetCapMinor: (body!.budgetCapMinor as number | null) ?? null, currency: (body!.currency as string | null) ?? null, notTonight: (body!.notTonight as string[]) ?? [], startAreaId: null, startPoint: null,
        diet: (body!.diet as string[] | undefined) ?? [], allergies: (body!.allergies as string[] | undefined) ?? [], cantTravelAreaIds: (body!.cantTravelAreaIds as string[] | undefined) ?? [] };
      p.needs.set(me, n);
      return json(200, { needs: n });
    }
    if (sub === "needs" && method === "DELETE") {
      p.needs.delete(me);
      return json(200, { ok: true });
    }
    if (sub === "pitches" && method === "GET") return json(200, { pitches: p.pitches.filter((x) => x.status !== "withdrawn").map((x) => pitchOut(x, me)) });
    if (sub === "pitches" && method === "POST") {
      if (!open) return err(409, "plan_closed", "This plan is closed.");
      if (allowance(p, me).left === 0) return err(409, "pitch_limit", "You've used all your pitches.");
      if (body!.placeId && p.pitches.some((x) => x.placeId === body!.placeId && x.status === "active")) return err(409, "already_pitched", "Someone already pitched that.");
      const x: PitchRow = { id: uuid(), placeId: body!.placeId as string, by: me, byTilly: false, status: "active", createdAt: iso(), reason: null, flags: [] };
      // A thing to do: only the answer is faked; it is not kept on the in-memory list.
      if (body!.activityId) return json(201, { pitch: { ...pitchOut({ ...x, placeId: "" }, me), placeId: null, activityId: body!.activityId }, warning: null, replacedPitchId: null, allowance: allowance(p, me) });
      p.pitches.push(x);
      if (p.status === "gathering") p.status = "voting";
      const warning = PLACES.indexOf(placeById(x.placeId)!) === 1 ? "This place may not work for someone in the group: no vegetarian mains." : null;
      return json(201, { pitch: pitchOut(x, me), warning, replacedPitchId: null, allowance: allowance(p, me) });
    }
    if (seg[2] === "pitches" && seg[3] && seg.length === 4 && method === "DELETE") {
      const x = p.pitches.find((y) => y.id === seg[3] && y.by === me && y.status === "active");
      if (!x) return err(404, "not_found", "You have no such pitch in this Plan.");
      x.status = "withdrawn";
      return json(200, { ok: true });
    }
    if (seg[2] === "pitches" && seg[4] === "reject" && method === "POST") {
      if (member.state !== "in") return err(409, "conflict", "Say you're in first.");
      (p.rejects ??= new Set()).add(seg[3]!);
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "" && method === "PATCH") {
      if (p.members[0]!.userId !== me) return err(403, "forbidden", "Only the organiser can do that.");
      if ("pitchUntil" in body!) p.pitchUntil = body!.pitchUntil ? Date.parse(body!.pitchUntil as string) : null;
      if (body!.mode === "open") p.mode = "open";
      const rp = body!.repick as { pitchId: string } | undefined;
      if (rp) {
        // "Pick another" (T20): only a decided plan with no booking under way; the friends who are in are told.
        if (!p.mode) return err(400, "bad_request", "Re-pick is for group-loop Plans only.");
        if (p.status !== "locked") return err(409, "plan_closed", "A booking is under way. Changing the place goes through the booking sheet.");
        const old = p.result!.winningPitchId as string;
        if (old === rp.pitchId) return err(409, "conflict", "The Plan is already on that place.");
        const x = p.pitches.find((y) => y.id === rp.pitchId);
        if (!x) return err(404, "not_found", "No such place in this Plan.");
        p.result = { ...p.result, winningPitchId: rp.pitchId, runnerUpIds: [old], reasons: [`Changed to ${placeById(x.placeId)!.name}.`], lockedHow: "repick_swap", lockedAt: iso() };
        p.placeChanged = [...(p.placeChanged ?? []), ...p.members.filter((m) => m.userId !== me && m.state === "in").map((m) => ({ to: m.userId, pitchId: rp.pitchId }))];
      }
      const lk = body!.lock as { pitchId: string } | undefined;
      if (lk) {
        const x = p.pitches.find((y) => y.id === lk.pitchId);
        if (!x) return err(404, "not_found", "No such place in this Plan.");
        p.votes.set(me, new Map([[x.id, "in" as Vote]]));
        decide(p, "organiser");
      }
      return json(200, { plan: planOut(p, me) });
    }
    if (seg[2] === "pitches" && seg[4] === "vote") {
      if (votesBusy) return err(503, "unavailable", "Busy, try again.");
      if (!open) return err(409, "plan_closed", "Voting has closed.");
      if (p.pitchUntil && p.pitchUntil > now()) return err(409, "conflict", "People are still joining and adding places. The vote opens at the time the organiser set.");
      const vs = p.votes.get(me) ?? new Map<string, Vote>();
      if (method === "DELETE") vs.delete(seg[3]!);
      else vs.set(seg[3]!, body!.value as Vote);
      p.votes.set(me, vs);
      if (method === "DELETE") return json(200, { ok: true });
      return json(200, { vote: { pitchId: seg[3], value: body!.value, via: body!.via ?? "list", castAt: iso() }, downgradedPitchId: null });
    }
    if (sub === "votes/me") return json(200, { votes: [...(p.votes.get(me) ?? new Map()).entries()].map(([pitchId, value]) => ({ pitchId, value, via: "list", castAt: iso() })) });
    if (sub === "votes") return err(403, "votes_are_private", "Votes in this Plan are private. You can see the totals.");
    if (sub === "totals") return json(200, { totals: ["draft", "gathering", "voting", "cancelled", "expired"].includes(p.status) && !p.votes.get(ME)?.size ? { planId: p.id, pitches: [], voters: 0 } : totals(p), realtime: { topic: `plan:${p.id}`, private: true, events: ["totals", "status"] } });
    if (sub === "lock") {
      if (totals(p).voters === 0 && p.mode !== "simple") return err(409, "quorum_not_met", "Not enough votes yet to lock.");
      decide(p, "organiser");
      return json(200, { result: p.result });
    }
    if (sub === "bookings" && method === "GET") return json(200, { booking: p.bookings?.at(-1) ?? null, log: [] });
    if (seg[2] === "bookings") {
      // The API's rules, in short (apps/api/src/modules/bookings/self/routes.ts).
      if (seg[3] === "trust") return json(200, { canBook: !bookingRefusal, canWalkIn: true, refusal: bookingRefusal ? "too_many_open" : null, message: bookingRefusal, openBookings: 0, noShows: 0, venue: null });
      if (p.members[0]!.userId !== me) return err(403, "forbidden", "Only the organiser can do that.");
      if (seg[3] === "self") {
        if (bookingRefusal) return err(409, "conflict", bookingRefusal);
        if (p.status === "booked") return err(409, "conflict", "This Plan already has a table. Cancel it first.");
        if (p.status !== "locked" && p.status !== "booking") return err(409, "conflict", "Pick the place first: a booking is recorded once the Plan is locked.");
        const yes = !!body!.saidYes;
        const b: BookingRow = {
          id: uuid(), planId: p.id, placeId: body!.placeId as string, route: body!.route as "call", state: yes ? "confirmed" : "handed_off", label: yes ? "Confirmed by you" : "Not confirmed yet",
          code: "TNL-4F2KQ7", slot: body!.slot as string, confirmedSlot: yes ? (body!.slot as string) : null, partySize: body!.partySize as number, spendPerHeadMinor: null,
          approvalNeeded: null, insideStandingApproval: false, arrivedAt: null, createdAt: iso(),
        };
        (p.bookings ??= []).push(b);
        p.status = yes ? "booked" : "booking";
        return json(201, { booking: b, withdrewBookingId: null });
      }
      const b = p.bookings?.find((x) => x.id === seg[3]);
      if (!b) return err(404, "not_found", "No such booking.");
      if (seg[4] === "answer") {
        if (b.state !== "handed_off") return err(409, "conflict", "This booking is not waiting for an answer.");
        const yes = body!.answer === "yes";
        Object.assign(b, yes ? { state: "confirmed", label: "Confirmed by you", confirmedSlot: b.slot } : { state: "declined", label: "They said no" });
        p.status = yes ? "booked" : "locked";
        return json(200, { booking: b });
      }
      if (seg[4] === "approve") {
        Object.assign(b, { state: "confirmed", label: "Confirmed by you", confirmedSlot: b.slot, approvalNeeded: null });
        p.status = "booked";
        return json(200, { booking: b });
      }
      if (seg[4] === "cancel") {
        Object.assign(b, { state: "cancelled_by_user", label: "Cancelled", approvalNeeded: null });
        p.status = "locked";
        return json(200, { booking: b, messageToSend: "Hi, we no longer need the table. Ref TNL-4F2KQ7. Sorry, and thank you." });
      }
    }
    if (sub === "result") return p.result ? json(200, { result: p.result }) : err(404, "not_found", "Not decided yet.");
    if (sub === "reopen") {
      p.status = "voting";
      p.result = null;
      p.deadline = (body?.deadline as string) ?? p.deadline;
      p.messages.push({ id: uuid(), authorId: null, authorKind: "system", kind: "reopened", body: "The organiser opened the Plan again.", createdAt: iso() });
      return json(200, { plan: planOut(p, me) });
    }
    if (sub === "messages" && method === "GET") return json(200, { messages: p.messages.slice().reverse() });
    if (sub === "messages") {
      const m = { id: uuid(), authorId: me, authorKind: "user" as const, kind: "text", body: String(body!.body), createdAt: iso() };
      p.messages.push(m);
      return json(201, { message: m });
    }
    return err(404, "not_found", `No route ${method} ${path} in the plan fake.`);
  }

  let totalsHeld: Promise<void> | null = null;
  // One route made to wait, or to say no, so a test can look between the tap and the answer.
  let held: { route: RegExp; gate: Promise<void> } | null = null;
  let lost: RegExp | null = null;
  let late: { route: RegExp; gate: Promise<void> } | null = null;
  let saysNo: { route: RegExp; message: string; times: number } | null = null;
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "");
    if (path.startsWith("/auth")) return auth.fetch(url, init);
    if (offline) throw new TypeError("Network request failed");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body, as: ME });
    // Saves are the shell fake's: one list for the signed-in person.
    if (path === "/me" || path.startsWith("/me/saves")) return auth.fetch(url, init);
    if (path.endsWith("/totals")) await totalsHeld;
    if (held?.route.test(`${method} ${path}`)) await held.gate;
    if (saysNo?.route.test(`${method} ${path}`) && saysNo.times-- > 0) return err(409, "conflict", saysNo.message);
    // As the API: an "I decide" answer made on an older version of the plan is refused.
    const seen = (body as { rev?: number } | undefined)?.rev;
    const asked = plans.get(path.split("/")[2] ?? "")?.iDecide;
    if (seen !== undefined && asked && seen < asked.rev)
      return new Response(JSON.stringify({ error: { code: "conflict", message: "The time has just changed. Have a look, then answer." } }), { status: 409, headers: { "content-type": "application/json" } });
    const answer = handle(method, path, body, ME, u.searchParams);
    if (lost?.test(`${method} ${path}`)) await new Promise(() => undefined);
    if (late?.route.test(`${method} ${path}`)) await late.gate;
    return answer;
  }) as typeof fetch;

  /** Act as another member, straight on the store (their own phones). */
  const as = (userId: string) => ({
    join(planId: string) {
      const p = plans.get(planId)!;
      const m = p.members.find((x) => x.userId === userId);
      if (m) m.state = "in";
      else p.members.push({ userId, firstName: names[userId] ?? null, role: "member", state: "in", joinApproved: true, joinedVia: "link", joinedAt: iso() });
    },
    pitch(planId: string, placeId: string) {
      const p = plans.get(planId)!;
      const x: PitchRow = { id: uuid(), placeId, by: userId, byTilly: false, status: "active", createdAt: iso(), reason: null, flags: [] };
      p.pitches.push(x);
      p.status = "voting";
      return x.id;
    },
    vote(planId: string, pitchId: string, value: Vote) {
      const p = plans.get(planId)!;
      const vs = p.votes.get(userId) ?? new Map<string, Vote>();
      vs.set(pitchId, value);
      p.votes.set(userId, vs);
    },
    needs(planId: string, budgetCapMinor: number, notTonight: string[]) {
      plans.get(planId)!.needs.set(userId, { budgetCapMinor, currency: "KES", notTonight, startAreaId: null, startPoint: null, diet: [], allergies: [], cantTravelAreaIds: [] });
    },
    works(planId: string) {
      plans.get(planId)!.availability.set(userId, { answer: "works", ranges: [] });
    },
  });

  return {
    auth,
    fetch: fetchImpl,
    /** Totals answers wait until the returned function is called. */
    holdTotals() {
      let release = () => {};
      totalsHeld = new Promise<void>((r) => (release = r));
      return release;
    },
    /** Calls matching `route` ("POST /plans/…") wait until the returned function is called. */
    hold(route: RegExp) {
      let release = () => {};
      held = { route, gate: new Promise<void>((r) => (release = r)) };
      return release;
    },
    /** Calls matching `route` are done at once, and their answers wait until the returned function is called. */
    holdReply(route: RegExp) {
      let release = () => {};
      late = { route, gate: new Promise<void>((r) => (release = r)) };
      return release;
    },
    /** Calls matching `route` reach the server and are done there, but their answer never comes back. */
    loseAnswers(route: RegExp | null) {
      lost = route;
    },
    /** Calls matching `route` are refused with these words, all of them or the first few. */
    refuse(route: RegExp, message: string, times = Infinity) {
      saysNo = { route, message, times };
    },
    calls,
    plans,
    as,
    setFollowers(ids: string[]) {
      followers.clear();
      for (const id of ids) followers.add(id);
    },
    dropCrews() {
      crews.length = 0;
    },
    refuseInvite(id: string) {
      refused.add(id);
    },
    /** A made-up person who shares no crew with me. */
    name(id: string, firstName: string) {
      names[id] = firstName;
    },
    setOffline(v: boolean) {
      offline = v;
    },
    setVotesBusy(v: boolean) {
      votesBusy = v;
    },
    refuseBookings(why: string | null) {
      bookingRefusal = why;
    },
    /** A table recorded somewhere else (the web, another phone). */
    booked(planId: string, over: Partial<BookingRow> & { placeId: string; slot: string }) {
      const p = plans.get(planId)!;
      const b: BookingRow = {
        id: uuid(), planId, route: "message", state: "confirmed", label: "Confirmed by you", code: "TNL-4F2KQ7", confirmedSlot: over.slot, partySize: 3, spendPerHeadMinor: null,
        approvalNeeded: null, insideStandingApproval: false, arrivedAt: null, createdAt: iso(now() + 1), ...over,
      };
      (p.bookings ??= []).push(b);
      p.status = b.state === "confirmed" ? "booked" : b.state === "handed_off" ? "booking" : "locked";
      return b;
    },
    /** The organiser is someone else: this account looks at the plan as a friend. */
    asFriendOf(planId: string, organiser: string) {
      const p = plans.get(planId)!;
      p.members = [...p.members.filter((m) => m.userId === organiser), ...p.members.filter((m) => m.userId !== organiser)].map((m, i) => ({ ...m, role: i ? "member" : "organiser" }));
    },
    /** The organiser's "join and pitch until": votes open at this time. */
    setPitchUntil(planId: string, at: number | null) {
      plans.get(planId)!.pitchUntil = at;
    },
    tillyPick(planId: string, placeId: string, reason: string) {
      plans.get(planId)!.pitches.push({ id: uuid(), placeId, by: "tilly", byTilly: true, status: "active", createdAt: iso(), reason, flags: [] });
    },
    /** T36: put someone in line, with a seat offered until `offerUntil` if given. */
    queue(planId: string, userId: string, offerUntil: string | null = null) {
      const p = plans.get(planId)!;
      p.line = [...(p.line ?? []), { userId, offerUntil }];
      const m = p.members.find((x) => x.userId === userId);
      if (m) m.state = "invited";
    },
    /** Browser guests in, by first name: the count the server makes from the members and these. */
    setComing(planId: string, guests: string[], over: Partial<PlanComing> = {}) {
      const p = plans.get(planId)!;
      const going = p.members.filter((m) => m.state === "in");
      p.coming = {
        count: going.length + guests.length, maybe: p.members.filter((m) => m.state === "maybe").length, setByHand: false,
        names: [...going.map((m) => ({ firstName: m.firstName ?? "Friend", guest: false })), ...guests.map((firstName) => ({ firstName, guest: true }))], ...over,
      };
    },
    lock(planId: string) {
      decide(plans.get(planId)!, "deadline");
    },
    consents,
    writes: (path: string) => calls.filter((c) => c.path === path && c.method !== "GET"),
    reads: (path: string) => calls.filter((c) => c.path === path && c.method === "GET"),
  };
}
