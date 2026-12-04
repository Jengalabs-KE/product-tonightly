// Made-up plans, people and places for the plan view tests and the screenshot script. Nobody and
// nowhere here is real. The shapes are the API's own (packages/contracts); a test parses them with
// the route schemas, so a drawing can never rest on a shape the server would not send.
import type { ResponseOf } from "@tonightly/contracts";
import type { Pitch, PlanData, Result, Totals } from "../usePlan";
import type { Plan, PlanSummary } from "../words";

export const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
export const WANJIRU = "11111111-1111-4111-8111-111111111111";
export const OTIENO = "22222222-2222-4222-8222-222222222222";
export const NJERI = "33333333-3333-4333-8333-333333333333";
export const PLAN = "44444444-4444-4444-8444-444444444444";
export const PITCH_A = "55555555-5555-4555-8555-555555555551";
export const PITCH_B = "55555555-5555-4555-8555-555555555552";
export const PITCH_C = "55555555-5555-4555-8555-555555555553";
export const PLACE_A = "66666666-6666-4666-8666-666666666661";
export const PLACE_B = "66666666-6666-4666-8666-666666666662";
export const PLACE_C = "66666666-6666-4666-8666-666666666663";
export const NAMES: Record<string, string> = { [ME]: "Amani", [WANJIRU]: "Wanjiru", [OTIENO]: "Otieno", [NJERI]: "Njeri" };

/** The fixed clock: Friday 4 December 2026, 3pm in Nairobi. The plan is for Saturday, 7pm to 10pm. */
export const NOW = "2026-12-04T15:00:00+03:00";
const START = "2026-12-05T16:00:00.000Z";
const END = "2026-12-05T19:00:00.000Z";
const DEADLINE = "2026-12-05T10:00:00.000Z";

/** Who is looking, and the page's query string. Tests change these before they draw. */
export const world = { me: ME, search: "" };

type Member = Plan["members"][number];
export const member = (userId: string, over: Partial<Member> = {}): Member => ({
  userId, firstName: NAMES[userId] ?? null, photoPath: null, kind: "member", role: userId === ME ? "organiser" : "member", state: "in", joinedVia: "keycode",
  joinApproved: true, answered: true, joinedAt: "2026-12-03T08:00:00.000Z", ...over,
});

/** The plan as one person sees it. `as` is who is looking; Amani organises. */
export function makePlan(over: Partial<Plan> = {}, as = ME): Plan {
  return {
    id: PLAN, title: "Saturday dinner", occasion: "dinner", kind: "plan", status: "voting", crewId: null, cityId: null, areaId: null,
    planDate: "2026-12-05", proposedWindow: { start: START, end: END }, agreedWindow: null, deadline: DEADLINE, extended: false,
    settings: { anonymousPitches: false, openVoting: true, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
    linkCode: "abc123", keycode: "KTMBLA", organiserId: ME, myRole: as === ME ? "organiser" : "member", myState: "in",
    members: [member(ME), member(WANJIRU), member(OTIENO, { state: "maybe", answered: false })],
    pitchAllowance: { limit: 3, used: 1, left: 2 }, version: 4, createdAt: "2026-12-03T08:00:00.000Z", ...over,
  };
}

const target = (name: string, category: string, over: Partial<NonNullable<Pitch["target"]>> = {}): NonNullable<Pitch["target"]> => ({
  name, category, areaId: null, priceBand: 2, pricePerHeadMinor: 180000, currency: "KES", startsAt: null, label: "verified", ...over,
});
const pitch = (id: string, placeId: string, over: Partial<Pitch>): Pitch => ({
  id, placeId, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags: [], status: "active", target: null, pitchedBy: null, mine: false,
  createdAt: "2026-12-03T09:00:00.000Z", ...over,
});

/** Three pitches: one from a friend, one of the viewer's own with a note, one of Tilly's with a flag. */
export const makePitches = (): Pitch[] => [
  pitch(PITCH_A, PLACE_A, { target: target("Saffron Yard", "food"), pitchedBy: WANJIRU }),
  pitch(PITCH_B, PLACE_B, { target: target("Blue Door Bar", "drinks", { label: "found", pricePerHeadMinor: 120000 }), mine: true, note: "Great for groups, live band on Fridays" }),
  pitch(PITCH_C, PLACE_C, { target: target("Kilele Rooftop", "nightlife", { label: "unconfirmed", pricePerHeadMinor: 350000 }), byTilly: true, source: "tilly", reason: "Close to everyone", flags: ["Over one person's budget"] }),
];

export const makeTotals = (): Totals => ({
  planId: PLAN, voters: 2,
  pitches: [
    { pitchId: PITCH_A, love: 0, in: 2, maybe: 0, pass: 0, total: 2 },
    { pitchId: PITCH_B, love: 0, in: 1, maybe: 1, pass: 0, total: 2 },
    { pitchId: PITCH_C, love: 0, in: 0, maybe: 0, pass: 1, total: 1 },
  ],
});

export const makeResult = (over: Partial<Result> = {}): Result => ({
  planId: PLAN, status: "decided", winningPitchId: PITCH_A, runnerUpIds: [PITCH_B], reasons: ["most people are in", "it fits everyone's budget"],
  summary: "Saffron Yard won: most of you are in and it fits everyone.", help: null, lockedHow: "organiser", tieBreak: null, tieMessage: null, canPickOther: false,
  needsOrganiserConfirm: false, organiserConfirmed: true, scores: [], engineVersion: "test", lockedAt: "2026-12-04T11:00:00.000Z", ...over,
});

type Place = ResponseOf<"getPlace">["place"];
export const makePlace = (over: Partial<Place> = {}): Place => ({
  id: PLACE_A, name: "Saffron Yard", category: "food", subcategory: "grill", location: { lat: -1.2641, lng: 36.8029 }, areaId: null, priceBand: 2,
  pricePerHeadMinor: 180000, currency: "KES", status: "open", isClaimed: true, distanceM: null,
  address: "12 Riverside Lane, Westlands", cityId: null, phone: "+254000000111", whatsapp: "+254000000222", website: null, instagram: null,
  hours: null, bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null,
  credits: [{ source: "OpenStreetMap", licence: "ODbL", attribution: "© OpenStreetMap contributors" }], ...over,
});

type Hit = ResponseOf<"searchPlaces">["places"][number];
export const makeHits = (): Hit[] => {
  const card = ({ id, name, category, subcategory, location, areaId, priceBand, pricePerHeadMinor, currency, status, isClaimed, distanceM }: Place): Hit =>
    ({ id, name, category, subcategory, location, areaId, priceBand, pricePerHeadMinor, currency, status, isClaimed, distanceM });
  return [card(makePlace()), card(makePlace({ id: PLACE_B, name: "Blue Door Bar", category: "drinks", subcategory: "bar", pricePerHeadMinor: 120000 })), card(makePlace({ id: "66666666-6666-4666-8666-666666666664", name: "Mango Tree Kitchen", pricePerHeadMinor: 150000 }))];
};

type Message = ResponseOf<"listMessages">["messages"][number];
export const makeMessages = (): Message[] => [
  { id: "77777777-7777-4777-8777-777777777771", authorId: null, authorKind: "system", kind: "text", body: "Wanjiru joined the plan.", createdAt: "2026-12-04T09:00:00.000Z" },
  { id: "77777777-7777-4777-8777-777777777772", authorId: WANJIRU, authorKind: "user", kind: "text", body: "Saffron Yard has the best nyama choma.", createdAt: "2026-12-04T09:05:00.000Z" },
  { id: "77777777-7777-4777-8777-777777777773", authorId: ME, authorKind: "user", kind: "text", body: "I'm in. 7pm works.", createdAt: "2026-12-04T09:06:00.000Z" },
  { id: "77777777-7777-4777-8777-777777777774", authorId: null, authorKind: "tilly", kind: "text", body: "Two pitches so far. Voting closes Saturday at 1pm.", createdAt: "2026-12-04T09:10:00.000Z" },
];

type Availability = ResponseOf<"listAvailability">;
export const makeAvailability = (): Availability => ({
  answers: [{ userId: ME, answer: "works", ranges: [] }, { userId: WANJIRU, answer: "works", ranges: [] }],
  options: [{ range: { start: START, end: END }, available: [ME, WANJIRU], missing: [OTIENO] }],
});

/** Everything the plan page holds. Defaults: voting, three pitches, the viewer has voted on two. */
export function makeData(over: Partial<PlanData> & { planOver?: Partial<Plan>; as?: string } = {}): PlanData {
  const { planOver, as, ...rest } = over;
  return {
    plan: makePlan(planOver, as ?? world.me), pitches: makePitches(), votes: new Map([[PITCH_A, "in"], [PITCH_B, "maybe"]]), totals: makeTotals(), result: null, tick: 1, ...rest,
  };
}

/** The Plans list: one being voted on, one that is on, one called off, one done. */
export const makeSummaries = (): PlanSummary[] => [
  { id: PLAN, title: "Saturday dinner", occasion: "dinner", status: "voting", planDate: "2026-12-05", deadline: DEADLINE, myRole: "organiser", myState: "in", memberCount: 3 },
  { id: "44444444-4444-4444-8444-444444444445", title: null, occasion: "drinks", status: "locked", planDate: "2026-12-06", deadline: null, myRole: "member", myState: "in", memberCount: 5 },
  { id: "44444444-4444-4444-8444-444444444446", title: "Otieno's birthday", occasion: "birthday", status: "happened", planDate: "2026-11-28", deadline: null, myRole: "member", myState: "in", memberCount: 8 },
  { id: "44444444-4444-4444-8444-444444444447", title: null, occasion: "brunch", status: "cancelled", planDate: "2026-11-22", deadline: null, myRole: "organiser", myState: "in", memberCount: 1 },
];

/** Square up for three people on a KSh 3,000 bill with a 10% tip. */
export const makeShares = () => ({
  ok: true as const, billShillings: 3000, tipShillings: 300, totalShillings: 3300,
  lines: [{ memberId: ME, share: 1100 }, { memberId: WANJIRU, share: 1100 }, { memberId: OTIENO, share: 1100 }],
});
