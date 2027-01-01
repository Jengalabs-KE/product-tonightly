// Every state of the plan pages the tests and the screenshot script draw, by name. Each is drawn
// through the component's own `initial` prop: the same component the route shows, started in a
// given state, with no API. Made-up data only (world.ts).
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ApiCallError } from "@tonightly/contracts";
import { PlanTheme } from "../kit";
import type { IDecideView, IDecideWords } from "@tonightly/contracts";
import { AskGroup } from "../AskGroup";
import { NewPlan } from "../NewPlan";
import { PlanHome, preloadPlanParts, type PlanHomeInitial } from "../PlanHome";
import { PlansList } from "../PlansList";
import { SelfBookingScreen, type SelfBookingInitial } from "../SelfBooking";
import { ME, PITCH_A, PITCH_B, PITCH_C, PLAN, WANJIRU, makeAvailability, makeData, makeHits, makeMessages, makePlace, makePlan, makeResult, makeSummaries, member, NJERI, OTIENO, world } from "./world";

type View = { as?: string; search?: string; el: () => ReactElement };

// The views are drawn without effects, so the parts that load after the first screen are fetched first.
await preloadPlanParts();

const home = (initial: PlanHomeInitial) => <PlanHome planId={PLAN} initial={{ time: { list: makeAvailability(), answer: "works" }, needs: { saved: "none" }, chat: { messages: makeMessages() }, ...initial }} />;
const locked = { status: "locked" as const, agreedWindow: makePlan().proposedWindow, deadline: null };
// T37: a group-loop plan with the organiser's pinned note.
const NOTE = { text: "Budget around 1,500 each. We start at 8 so everyone can make it.", at: "2026-12-04T09:00:00.000Z" };
export const noted = (pinnedNote: typeof NOTE | null) => ({
  loop: { mode: "simple" as const, shape: "pick_place" as const, headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [], pinnedNote },
});

// plan/25: "I decide". Made-up answers and suggestions.
export const makeAsk = (over: Partial<IDecideView> = {}): IDecideView => ({
  phase: "asking", rev: 4, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2026-12-05T16:00:00.000Z", end: "2026-12-05T19:00:00.000Z",
  timeZone: "Africa/Nairobi", timeFixed: false, wallpaper: "night-dinner", inCount: 3, inBeforeChange: 0, changed: null, showName: true,
  people: [{ name: "Amani", state: "in", you: true, beforeChange: false }, { name: "Wanjiru", state: "in", you: false, beforeChange: false }, { name: "Baraka", state: "in", you: false, beforeChange: false },
    { name: "Neema", state: "out", you: false, beforeChange: false }, { name: "Guest", state: "invited", you: false, beforeChange: false }],
  suggestions: [{ id: "99999999-9999-4999-8999-999999999991", by: "Neema", start: "2026-12-05T17:00:00.000Z", placeName: null }, { id: "99999999-9999-4999-8999-999999999992", by: "Baraka", start: null, placeName: "Pepper Court" }], ...over,
});
export const askedData = (over: Partial<IDecideView> = {}, planOver: Partial<ReturnType<typeof makePlan>> = {}, as?: string) =>
  makeData({ as, pitches: makeData().pitches.slice(0, 1), votes: new Map(), totals: null, planOver: { deadline: null, title: null, loop: { ...noted(null).loop, iDecide: makeAsk(over) }, ...planOver } });
const asked = (over: Partial<IDecideView> = {}, planOver: Partial<ReturnType<typeof makePlan>> = {}, initial: PlanHomeInitial["ask"] = {}, as?: string) => home({ data: askedData(over, planOver, as), ask: initial });
export const TYPED: IDecideWords[] = [
  "Could we eat first? 8:30 suits me", "<script>alert(1)</script><b>bold</b>", "https://evil.example/pay or +254 700 000 000 or a@evil.example", "[tap](javascript:alert(1))",
].map((text, i) => ({ id: `99999999-9999-4999-8999-99999999988${i}`, by: i === 1 ? "<i>Guest</i>" : i ? "Guest" : "Neema", text, hidden: false }))
  .concat({ id: "99999999-9999-4999-8999-999999999889", by: "Baraka", text: "Hidden words", hidden: true });
const hidden = { people: null, suggestions: null };

// pf35b: the booking page, before the venue is asked, after WhatsApp opened, and after the organiser said they asked.
const asks = (over: Partial<SelfBookingInitial> = {}) => {
  const { id, name, phone, whatsapp } = makePlace();
  return <SelfBookingScreen planId={PLAN} initial={{ plan: makePlan(locked), placeId: id, placeName: name, booking: null, contact: { phone, whatsapp }, ...over }} />;
};
const askedBooking = {
  id: "77777777-7777-4777-8777-777777777771", planId: PLAN, placeId: makePlace().id, route: "message" as const, state: "handed_off" as const, label: "Not confirmed yet" as const, code: "TNL-4F2K",
  slot: "2026-12-05T16:00:00.000Z", confirmedSlot: null, partySize: 1, spendPerHeadMinor: null, approvalNeeded: null, insideStandingApproval: false, arrivedAt: null, createdAt: "2026-12-04T12:00:00.000Z",
};

export const VIEWS: Record<string, View> = {
  "ask-from-place": { search: `placeId=${makePlace().id}`, el: () => <AskGroup initial={{ target: { kind: "place", id: makePlace().id, name: "Mlima Rooftop", startsAt: null, days: false } }} /> },
  "ask-event": { search: "eventId=e", el: () => <AskGroup initial={{ target: { kind: "event", id: "e", name: "Taarab Live", startsAt: "2026-12-05T18:00:00.000Z", days: false } }} /> },
  "ask-search": { el: () => <AskGroup initial={{ hits: makeHits() }} /> },
  "ask-asking": { el: () => asked() },
  "ask-sheet": { search: "send=ask", el: () => asked({ inCount: 1, suggestions: [] }) },
  "ask-changed": { el: () => asked({ changed: "time", inCount: 1, inBeforeChange: 2, people: makeAsk().people!.map((p) => ({ ...p, beforeChange: !p.you })) }, {}, { editTime: true }) },
  "ask-on-sheet": { el: () => asked({ phase: "on" }, locked, { send: "on", place: makePlace() }) },
  "ask-event-called-off": { el: () => asked({ calledOff: true, timeFixed: true, place: { name: "Sunrise yoga", area: "Karura", kind: "event" } }) },
  "ask-event-called-off-on": { el: () => asked({ calledOff: true, timeFixed: true, phase: "on", place: { name: "Sunrise yoga", area: "Karura", kind: "event" } }, locked, { place: makePlace() }) },
  "ask-pick-called-off": { search: "eventId=e", el: () => <AskGroup initial={{ target: { kind: "event", id: "e", name: "Sunrise yoga", startsAt: "2026-12-05T03:30:00.000Z", days: false, calledOff: true } }} /> },
  "ask-closed": { el: () => asked({ closed: "all" }) },
  "ask-closed-on": { el: () => asked({ closed: "part", phase: "on" }, locked, { place: makePlace() }) },
  "ask-closed-member": { as: WANJIRU, el: () => asked({ ...hidden, closed: "all" }, {}, {}, WANJIRU) },
  "ask-on": { el: () => asked({ phase: "on" }, locked, { place: makePlace() }) },
  "ask-off": { el: () => asked({ phase: "off" }, { status: "cancelled" }) },
  "ask-off-sheet": { el: () => asked({ phase: "off" }, { status: "cancelled" }, { send: "off", venue: ["Hi, we have to cancel our table. Thank you."] }) },
  "ask-over": { el: () => asked({ phase: "over" }, { status: "expired" }) },
  "ask-over-on": { el: () => asked({ phase: "over" }, locked) },
  "ask-gone": { el: () => asked({ place: { name: null, area: null, kind: "place" } }) },
  "ask-member": { as: WANJIRU, el: () => asked(hidden, {}, {}, WANJIRU) },
  // Made-up words from guests, some hostile: they are drawn as the letters typed.
  "ask-words": { el: () => asked({}, {}, { words: { words: TYPED } }) },
  "ask-words-on": { el: () => asked({ phase: "on" }, locked, { place: makePlace(), words: { words: TYPED } }) },
  "ask-words-over": { el: () => asked({ phase: "over" }, locked, { words: { words: TYPED } }) },
  "ask-words-event": { el: () => asked({ timeFixed: true }, {}, { words: { words: TYPED.slice(0, 1) } }) },
  "ask-words-report": { el: () => asked({}, {}, { words: { words: TYPED, ask: "report" } }) },
  "ask-words-remove": { el: () => asked({}, {}, { words: { words: TYPED, ask: "remove" } }) },
  "ask-words-member": { as: WANJIRU, el: () => asked(hidden, {}, { words: { words: TYPED } }, WANJIRU) },
  "ask-change-place": { el: () => asked({}, {}, { editPlace: makeHits() }) },
  "ask-confirm-cancel": { el: () => asked({}, {}, { confirm: "cancel" }) },
  "plans-list": { el: () => <PlansList initial={{ plans: makeSummaries() }} /> },
  "plans-empty": { el: () => <PlansList initial={{ plans: [] }} /> },
  "plans-loading": { el: () => <PlansList /> },
  "plans-failed": { el: () => <PlansList initial={{ failed: true }} /> },
  "plans-asked": { el: () => <PlansList initial={{ plans: [], asked: true }} /> },
  "new-plan": { el: () => <NewPlan initial={{ crews: [{ id: "88888888-8888-4888-8888-888888888888", name: "Friday crew", memberCount: 6 }] }} /> },
  "new-plan-ask-on": { el: () => <NewPlan askOn initial={{ crews: [] }} /> },
  "new-plan-from-place": { search: `placeId=${makePlace().id}`, el: () => <NewPlan initial={{ target: { name: "Saffron Yard", category: "food" } }} /> },
  // The organiser, voting open, three pitches in.
  "plan-voting": { search: "invite=1", el: () => home({ data: makeData() }) },
  // A friend, voting open: her own budget is saved, the lock panel and deadline are not hers.
  "plan-voting-member": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU }), needs: { budget: "4321", tags: ["seafood"], saved: "saved" } }) },
  "plan-time-unanswered": { as: NJERI, el: () => home({ data: makeData({ planOver: { members: [...makePlan().members.filter((m) => m.userId !== NJERI), member(NJERI, { answered: false, state: "in" })] }, as: NJERI }), time: { list: makeAvailability(), answer: undefined } }) },
  "plan-waiting": { el: () => home({ data: makeData({ planOver: { settings: { ...makePlan().settings, approvalNeeded: true }, members: [...makePlan().members, member(NJERI, { joinApproved: false, answered: false, state: "invited" })] } }) }) },
  "plan-no-pitches": { el: () => home({ data: makeData({ pitches: [], votes: new Map(), totals: null, planOver: { status: "gathering", pitchAllowance: { limit: 3, used: 0, left: 3 } } }) }) },
  "plan-swipe": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, votes: new Map() }), pitches: { mode: "swipe" } }) },
  "plan-swipe-done": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, votes: new Map([[PITCH_A, "in"], [PITCH_B, "maybe"], [PITCH_C, "pass"]]) }), pitches: { mode: "swipe" } }) },
  "plan-organiser-unvoted": { el: () => home({ data: makeData({ votes: new Map(), totals: { ...makeData().totals!, voters: 0, pitches: [] } }), needs: { saved: "saved" } }) },
  "plan-deadline-changed": { el: () => home({ data: makeData(), deadline: { msg: { tone: "success", text: "Voting deadline changed. The crew sees the new time." } } }) },
  "plan-pitch-search": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU }), pitches: { searchOpen: true, hits: makeHits(), msg: { tone: "success", text: "Pitched Mango Tree Kitchen. 1 left." } } }) },
  "plan-deciding": { el: () => home({ data: makeData(), lock: { deciding: true } }) },
  "plan-itson": { el: () => home({ data: makeData({ planOver: locked, result: makeResult() }), decided: { place: makePlace() } }) },
  "plan-itson-member": { as: OTIENO, el: () => home({ data: makeData({ as: OTIENO, planOver: locked, result: makeResult({ tieMessage: "It was a tie, so we flipped a coin.", needsOrganiserConfirm: true, organiserConfirmed: false }) }), decided: { place: makePlace() } }) },
  "plan-itson-confirm": { el: () => home({ data: makeData({ planOver: locked, result: makeResult({ tieMessage: "It was a tie, so we flipped a coin.", canPickOther: true, needsOrganiserConfirm: true, organiserConfirmed: false }) }), decided: { place: makePlace({ whatsapp: null }) } }) },
  // A friend who has not voted yet: the totals wait for her own vote.
  "plan-voting-unvoted": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, votes: new Map() }) }) },
  "plan-itson-booking": { el: () => home({ data: makeData({ planOver: { ...locked, status: "booking" }, result: makeResult() }), decided: { place: makePlace() } }) },
  "plan-itson-booked": { el: () => home({ data: makeData({ planOver: { ...locked, status: "booked" }, result: makeResult() }), decided: { place: makePlace() } }) },
  "plan-no-winner": { el: () => home({ data: makeData({ planOver: locked, result: makeResult({ status: "nothing_passes", winningPitchId: null, runnerUpIds: [], reasons: [], summary: null, help: "Nothing on the list fits everyone's budget. Pitch a cheaper spot and vote again." }) }) }) },
  "plan-note-member": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, planOver: noted(NOTE) }) }) },
  "plan-note-organiser": { el: () => home({ data: makeData({ planOver: noted(NOTE) }), note: { msg: { tone: "success", text: "Note pinned. 2 people who are Going or Maybe were told." } } }) },
  "plan-note-empty": { el: () => home({ data: makeData({ planOver: noted(null) }) }) },
  "plan-note-editing": { el: () => home({ data: makeData({ planOver: noted(NOTE) }), note: { editing: true, draft: NOTE.text } }) },
  "plan-cancelled": { el: () => home({ data: makeData({ planOver: { status: "cancelled", deadline: null } }) }) },
  // F17: right after calling it off, Undo; a friend sees no way back; the time has passed; back on after a booking.
  "plan-cancelled-undo": { el: () => home({ data: makeData({ planOver: { status: "cancelled", deadline: null } }), undo: true }) },
  "plan-cancelled-member": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, planOver: { status: "cancelled", deadline: null } }) }) },
  "plan-cancelled-past": { el: () => home({ data: makeData({ planOver: { status: "cancelled", deadline: null, proposedWindow: { start: "2026-12-04T10:00:00.000Z", end: "2026-12-04T13:00:00.000Z" } } }) }) },
  "plan-restored-booked": { el: () => home({ data: makeData({ planOver: locked, result: makeResult() }), decided: { place: makePlace() }, restored: { from: "booked", to: "locked", bookingStaysCancelled: true } }) },
  // F19: the organiser alone, with no place yet, and with places.
  "plan-alone-no-pitches": { el: () => home({ data: makeData({ pitches: [], votes: new Map(), totals: null, planOver: { status: "gathering", members: [member(ME)], pitchAllowance: { limit: 3, used: 0, left: 3 } } }) }) },
  "plan-alone": { el: () => home({ data: makeData({ planOver: { members: [member(ME), member(WANJIRU, { state: "out" })] } }) }) },
  "plan-leave": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU }), confirm: "leave" }) },
  "plan-call-off": { el: () => home({ data: makeData(), confirm: "cancel" }) },
  "plan-loading": { el: () => <PlanHome planId={PLAN} /> },
  "plan-missing": { el: () => home({ error: new ApiCallError(404, "not_found", "No such Plan.") }) },
  "plan-error": { el: () => home({ error: new ApiCallError(0, "network", "Network request failed") }) },
  // F19: invites nobody answered. Last in the list, so earlier snapshots keep their ids.
  "plan-unanswered": { el: () => home({ data: makeData({ planOver: { members: [member(ME), member(NJERI, { answered: false, state: "invited" })] } }) }) },
  "plan-unanswered-no-pitches": { el: () => home({ data: makeData({ pitches: [], votes: new Map(), totals: null, planOver: { status: "gathering", members: [member(ME), member(NJERI, { answered: false, state: "invited" })], pitchAllowance: { limit: 3, used: 0, left: 3 } } }) }) },
  "plan-time-up": { el: () => home({ data: makeData({ planOver: { extended: true, deadline: "2026-01-01T00:00:00.000Z" } }) }) },
  // pf35e: Simply decide, the web's default. Only the organiser adds places, so a friend's limit is 0.
  "plan-simple-made": { search: "invite=1", el: () => home({ data: makeData({ pitches: [], votes: new Map(), totals: null, planOver: { ...noted(null), status: "gathering", members: [member(ME)], pitchAllowance: { limit: 3, used: 0, left: 3 } } }) }) },
  "plan-simple-member-no-places": { as: WANJIRU, el: () => home({ data: makeData({ as: WANJIRU, pitches: [], votes: new Map(), totals: null, planOver: { ...noted(null), status: "gathering", pitchAllowance: { limit: 0, used: 0, left: 0 } } }) }) },
  "plan-simple-alone-time-up": { el: () => home({ data: makeData({ pitches: [], votes: new Map(), totals: null, planOver: { ...noted(null), status: "gathering", members: [member(ME)], extended: true, deadline: "2026-01-01T00:00:00.000Z", pitchAllowance: { limit: 3, used: 0, left: 3 } } }) }) },
  "booking-start": { el: () => asks() },
  "booking-opened": { el: () => asks({ opened: { how: "whatsapp", size: 2, slot: "2026-12-05T16:00:00.000Z", words: "", placeId: makePlace().id } }) },
  "booking-no-number": { el: () => asks({ contact: { phone: "+254000000111", whatsapp: null } }) },
  "booking-made-up": { el: () => asks({ placeName: "Demo Rooftop (demo)" }) },
  "booking-asked": { el: () => asks({ plan: makePlan({ ...locked, status: "booking" }), booking: askedBooking }) },
};

export type ViewName = keyof typeof VIEWS;

/** The view as HTML, inside the plan pages' theme wrapper, the way the plans layout draws it. */
export function draw(name: string): string {
  const v = VIEWS[name];
  if (!v) throw new Error(`no view called ${name}`);
  world.me = v.as ?? ME;
  world.search = v.search ?? "";
  try {
    return renderToStaticMarkup(<PlanTheme>{v.el()}</PlanTheme>);
  } finally {
    world.me = ME;
    world.search = "";
  }
}

/** The part of a drawing inside the kit's root: the view itself, without the theme wrapper's variables. */
export const inner = (html: string): string => html.slice(html.indexOf(">", html.indexOf('class="p2 ')) + 1);

/** Words as a person reads them. */
export const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** One element with everything inside it, starting at the tag that matches `open`. */
export function block(html: string, open: RegExp): string | null {
  const m = open.exec(html);
  if (!m) return null;
  const tag = /^<([a-z0-9]+)/.exec(m[0])?.[1];
  if (!tag) return null;
  const step = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "g");
  step.lastIndex = m.index;
  let depth = 0;
  for (let s = step.exec(html); s; s = step.exec(html)) {
    depth += s[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(m.index, step.lastIndex);
  }
  return null;
}

/** Every open tag of this kind, as text: `tags(html, "button")`. */
export const tags = (html: string, tag: string): string[] => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "g"))].map((m) => m[0]);
