/**
 * Plan/12 section 4, one test per row that reaches the phone (G6, B55m). Pure: the plan, the booking and the
 * clock go in, the card comes out. Also: the hold sheet's K7 and later messages word for word, booking
 * status words, and the privacy rule over the copy.
 */
import { describe, expect, it } from "vitest";
import { BookingState as ContractBookingState } from "../../../../../../packages/contracts/src/bookings";
import { cardsFor, NOT_ON_THIS_PART, whyLine, type CardInput, type CardState } from "../logic/cards";
import { bookingWords, changeLine, headCountLine, holdMessages, holdRef, HOLD_SHEET, justPickAsk, noVoteLine, PRIVATE_COUNT_LINES, REPICK, waitingLine, yourSayLine, COPY, NIGHT } from "../logic/copy";
import { firstChange, headCountOf, holdOffer, joinedHere, nairobiParts, snapshotOf, HOUR, MIN } from "../logic/loop";
import { simpleBody, tillyBody, optionsReady, simpleShareMessage } from "../logic/simple";
import type { BookingView, Pitch, Plan, PlanMember, Result, Totals } from "../logic/types";

const ORG = "00000000-0000-4000-8000-000000000001";
const FRIEND = "00000000-0000-4000-8000-000000000002";
const QUIET = "00000000-0000-4000-8000-000000000003";
const NAMES = ["Amani", "Wanjiru", "Otieno", "Zawadi"];
// Friday 11 Dec 2026, 19:30 Nairobi.
const TABLE = Date.parse("2026-12-11T16:30:00Z");
const mem = (userId: string, firstName: string, o: Partial<PlanMember> = {}): PlanMember => ({ userId, firstName, photoPath: null, kind: "member", role: "member", state: "in", joinedVia: "app", joinApproved: true, answered: true, joinedAt: "2026-12-10T08:00:00Z", ...o });
const plan = (o: Partial<Plan> = {}, loop: Partial<NonNullable<Plan["loop"]>> | null = {}): Plan => ({
  id: "11111111-1111-4111-8111-111111111111", title: null, occasion: "dinner", kind: "plan", status: "voting", crewId: null, cityId: null, areaId: null, planDate: "2026-12-11",
  proposedWindow: { start: "2026-12-11T16:30:00Z", end: "2026-12-11T19:00:00Z" }, agreedWindow: null, deadline: null, extended: false,
  settings: { anonymousPitches: false, openVoting: false, showPitchedBy: false, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
  linkCode: "abc123", keycode: "KPTRWZ", organiserId: ORG, myRole: "organiser", myState: "in",
  members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Wanjiru"), mem(QUIET, "Otieno", { state: "invited", answered: false })],
  pitchAllowance: { limit: 3, used: 0, left: 3 }, version: 1, createdAt: "2026-12-10T08:00:00Z",
  loop: loop === null ? null : { mode: "simple", shape: "pick_place", headCount: null, cutoff: new Date(TABLE - 6 * HOUR).toISOString(), lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [], ...loop },
  ...o,
});
const pitch = (id: string, name: string): Pitch => ({ id, placeId: `place-${id}`, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags: [], status: "active", target: { name, category: "food", areaId: null, priceBand: null, pricePerHeadMinor: null, currency: "KES", startsAt: null, label: "verified" }, pitchedBy: null, mine: false, createdAt: `2026-12-10T08:0${id.length}:00Z` });
const A = pitch("a", "Mama Rocks");
const B = pitch("bb", "Nyama Mama");
const totals = (rows: Array<[string, number, number]>, voters: number): Totals => ({ planId: "p", voters, pitches: rows.map(([pitchId, i, pass]) => ({ pitchId, love: 0, in: i, maybe: 0, pass, total: i + pass })) });
const booking = (o: Partial<BookingView> = {}): BookingView => ({ state: "waiting", route: "agent", intent: "request", venue: "Mama Rocks", code: "PLS-ABCD", slot: TABLE, partySize: 3, label: null, approvalNeeded: null, holdLimit: null, cause: null, ...o });
const result = (o: Partial<Result> = {}): Result => ({ planId: "p", status: "decided", winningPitchId: "a", runnerUpIds: ["bb"], reasons: [], summary: null, help: null, lockedHow: "organiser_pick", tieBreak: null, tieMessage: null, canPickOther: false, needsOrganiserConfirm: false, organiserConfirmed: false, scores: [], engineVersion: "t", lockedAt: "2026-12-10T10:00:00Z", lockReason: null, why: null, ...o } as Result);
const input = (o: Partial<CardInput> = {}): CardInput => ({ plan: plan(), now: TABLE - 8 * HOUR, iOrganise: true, me: { state: "in" }, pitches: [A, B], totals: totals([["a", 0, 0], ["bb", 0, 0]], 0), result: null, availability: null, booking: null, venue: "Mama Rocks", ...o });
const kinds = (cs: CardState[]) => cs.map((c) => c.kind);
const forRow = (cs: CardState[], row: number) => cs.find((c) => c.rows.includes(row));
const text = (c: CardState | undefined) => `${c?.title ?? ""}. ${c?.line ?? ""}`;

/** Rows covered by a test in this file. The union with NOT_ON_THIS_PART is rows 1 to 45. */
const COVERED: number[] = [];
const row = (n: number, name: string, fn: () => void) => {
  COVERED.push(n);
  it(`row ${n}: ${name}`, fn);
};

describe("plan/12 section 4: a screen state for every row that reaches the phone", () => {
  row(1, "agreement comes fast: \"Lock on X now?\" to the organiser", () => {
    const c = forRow(cardsFor(input({ totals: totals([["a", 2, 0], ["bb", 0, 0]], 2), plan: plan({ members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Wanjiru"), mem(QUIET, "Otieno")] }) })), 1);
    expect(c?.kind).toBe("lock_prompt");
    expect(c?.title).toBe("Lock on Mama Rocks now?");
    expect(c?.actions).toContain("lock_leader");
    expect(c?.actions).toContain("just_pick");
  });
  it("row 1 (K5): with most of a bigger head count still out, the prompt waits for 2 hours since sharing", () => {
    const big = plan({}, { headCount: 6 });
    const t = totals([["a", 2, 0], ["bb", 0, 0]], 2);
    const created = Date.parse(big.createdAt);
    expect(forRow(cardsFor(input({ plan: big, totals: t, now: created + HOUR })), 1)).toBeUndefined();
    expect(forRow(cardsFor(input({ plan: big, totals: t, now: created + 3 * HOUR })), 1)?.kind).toBe("lock_prompt");
    expect(forRow(cardsFor(input({ plan: big, totals: totals([["a", 2, 1], ["bb", 0, 0]], 3), now: created + 3 * HOUR })), 1)).toBeUndefined();
  });
  row(2, "a place added while voting: the change line says so, votes stay", () => {
    const before = snapshotOf({ plan: plan(), pitches: [A], totals: null });
    const after = snapshotOf({ plan: plan(), pitches: [A, B], totals: null });
    const ch = firstChange(before, after);
    expect(ch?.kind).toBe("place_added");
    expect(changeLine({ kind: "place_added", to: "Nyama Mama" })).toBe("A new place was added: Nyama Mama. Votes so far stay.");
  });
  row(3, "someone wants a later time: the organiser sees a count", () => {
    const availability = { answers: [{ userId: FRIEND, answer: "other_time" as const, ranges: [] }, { userId: QUIET, answer: "other_time" as const, ranges: [] }], options: [] };
    expect(text(forRow(cardsFor(input({ availability })), 3))).toContain("2 people would like a later time.");
  });
  row(4, "a tie: the why line is shown with the winner", () => {
    const r = result({ why: { code: "tie_organiser", line: "A tie, 2 each. Amani's pick, Mama Rocks, stands." }, lockReason: "deadline" });
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }, { lockReason: "deadline", decidedPitchId: "a" }), result: r })), 4);
    expect(c?.kind).toBe("decided");
    expect(c?.line).toBe("A tie, 2 each. Amani's pick, Mama Rocks, stands.");
  });
  row(5, "nobody votes: the default pick line, and the up-front line before the cutoff", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }, { lockReason: "default_pick", decidedPitchId: "a" }), result: result({ lockReason: "default_pick" }) })), 5);
    expect(c?.line).toBe("Nobody voted, so this is Plansy's best fit for the group. Amani confirmed it.");
    expect(noVoteLine({ leader: "Mama Rocks", cutoff: "3:30pm", organiser: "Amani", simple: true })).toBe("If nobody picks by 3:30pm, Mama Rocks stands and Amani confirms it.");
    expect(noVoteLine({ leader: "Mama Rocks", cutoff: "3:30pm", organiser: "Amani", simple: false })).toContain("the leading place, Mama Rocks, wins");
  });
  row(6, "only the organiser votes: their pick stands, shown as their pick", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }, { lockReason: "organiser_pick", decidedPitchId: "a" }), result: result({ lockReason: "organiser_pick" }) })), 6);
    expect(c?.line).toBe("Amani picked Mama Rocks.");
  });
  row(8, "a late joiner after the lock lands on the plan card with one tap in", () => {
    const c = forRow(cardsFor(input({ iOrganise: false, me: { state: "invited" }, plan: plan({ status: "locked", myRole: "member", myState: "invited" }, { decidedPitchId: "a" }) })), 8);
    expect(c?.kind).toBe("late_joiner");
    expect(c?.actions).toEqual(["im_in"]);
  });
  row(9, "someone drops after booking: change of 1 is told on arrival, 2 or more after one tap, under 2 keep or cancel", () => {
    const base = { plan: plan({ status: "booked" }), booking: booking({ state: "confirmed", partySize: 6 }) };
    const many = (n: number) => plan({ status: "booked" }, { headCount: n });
    expect(forRow(cardsFor(input({ ...base, plan: many(5) })), 9)?.kind).toBe("head_count_small");
    expect(forRow(cardsFor(input({ ...base, plan: many(5) })), 9)?.actions).toEqual([]);
    expect(forRow(cardsFor(input({ ...base, plan: many(3) })), 9)?.kind).toBe("head_count_send");
    expect(forRow(cardsFor(input({ ...base, plan: many(3) })), 9)?.actions).toEqual(["send_new_count"]);
    const lone = plan({ status: "booked", members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Wanjiru", { state: "out" })] }, { headCount: 1 });
    expect(forRow(cardsFor(input({ ...base, plan: lone })), 9)?.kind).toBe("too_few_left");
    expect(forRow(cardsFor(input({ ...base, plan: lone })), 9)?.actions).toEqual(["keep_table", "cancel"]);
  });
  row(10, "the venue says no: the next place, one tap", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "declined" }) })), 10);
    expect(c?.title).toBe("They said no");
    expect(c?.actions).toContain("next_place");
  });
  row(12, "decided outside the app: \"Decided in the group chat.\"", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }, { lockReason: "outside", decidedPitchId: "a" }), result: result({ lockReason: "outside" }) })), 12);
    expect(c?.line).toBe("Decided in the group chat.");
  });
  row(13, "plan cancelled", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "cancelled" }) })), 13);
    expect(c?.title).toBe("Called off");
  });
  row(15, "same crew every week: Same again after a night", () => {
    const cs = cardsFor(input({ plan: plan({ status: "happened" }) }));
    expect(forRow(cs, 15)?.actions).toEqual(["same_again"]);
    expect(kinds(cs)).toContain("take_nudge");
  });
  row(16, "friends answer only in WhatsApp: the head count line counts the ones the organiser added", () => {
    const p = plan({ members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Wanjiru")] }, { headCount: 6 });
    expect(headCountOf(p)).toBe(6);
    expect(headCountLine({ total: 6, joined: joinedHere(p.members), organiser: "Amani", booked: true })).toBe("Booked for 6: 2 joined here, 4 added by Amani.");
    expect(headCountLine({ total: 3, joined: 3, organiser: "Amani", booked: false })).toBe("Counting 3: all 3 joined here.");
  });
  row(17, "friends will not sign in: a light guest counts as joined from the link", () => {
    const p = plan({ members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Brian", { kind: "guest", joinedVia: "link" }), mem(QUIET, "Zawadi", { joinedVia: "added_by_organiser" })] });
    expect(joinedHere(p.members)).toBe(2);
    expect(headCountOf(p)).toBe(3);
  });
  row(18, "everyone passes on everything: just pick, or two new options", () => {
    const c = forRow(cardsFor(input({ totals: totals([["a", 0, 2], ["bb", 0, 2]], 2) })), 18);
    expect(c?.kind).toBe("all_pass");
    expect(c?.actions).toEqual(["just_pick", "see_options"]);
  });
  row(19, "nothing passes the limits: says to loosen a shared setting, names nobody", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), result: result({ status: "no_eligible", winningPitchId: null }) })), 19);
    expect(c?.line).toContain("shared settings");
    expect(c?.line).toContain("Your own limits stay private.");
  });
  row(20, "too few people: go anyway, move, or call off", () => {
    const p = plan({ members: [mem(ORG, "Amani", { role: "organiser" }), mem(QUIET, "Otieno", { state: "invited" })] }, { cutoff: new Date(TABLE - 9 * HOUR).toISOString() });
    const c = forRow(cardsFor(input({ plan: p })), 20);
    expect(c?.title).toBe("Only 1 in");
    expect(c?.actions).toEqual(["go_anyway", "move", "cancel"]);
  });
  row(21, "no table when the time is near: walk-in places", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), now: TABLE - 90 * MIN, walkIns: ["Nyama Mama"] })), 21);
    expect(c?.kind).toBe("walk_ins");
    expect(c?.line).toContain("Nyama Mama");
  });
  it("row 21 (K13): a booked plan with no booking view on this phone shows no walk-in card", () => {
    const cs = cardsFor(input({ plan: plan({ status: "booked" }), now: TABLE - HOUR, booking: null, walkIns: ["Nyama Mama"] }));
    expect(kinds(cs)).not.toContain("walk_ins");
  });
  row(22, "the night happens, the app is not told: \"Did you go?\"", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "booked" }), now: TABLE + 4 * HOUR, booking: booking({ state: "confirmed" }) })), 22);
    expect(c?.title).toBe("Did you go?");
    expect(c?.actions).toEqual(["went", "didnt_go"]);
  });
  row(23, "a friend asks for another place: the organiser sees a count, never a name", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), repickAsks: 2 })), 23);
    expect(c?.line).toBe("2 people would like another place.");
  });
  row(24, "the organiser picks against the vote: asked first, with the vote shown", () => {
    expect(justPickAsk({ leader: "Mama Rocks", leaderIn: 3, pick: "Nyama Mama" })).toBe("The group is leaning to Mama Rocks (3 In). Pick Nyama Mama anyway?");
    expect(forRow(cardsFor(input({ plan: plan({ status: "locked" }, { lockReason: "organiser_pick", decidedPitchId: "bb" }), result: result({ lockReason: "organiser_pick", winningPitchId: "bb" }), venue: "Nyama Mama" })), 24)?.kind).toBe("decided");
  });
  row(26, "one limit hides most of the list: a count, no name", () => {
    expect(forRow(cardsFor(input({ hiddenByLimit: 5 })), 26)?.line).toBe("One limit is hiding 5 places.");
  });
  row(28, "the agent cannot reach the venue: message or call yourself", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "send_failed" }) })), 28);
    expect(c?.actions).toEqual(["self_route", "next_place"]);
  });
  row(29, "a held table is no longer wanted: released, the venue was told", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "released" }) })), 29);
    expect(c?.title).toBe("Table released");
  });
  row(30, "the venue says yes, then cancels: \"Table lost\", next place, call and walk-ins together", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "cancelled_by_venue" }) })), 30);
    expect(c?.title).toBe("Table lost");
    expect(c?.actions).toEqual(["next_place", "call_script", "walk_ins"]);
  });
  row(31, "wrong or dead venue number: says so, offers the self routes", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "send_failed" }) })), 31);
    expect(c?.line).toContain("We can't reach Mama Rocks");
  });
  row(32, "a hold request is never answered: send it yourself, or go without", () => {
    const c = forRow(cardsFor(input({ booking: booking({ state: "no_reply", intent: "hold" }) })), 32);
    expect(c?.kind).toBe("hold_unanswered");
    expect(c?.actions).toEqual(["self_route", "keep_table"]);
  });
  row(33, "the venue sets its own hold limit", () => {
    const c = forRow(cardsFor(input({ booking: booking({ state: "held", intent: "hold", holdLimit: "5:00pm" }) })), 33);
    expect(c?.line).toContain("They can hold until 5:00pm.");
  });
  row(34, "the agent and the organiser would both book: take over, or only the live status", () => {
    const org = forRow(cardsFor(input({ plan: plan({ status: "booking" }), booking: booking({ state: "waiting" }) })), 34);
    expect(org?.line).toBe("Our assistant is already asking Mama Rocks. Take over yourself?");
    expect(org?.actions).toEqual(["take_over"]);
    const other = forRow(cardsFor(input({ iOrganise: false, plan: plan({ status: "booking", myRole: "member" }), booking: booking({ state: "waiting" }) })), 34);
    expect(other?.actions).toEqual([]);
  });
  row(35, "the venue asks for money: the venue's words and the card-details line", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "booking" }), booking: booking({ state: "deposit_info" }) })), 35);
    expect(c?.line).toBe("Pay the venue directly if you choose to. Card details never go through Plansy.");
  });
  row(38, "a plan expires with a booking", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "expired" }), booking: booking({ state: "held" }) })), 38);
    expect(c?.line).toContain("The table at Mama Rocks is closed.");
  });
  row(39, "no-show: the organiser is told and can dispute it", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "booked" }), booking: booking({ state: "no_show" }) })), 39);
    expect(c?.line).toBe("Mama Rocks says the group didn't come. Tell the desk if that's wrong.");
  });
  row(40, "a self-sent booking is never answered: \"Did they say yes?\" with all five answers", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "booking" }), booking: booking({ state: "handed_off", route: "message" }) })), 40);
    expect(c?.title).toBe("Did Mama Rocks say yes?");
    expect(c?.actions).toEqual(["yes", "no", "another_time", "still_waiting", "wrong_number"]);
  });
  row(41, "a hold whose confirm needs the organiser: \"Confirm the table at X?\"", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "held", approvalNeeded: ["party_size"] }) })), 41);
    expect(c?.title).toBe("Confirm the table at Mama Rocks?");
    expect(c?.actions).toEqual(["approve"]);
  });
  row(42, "a guest taps Can't on the organiser's place: Keep or Remove, a count only", () => {
    expect(forRow(cardsFor(input({ guestCants: 1 })), 42)?.line).toBe("A guest can't do this one. Keep it or remove it?");
  });
  row(44, "RSVP plan: late tap after RSVP-by is allowed; the organiser is asked for the final number", () => {
    const rsvp = plan({ status: "locked", myRole: "member", myState: "invited" }, { shape: "rsvp", rsvpBy: new Date(TABLE - 2 * 24 * HOUR).toISOString(), cutoff: null });
    expect(forRow(cardsFor(input({ iOrganise: false, me: { state: "invited" }, plan: rsvp })), 44)?.kind).toBe("rsvp_late");
    const org = plan({ status: "locked" }, { shape: "rsvp", rsvpBy: new Date(TABLE - 2 * 24 * HOUR).toISOString(), cutoff: null });
    const c = forRow(cardsFor(input({ plan: org })), 44);
    expect(c?.kind).toBe("rsvp_final_number");
    expect(c?.line).toBe("Give Mama Rocks the final number?");
  });
  row(45, "a confirmed table released by the still-on check: the card stops saying Booked and shows walk-ins", () => {
    const c = forRow(cardsFor(input({ plan: plan({ status: "locked" }), booking: booking({ state: "released", cause: "still_on_check" }) })), 45);
    expect(c?.kind).toBe("released_by_check");
    expect(c?.line).toBe("We released the table at Mama Rocks: fewer than 2 people were in and nobody answered. Walk-in places are below.");
    expect(c?.actions).toEqual(["walk_ins", "next_place"]);
  });

  it("every row 1 to 45 has a state test here or a stated reason in NOT_ON_THIS_PART", () => {
    const stated = Object.keys(NOT_ON_THIS_PART).map(Number);
    const all = Array.from({ length: 45 }, (_, i) => i + 1);
    // Row 27 is tested on the pitch screen (loopScreens.test.tsx, "row 27").
    const missing = all.filter((n) => !COVERED.includes(n) && !stated.includes(n) && n !== 27);
    expect(missing).toEqual([]);
    expect(COVERED.filter((n) => stated.includes(n))).toEqual([]);
  });
  it("rows 7, 11, 14, 25, 36, 37 and 43 are not on this part, each with a stated reason", () => {
    expect(Object.keys(NOT_ON_THIS_PART).map(Number).sort((a, b) => a - b)).toEqual([7, 11, 14, 25, 36, 37, 43]);
  });
});

describe("booking status in plain words", () => {
  const v = (state: string, extra: Partial<Parameters<typeof bookingWords>[0]> = {}) => bookingWords({ state, venue: "Mama Rocks", slot: TABLE, ...extra });
  it("held: \"Held until 3:20pm\"", () => {
    const k7 = Date.parse("2026-12-11T12:20:00Z");
    expect(v("held", { confirmBy: k7 }).title).toBe("Held until 3:20pm");
    expect(v("held", { confirmBy: k7 }).line).toContain("It is not booked yet. You haven't been charged.");
  });
  it("lost: \"Table lost\"", () => {
    expect(v("cancelled_by_venue").title).toBe("Table lost");
  });
  it("confirmed: says who confirmed", () => {
    expect(v("confirmed", { label: "Confirmed by you" }).line).toBe("Confirmed by you at 7:30pm. You haven't been charged.");
    expect(v("confirmed", { label: "Booked with Plansy" }).line).toBe("Mama Rocks said yes at 7:30pm. You haven't been charged.");
  });
  it("every booking state of G4's contract has its own words (none falls through to the default)", () => {
    for (const state of ContractBookingState.options) {
      expect(bookingWords({ state, venue: "Mama Rocks" }).title, state).not.toBe("Booking");
    }
  });
});

describe("the hold sheet, word for word (31a)", () => {
  const facts = { venue: "Mama Rocks", slot: TABLE, headCount: 6, confirmBy: Date.parse("2026-12-11T12:20:00Z"), name: "Amani", ref: holdRef("11111111-1111-4111-8111-111111111111"), laterBy: Date.parse("2026-12-11T12:50:00Z") };
  it("K7 reads \"Confirm by 3:20pm\"", () => {
    expect(HOLD_SHEET.confirmBy("3:20pm")).toBe("Confirm by 3:20pm");
  });
  it("the hold, confirm, release, extend and cancel messages are fixed templates", () => {
    const ref = facts.ref;
    expect(ref).toMatch(/^TNL-[A-Z2-9]{4}$/);
    const m = holdMessages(facts);
    expect(m.hold).toBe(`Hello, this is Plansy's booking assistant (an AI), booking for our customer Amani. Could you hold a table for 6 on Fri 11 Dec at 7:30pm? We will confirm by 3:20pm. Ref ${ref}. Reply YES, NO or another time.`);
    // plan/12 2.2: the venue hears "Confirming ...", not a request.
    expect(m.confirm).toBe(`Confirming Amani's table for 6 on Fri 11 Dec at 7:30pm, ref ${ref}. Thank you.`);
    expect(m.confirm).toMatch(/^Confirming /);
    expect(m.release).toBe(`We no longer need the table held for Amani on Fri 11 Dec at 7:30pm, ref ${ref}. Thank you for holding it.`);
    expect(m.extend).toBe(`Hello from Plansy's booking assistant (an AI). May we confirm by 3:50pm instead of 3:20pm? Ref ${ref}. Reply YES or NO.`);
    expect(m.cancel).toBe(`Hello again from Plansy's booking assistant (an AI). We need to cancel the table for 6 on Fri 11 Dec at 7:30pm for Amani. Ref ${ref}. Sorry for the change, and thank you.`);
  });
  it("plan/12 1.6 worked example: table 8pm, plan made 1pm, 4pm and 6:30pm gives Yes, Yes, No (inside 2 hours)", () => {
    const table = Date.parse("2026-12-11T17:00:00Z"); // 8:00pm Nairobi, a Friday
    const mk = (cutoffNairobi: string) => plan({ proposedWindow: { start: new Date(table).toISOString(), end: new Date(table + 2 * HOUR).toISOString() } }, { cutoff: new Date(Date.parse(`2026-12-11T${cutoffNairobi}:00+03:00`)).toISOString() });
    const at = (c: string) => Date.parse(`2026-12-11T${c}:00+03:00`) - 10 * MIN;
    expect(holdOffer({ plan: mk("15:00"), now: at("15:00"), hasBooking: false })).toMatchObject({ ok: true, confirmBy: Date.parse("2026-12-11T15:20:00+03:00") });
    expect(holdOffer({ plan: mk("17:30"), now: at("17:30"), hasBooking: false })).toMatchObject({ ok: true, confirmBy: Date.parse("2026-12-11T17:50:00+03:00") });
    expect(holdOffer({ plan: mk("18:50"), now: at("18:50"), hasBooking: false })).toEqual({ ok: false, why: "too_late" });
  });
  it("no message promises payment or asks for a card", () => {
    for (const msg of Object.values(holdMessages(facts))) expect(msg).not.toMatch(/pay|deposit|card|M-Pesa/i);
  });
  it("the hold is offered only when K7 is inside 09:00 to 21:00 and the table is inside desk hours (Thu to Sun, 10:00 to 21:00)", () => {
    const k1 = Date.parse("2026-12-10T10:00:00Z");
    const p = plan({}, { cutoff: new Date(k1).toISOString() });
    const ok = holdOffer({ plan: p, now: k1 - 3 * HOUR, hasBooking: false });
    expect(ok).toEqual({ ok: true, confirmBy: k1 + 20 * MIN, table: TABLE });
    expect(holdOffer({ plan: p, now: k1 + HOUR, hasBooking: false })).toEqual({ ok: false, why: "past" });
    expect(holdOffer({ plan: p, now: k1 - HOUR, hasBooking: true })).toEqual({ ok: false, why: "has_booking" });
    expect(holdOffer({ plan: plan({}, { cutoff: new Date(Date.parse("2026-12-10T19:00:00Z")).toISOString() }), now: k1, hasBooking: false })).toEqual({ ok: false, why: "too_late" });
    const monday = plan({ proposedWindow: { start: "2026-12-14T16:30:00Z", end: "2026-12-14T19:00:00Z" } }, { cutoff: new Date(k1).toISOString() });
    expect(holdOffer({ plan: monday, now: k1 - HOUR, hasBooking: false })).toEqual({ ok: false, why: "outside_hours" });
    expect(nairobiParts(TABLE)).toEqual({ weekday: 5, minutes: 19 * 60 + 30 });
  });
});

describe("no line names a person behind a Pass, a Can't, a budget or a re-pick ask", () => {
  const states = () => {
    const out: string[] = [];
    // Every card the phone can show, with named members in the plan, and the private counts set.
    const scenes: Array<Partial<CardInput>> = [
      { guestCants: 2, hiddenByLimit: 3, repickAsks: 2, plan: plan({ status: "locked" }) },
      { totals: totals([["a", 0, 3], ["bb", 0, 3]], 3), availability: { answers: [{ userId: FRIEND, answer: "other_time", ranges: [] }], options: [] } },
      { totals: totals([["a", 2, 1], ["bb", 0, 0]], 3), plan: plan({ members: [mem(ORG, "Amani", { role: "organiser" }), mem(FRIEND, "Wanjiru"), mem(QUIET, "Otieno")] }) },
      { plan: plan({ status: "locked" }), result: result({ status: "no_eligible", winningPitchId: null }) },
    ];
    for (const s of scenes) for (const c of cardsFor(input(s))) out.push(`${c.title} ${c.line}`);
    out.push(PRIVATE_COUNT_LINES.passCount(2), PRIVATE_COUNT_LINES.cantCount(2), PRIVATE_COUNT_LINES.guestCant, PRIVATE_COUNT_LINES.repickCount(2), PRIVATE_COUNT_LINES.limitHidesPlaces(4), PRIVATE_COUNT_LINES.limitsPrivate, PRIVATE_COUNT_LINES.laterCount(2));
    out.push(REPICK.ask, REPICK.withTable("Mama Rocks"), REPICK.sent, COPY.noneWorkSent, COPY.yourPickIn);
    out.push(yourSayLine({ place: "Mama Rocks", picks: 2, people: 4, leading: "Mama Rocks", simple: true }));
    return out;
  };
  it("none of the lines carries a member's name", () => {
    for (const line of states()) for (const n of NAMES) expect(line, line).not.toContain(n);
  });
  it("the functions for these lines take counts, not names", () => {
    expect(PRIVATE_COUNT_LINES.passCount.length).toBe(1);
    expect(PRIVATE_COUNT_LINES.cantCount.length).toBe(1);
    expect(PRIVATE_COUNT_LINES.repickCount.length).toBe(1);
    expect(PRIVATE_COUNT_LINES.limitHidesPlaces.length).toBe(1);
  });
  it("\"who's waiting on whom\" names only people who have not answered, never a Pass or a Can't", () => {
    const line = waitingLine({ status: "open", iOrganise: true, iAnswered: true, silentNames: ["Otieno", "Zawadi", "Brian"], organiser: "Amani", venue: null });
    expect(line).toBe("Waiting on Otieno, Zawadi and 1 more.");
    expect(waitingLine({ status: "open", iOrganise: true, iAnswered: true, silentNames: [], organiser: "Amani", venue: null })).toBe("Everyone has answered.");
    expect(waitingLine({ status: "locked", iOrganise: false, iAnswered: true, silentNames: [], organiser: "Amani", venue: null })).toBe("Waiting on Amani to book.");
  });
});

describe("Simple mode's create body", () => {
  const i = { occasion: "dinner" as const, day: "2026-12-11", win: [19 * 60 + 30, 22 * 60] as [number, number], crewId: null, cityId: null, memberIds: [] };
  it("sends the preset and 2 or 3 options, and no deadline (K1 is the API's)", () => {
    const b = simpleBody(i, ["p1", "p2", "p3", "p4"]);
    expect(b).toMatchObject({ preset: "simple", occasion: "dinner", options: ["p1", "p2", "p3"] });
    expect("deadline" in b).toBe(false);
    expect(optionsReady(1)).toBe(false);
    expect(optionsReady(2)).toBe(true);
    expect(optionsReady(4)).toBe(false);
  });
  it("\"Let Tilly pick\" is a one-place RSVP plan", () => {
    const b = tillyBody(i, "p1");
    expect(b).toMatchObject({ shape: "rsvp", options: ["p1"] });
    expect(b.preset).toBeUndefined();
    expect(COPY.tillyPickLine).toBe("Plansy's pick, confirmed by you.");
  });
  it("the share message lists the options and the link", () => {
    const m = simpleShareMessage({ organiser: "Amani", occasion: "dinner", day: "2026-12-11", window: { start: "2026-12-11T16:30:00Z", end: "2026-12-11T19:00:00Z" }, options: ["Mama Rocks", "Nyama Mama"], linkCode: "abc123", keycode: "KPTRWZ" });
    expect(m).toContain("Pick the one that works: Mama Rocks, Nyama Mama.");
    expect(m).toContain("abc123");
  });
});

describe("the night's lines", () => {
  it("Did you go, the Take nudge and Same again", () => {
    expect(NIGHT.didYouGo).toBe("Did you go?");
    expect(NIGHT.didntGoThanks).toBe("Thanks. That never counts against you.");
    expect(NIGHT.takeNudge("Mama Rocks")).toBe("How was Mama Rocks? Leave a Take for your friends.");
    expect(NIGHT.sameAgain).toBe("Same again");
  });
  it("the why line falls back by lock reason when the API sends none", () => {
    expect(whyLine({ result: null, reason: "concierge_pick", winner: "Mama Rocks", organiser: "Amani" })).toBe("Plansy's pick, confirmed by Amani.");
    expect(yourSayLine({ place: "Mama Rocks", picks: 2, people: 4, leading: "Mama Rocks", simple: true })).toBe("Your pick is in. Mama Rocks leads with 2 of 4.");
  });
});
