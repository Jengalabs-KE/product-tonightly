import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { squareUp as b23SquareUp } from "../../../../../../services/payments/src/squareup";
import type { Booking } from "../../plan/data/booking";
import type { Pitch, Plan, Result } from "../../plan/logic/types";
import { buildIcs, icsEscape, icsFold, icsFileName } from "../logic/calendar";
import { buildCard, cardTimes, morningAfter, nightPitch, phaseOf, readCard, whoLine, type NightCard } from "../logic/card";
import { alertTimes, checkState, sharePlanMessage, HOME_SAFE_OFF } from "../logic/homeSafe";
import { directionsUrl, googleCalendarUrl, rideLinks, smsUrl, telUrl } from "../logic/links";
import { remindersFor, whenText } from "../logic/reminders";
import { computeSplit, formatKsh, maskPhone, parseAmount, splitMessage, type SplitDraft } from "../logic/split";
import { squareUp as copySquareUp } from "../logic/b23/squareup";

const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
const WANJIRU = "11111111-1111-4111-8111-111111111111";
const OTIENO = "22222222-2222-4222-8222-222222222222";
const ACHIENG = "33333333-3333-4333-8333-333333333333";
const PLAN = "44444444-4444-4444-8444-444444444444";
const PITCH = "55555555-5555-4555-8555-555555555555";
const PLACE = "66666666-6666-4666-8666-666666666666";
const DAY = "2026-12-05"; // a Saturday
const at = (iso: string) => Date.parse(iso);

function plan(over: Partial<Plan> = {}): Plan {
  const m = (userId: string, firstName: string, role: "organiser" | "member", state: "in" | "maybe" | "out" | "invited") => ({
    userId, firstName, photoPath: null, kind: "member" as const, role, state, joinedVia: "app" as const, joinApproved: true, answered: true, joinedAt: "2026-12-01T10:00:00Z",
  });
  return {
    id: PLAN, title: null, occasion: "dinner", kind: "plan", status: "booked", crewId: null, cityId: null, areaId: null, planDate: DAY,
    proposedWindow: { start: "2026-12-05T19:30:00+03:00", end: "2026-12-05T22:00:00+03:00" }, agreedWindow: null, deadline: null, extended: false,
    settings: { anonymousPitches: true, openVoting: false, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
    linkCode: null, keycode: null, organiserId: WANJIRU, myRole: "member", myState: "in",
    members: [m(WANJIRU, "Wanjiru", "organiser", "in"), m(ME, "Amani", "member", "in"), m(OTIENO, "Otieno", "member", "maybe"), m(ACHIENG, "Achieng", "member", "out")],
    pitchAllowance: { limit: 2, used: 0, left: 2 }, version: 3, createdAt: "2026-12-01T10:00:00Z",
    ...over,
  } as Plan;
}
const pitch: Pitch = {
  id: PITCH, placeId: PLACE, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags: [], status: "active",
  target: { name: "Saffron Yard", category: "food", areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: "KES", startsAt: null, label: "verified" },
  pitchedBy: null, mine: false, createdAt: "2026-12-02T10:00:00Z",
} as Pitch;
const result = { planId: PLAN, status: "decided", winningPitchId: PITCH, lockedAt: "2026-12-03T10:00:00Z" } as unknown as Result;
const booking = (over: Partial<Booking> = {}): Booking => ({
  id: "b1", planId: PLAN, pitchId: PITCH, route: "whatsapp", state: "confirmed",
  details: { venue: "Saffron Yard", planDate: DAY, time: 20 * 60, window: null, partySize: 5, name: "Wanjiru", notes: "" },
  sentAt: 0, seenAt: 0, counterTime: null, code: "PLS-48K2", freeCancelUntil: "Until 4pm Fri", replyMinutes: 20, createdAt: 0, decision: result.lockedAt, updatedAt: 0, ...over,
});
const place = { address: "Mpaka Rd, Westlands", lat: -1.2649, lng: 36.8037, phone: "+254000000111", whatsapp: null, category: "food", parking: null, credits: ["© OpenStreetMap contributors"] };

function card(over: { plan?: Partial<Plan>; booking?: Booking | null; place?: typeof place | null } = {}): NightCard {
  return buildCard({ plan: plan(over.plan), pitches: [pitch], result, booking: over.booking === undefined ? booking() : over.booking, place: over.place === undefined ? place : over.place, event: null, myId: ME, now: at("2026-12-04T09:00:00Z") });
}

describe("the night card", () => {
  it("the plan's booked time wins over an older one kept on this phone (walk 4, M2)", () => {
    const agreedWindow = { start: "2026-12-05T21:00:00+03:00", end: "2026-12-05T23:00:00+03:00" };
    const c = card({ plan: { agreedWindow } });
    expect([c.startMin, c.endMin, c.timeFrom]).toEqual([21 * 60, 23 * 60, "booking"]);
    // Until the server has the plan as booked, the phone's own booking is all there is.
    expect(card({ plan: { agreedWindow, status: "locked" } }).startMin).toBe(20 * 60);
  });

  it("uses the booked time, venue, code and people the group already sees", () => {
    const c = card();
    expect(c.venue?.name).toBe("Saffron Yard");
    expect(c.startMin).toBe(20 * 60);
    expect(c.timeFrom).toBe("booking");
    expect(c.booking).toMatchObject({ confirmed: true, code: "PLS-48K2", partySize: 5, by: "tilly" });
    expect(cardTimes(c)).toEqual({ start: at("2026-12-05T17:00:00Z"), end: at("2026-12-05T19:00:00Z") });
    expect(whoLine(c)).toBe("2 going · 1 maybe · 1 can't make it");
    // pf20-fix2: the plan's own count takes in guests who are not members.
    expect(whoLine(card({ plan: { coming: { count: 6, maybe: 1, setByHand: false, names: [] } } }))).toBe("6 going · 1 maybe · 1 can't make it");
    expect(c.title).toBe("Dinner");
  });

  it("counts browser guests from the plan's own count, names them, and keeps them out of the people list (the bill adds them itself)", () => {
    const names = [{ firstName: "Amani", guest: false }, { firstName: "Akinyi", guest: true }, { firstName: "Baraka", guest: true }];
    const solo = { members: plan().members.slice(0, 1) };
    const c = card({ plan: { ...solo, coming: { count: 3, maybe: 0, setByHand: false, names } } });
    expect(whoLine(c)).toBe("3 going, with Akinyi and Baraka");
    expect(c.people).toHaveLength(1);
    expect(whoLine(readCard(JSON.stringify(c))!)).toBe("3 going, with Akinyi and Baraka");
    expect(whoLine(card({ plan: { ...solo, coming: { count: 8, maybe: 1, setByHand: true, names: names.slice(0, 1) } } }))).toBe("8 going · 1 maybe");
    // A card saved by the version before this one has no count.
    expect(whoLine(readCard(JSON.stringify({ ...card(), coming: undefined }))!)).toBe("2 going · 1 maybe · 1 can't make it");
  });

  it("falls back to the window when nothing is booked, and ignores an ended booking", () => {
    const c = card({ booking: booking({ state: "declined" }) });
    expect(c.booking).toBeNull();
    expect(c.startMin).toBe(19 * 60 + 30);
    expect(c.endMin).toBe(22 * 60);
    expect(c.timeFrom).toBe("window");
  });

  it("has no venue or booking while the plan is still voting", () => {
    const c = buildCard({ plan: plan({ status: "voting" }), pitches: [pitch], result: null, booking: booking(), place, event: null, myId: ME, now: 0 });
    expect(c.venue).toBeNull();
    expect(c.booking).toBeNull();
    expect(phaseOf(c, at("2026-12-05T10:00:00Z"))).toBe("not_decided");
  });

  it("holds no private needs or member phone numbers (only what shared screens show)", () => {
    const json = JSON.stringify(card());
    expect(json).not.toMatch(/budget|notTonight|startPoint|needs/i);
    // People carry an ID, a first name and in/maybe/out only; the one number is the venue's public one.
    for (const p of card().people) expect(Object.keys(p).sort()).toEqual(["guest", "id", "me", "name", "organiser", "state"]);
    expect(json.match(/\+254\d+/g)).toEqual(["+254000000111"]);
  });

  it("knows the phase of the night from the clock", () => {
    const c = card();
    expect(phaseOf(c, at("2026-12-03T12:00:00Z"))).toBe("ahead");
    expect(phaseOf(c, at("2026-12-05T08:00:00Z"))).toBe("today");
    expect(phaseOf(c, at("2026-12-05T15:30:00Z"))).toBe("soon");
    expect(phaseOf(c, at("2026-12-05T18:00:00Z"))).toBe("on");
    expect(phaseOf(c, at("2026-12-05T22:00:00Z"))).toBe("after");
    expect(phaseOf(c, at("2026-12-06T07:00:00Z"))).toBe("morning");
    expect(phaseOf(c, at("2026-12-07T07:00:00Z"))).toBe("past");
    expect(phaseOf(card({ plan: { status: "cancelled" } }), at("2026-12-05T18:00:00Z"))).toBe("called_off");
  });

  it("puts the morning after on the same day when the night ends after midnight", () => {
    const end = at("2026-12-05T23:30:00Z"); // 2:30am Saturday in Nairobi
    expect(morningAfter(end, "Africa/Nairobi").morning).toBe(at("2026-12-06T03:00:00Z"));
    expect(morningAfter(at("2026-12-05T20:00:00Z"), "Africa/Nairobi").morning).toBe(at("2026-12-06T03:00:00Z"));
  });

  it("follows the booking to the runner-up after the winner said no (venue, code and time together)", () => {
    const RUNNER = "77777777-7777-4777-8777-777777777777";
    const runner = { ...pitch, id: RUNNER, placeId: "88888888-8888-4888-8888-888888888888", target: { ...pitch.target!, name: "Mezze & Co" } } as Pitch;
    const b = booking({ pitchId: RUNNER, code: "PLS-RUN1", details: { ...booking().details, venue: "Mezze & Co", time: 21 * 60 } });
    expect(nightPitch(result, [pitch, runner], b)?.id).toBe(RUNNER);
    const c = buildCard({ plan: plan(), pitches: [pitch, runner], result, booking: b, place: null, event: null, myId: ME, now: 0 });
    expect(c.venue?.name).toBe("Mezze & Co");
    expect(c.venue?.placeId).toBe(runner.placeId);
    expect(c.booking?.code).toBe("PLS-RUN1");
    expect(c.startMin).toBe(21 * 60);
    // A declined runner-up booking sends the card back to the winner.
    expect(nightPitch(result, [pitch, runner], { ...b, state: "declined" })?.id).toBe(PITCH);
  });

  it("after a restart, a runner-up night stays at the runner-up with its code (no booking came back)", () => {
    const RUNNER = "77777777-7777-4777-8777-777777777777";
    const runner = { ...pitch, id: RUNNER, placeId: "88888888-8888-4888-8888-888888888888", target: { ...pitch.target!, name: "Mezze & Co" } } as Pitch;
    const before = buildCard({ plan: plan(), pitches: [pitch, runner], result, booking: booking({ pitchId: RUNNER, code: "PLS-RUN1", details: { ...booking().details, time: 21 * 60 } }), place: null, event: null, myId: ME, now: 0 });
    expect(nightPitch(result, [pitch, runner], null, before)?.id).toBe(RUNNER);
    const after = buildCard({ plan: plan(), pitches: [pitch, runner], result, booking: null, saved: before, place: null, event: null, myId: ME, now: 1 });
    expect(after.venue?.name).toBe("Mezze & Co");
    expect(after.booking?.code).toBe("PLS-RUN1");
    expect(after.startMin).toBe(21 * 60);
  });

  it("after a re-vote, an old saved booking and place are history", () => {
    const RUNNER = "77777777-7777-4777-8777-777777777777";
    const runner = { ...pitch, id: RUNNER, placeId: "88888888-8888-4888-8888-888888888888", target: { ...pitch.target!, name: "Mezze & Co" } } as Pitch;
    const before = buildCard({ plan: plan(), pitches: [pitch, runner], result, booking: booking({ pitchId: RUNNER, code: "PLS-OLD1" }), place: null, event: null, myId: ME, now: 0 });
    expect(before.decision).toBe(result.lockedAt);
    const revoted = { ...result, lockedAt: "2026-12-04T18:00:00Z" } as Result;
    const after = buildCard({ plan: plan(), pitches: [pitch, runner], result: revoted, booking: null, saved: before, place: null, event: null, myId: ME, now: 1 });
    expect(after.venue?.name).toBe("Saffron Yard");
    expect(after.booking).toBeNull();
  });

  it("keeps the saved booking when no booking comes back (failed call, restart), but not for another place", () => {
    const savedCard = card();
    const c = buildCard({ plan: plan(), pitches: [pitch], result, booking: null, saved: savedCard, place, event: null, myId: ME, now: 0 });
    expect(c.booking?.code).toBe("PLS-48K2");
    expect(c.startMin).toBe(20 * 60);
    const ended = buildCard({ plan: plan(), pitches: [pitch], result, booking: booking({ state: "cancelled_by_user" }), saved: savedCard, place, event: null, myId: ME, now: 0 });
    expect(ended.booking).toBeNull();
    const elsewhere = { ...savedCard, venue: { ...savedCard.venue!, placeId: "99999999-9999-4999-8999-999999999999" } };
    expect(buildCard({ plan: plan(), pitches: [pitch], result, booking: null, saved: elsewhere, place, event: null, myId: ME, now: 0 }).booking).toBeNull();
  });

  it("a saved request or table goes once the plan says it has none", () => {
    const again = (saved: NightCard, status: Plan["status"]) => buildCard({ plan: plan({ status }), pitches: [pitch], result, booking: null, saved, place, event: null, myId: ME, now: 0 }).booking;
    const asked = card({ plan: { status: "booking" }, booking: booking({ state: "sent", on: "sent", code: null }) });
    expect(asked.booking).toMatchObject({ confirmed: false, on: "sent" });
    expect(again(asked, "booking")).toMatchObject({ on: "sent" });
    expect(again(asked, "locked")).toBeNull();
    expect(again(asked, "booked")).toBeNull();
    expect(again(card(), "happened")?.code).toBe("PLS-48K2");
    expect(again(card(), "locked")).toBeNull();
  });

  it("a saved wait for the organiser's OK stands while the plan is locked", () => {
    const waits = card({ plan: { status: "locked" }, booking: booking({ route: "call_self", state: "needs_ok", on: "draft", code: null }) });
    const again = (status: Plan["status"]) => buildCard({ plan: plan({ status }), pitches: [pitch], result, booking: null, saved: waits, place, event: null, myId: ME, now: 0 }).booking;
    expect(again("locked")).toMatchObject({ state: "needs_ok", confirmed: false });
    expect(again("booked")).toBeNull();
  });

  it("a request the plan moved on from does not move the night to its place", () => {
    const other = { ...pitch, id: "77777777-7777-4777-8777-777777777777", placeId: "88888888-8888-4888-8888-888888888888", target: { ...pitch.target!, name: "Old Place" } } as Pitch;
    const handoff = { withDesk: false, line: "Your plan changed.", nameChange: null };
    const at0 = (over: Partial<Booking>) => buildCard({ plan: plan({ status: "booking" }), pitches: [pitch, other], result, booking: booking({ pitchId: other.id, state: "waiting", on: "waiting", ...over }), place, event: null, myId: ME, now: 0 });
    expect(at0({ handoff }).venue?.name).toBe("Saffron Yard");
    expect(at0({ handoff }).booking?.moved).toBe(true);
    expect(at0({}).venue?.name).toBe("Old Place");
  });

  it("reads back only cards of this version", () => {
    expect(readCard(JSON.stringify(card()))?.planId).toBe(PLAN);
    expect(readCard('{"v":0}')).toBeNull();
    expect(readCard("not json")).toBeNull();
  });
});

describe("links", () => {
  const v = card().venue!;
  it("opens directions with the pin, or the name and address without one", () => {
    expect(directionsUrl(v, "google")).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.2649%2C36.8037");
    expect(directionsUrl({ ...v, lat: null, lng: null }, "google")).toContain(encodeURIComponent("Saffron Yard, Mpaka Rd, Westlands"));
    expect(directionsUrl(v, "apple")).toMatch(/^https:\/\/maps\.apple\.com\/\?daddr=/);
  });
  it("fills the Uber drop-off and says when an app can't", () => {
    const [uber, bolt, little] = rideLinks(v);
    expect(uber!.url).toContain("dropoff[latitude]=-1.2649");
    expect(uber!.fillsDropOff).toBe(true);
    expect(bolt!.fillsDropOff).toBe(false);
    expect(little!.fillsDropOff).toBe(false);
    expect(rideLinks(v, { home: true })[0]!.url).not.toContain("dropoff");
  });
  it("builds calls and texts with digits only", () => {
    expect(telUrl("+254 000 000 111")).toBe("tel:+254000000111");
    expect(smsUrl("+254 000", "Hi & bye")).toBe("sms:+254000?body=Hi%20%26%20bye");
  });
});

describe("calendar file", () => {
  it("escapes and folds lines as RFC 5545 says", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const long = `DESCRIPTION:${"é".repeat(60)}`;
    const folded = icsFold(long);
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(long);
  });
  it("makes one event in UTC with the place, code and a 2-hour alert", () => {
    const ics = buildIcs(card(), at("2026-12-04T09:00:00Z"))!;
    expect(ics).toContain("DTSTART:20261205T170000Z");
    expect(ics).toContain("DTEND:20261205T190000Z");
    expect(ics).toContain("SUMMARY:Dinner at Saffron Yard");
    expect(ics).toContain("LOCATION:Saffron Yard\\, Mpaka Rd\\, Westlands");
    expect(ics).toContain("Booking code: PLS-48K2.");
    expect(ics).toContain(`UID:plan-${PLAN}@plansy`);
    expect(ics).toContain("TRIGGER:-PT2H");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).not.toContain("Amani");
    expect(icsFileName(card())).toBe("plansy-dinner-2026-12-05.ics");
  });
  it("offers Google Calendar with the same times", () => {
    expect(googleCalendarUrl(card(), "x")).toContain("dates=20261205T170000Z%2F20261205T190000Z");
    expect(buildIcs(card({ plan: { planDate: null, proposedWindow: null } as Partial<Plan> }), 0)).toBeNull();
  });
});

describe("an event's status on the night's card (U2)", () => {
  const eventPitch = { ...pitch, placeId: null, eventId: "e0000000-0000-4000-8000-000000000001", target: { ...pitch.target!, eventStatus: "postponed" } } as Pitch;
  const facts = (status?: string) => ({ title: "Jazz night", startsAt: "2026-12-05T17:00:00Z", endsAt: null, ...(status ? { status } : {}) }) as never;
  const make = (event: unknown) => buildCard({ plan: plan(), pitches: [eventPitch], result: { ...result, winnerPitchId: eventPitch.id } as Result, booking: null, place: null, event: event as never, myId: ME, now: 0 });
  it("keeps the event's own status, and the vote list's when the event could not be read", () => {
    expect(make(facts("cancelled")).eventStatus).toBe("cancelled");
    expect(make(null).eventStatus).toBe("postponed");
  });
});

describe("reminders view", () => {
  it("shows nothing for a called-off plan's card (the screen hides them)", () => {
    expect(phaseOf(card({ plan: { status: "cancelled" } }), 0)).toBe("called_off");
  });
  it("shows B24's schedule for someone who is in", () => {
    const r = remindersFor(card(), at("2026-12-05T15:30:00Z"));
    expect(r.map((x) => [x.key, x.state])).toEqual([
      ["day_before", "past"], ["review_nudge", "next"],
    ]);
    expect(r[0]!.at).toBe(at("2026-12-04T15:00:00Z"));
    expect(r[1]!.at).toBe(at("2026-12-06T07:00:00Z"));
  });
  it.each(["cancelled", "postponed"])("lists only the phone's own check when the winning event is %s", (eventStatus) => {
    const off = { ...card(), eventStatus };
    expect(remindersFor(off, 0)).toEqual([]);
    expect(remindersFor(off, 0, { homeSafeAt: at("2026-12-05T21:00:00Z") }).map((x) => x.key)).toEqual(["home_safe"]);
    expect(remindersFor({ ...off, eventStatus: "sold_out" }, 0).map((x) => x.key)).toContain("review_nudge");
  });
  it("leaves out reminders due before the plan was decided (B24 never sent them)", () => {
    const late = buildCard({ plan: plan(), pitches: [pitch], result: { ...result, lockedAt: "2026-12-05T10:00:00Z" } as Result, booking: booking(), place, event: null, myId: ME, now: 0 });
    expect(remindersFor(late, 0).map((x) => x.key)).toEqual(["leave_now", "review_nudge"]);
    // One reminder per plan (U22), 45 minutes before the start; no "2 hours to go" that nobody sends.
    expect(remindersFor(late, 0)[0]!.at).toBe(at("2026-12-05T16:15:00Z"));
    expect(remindersFor(late, 0).map((x) => x.title).join(" ")).not.toMatch(/hours to go|leave/i);
  });
  it("gives a maybe only the day-before reminder, and someone out none", () => {
    const mine = (state: "maybe" | "out") => card({ plan: { members: plan().members.map((m) => (m.userId === ME ? { ...m, state } : m)), myState: state } });
    expect(remindersFor(mine("maybe"), 0).map((x) => x.key)).toEqual(["day_before"]);
    expect(remindersFor(mine("out"), 0)).toEqual([]);
  });
  it("skips the day-before reminder for a plan made less than 12 hours ahead", () => {
    const early = card({ booking: booking({ details: { ...booking().details, time: 5 * 60 } }) });
    expect(remindersFor(early, 0).map((x) => x.key)).not.toContain("day_before");
  });
  it("follows B24's party rules: 3 hours before, no leave-now, no review nudge", () => {
    const party = card({ plan: { kind: "party" } as Partial<Plan> });
    expect(remindersFor(party, 0).map((x) => [x.key, x.title])).toEqual([["day_before", "Day-before reminder"], ["soon", "3 hours to go"]]);
  });
  it("writes times the way people say them", () => {
    expect(whenText(at("2026-12-04T15:00:00Z"), DAY, "Africa/Nairobi")).toBe("Fri 6pm");
    expect(whenText(at("2026-12-05T16:15:00Z"), DAY, "Africa/Nairobi")).toBe("7:15pm");
  });
});

describe("home-safe check", () => {
  const s = { ...HOME_SAFE_OFF, on: true, at: 1_000_000 };
  const half = 30 * 60_000;
  it("asks, asks once more, then counts it missed", () => {
    expect(checkState(HOME_SAFE_OFF, 0)).toBe("off");
    expect(checkState(s, 999_999)).toBe("waiting");
    expect(checkState(s, 1_000_000)).toBe("due");
    expect(checkState(s, 1_000_000 + half)).toBe("second");
    expect(checkState(s, 1_000_000 + 2 * half)).toBe("missed");
    expect(checkState({ ...s, homeAt: 5 }, 9e12)).toBe("done");
    expect(alertTimes(s)).toEqual([1_000_000, 1_000_000 + half]);
  });
  it("'not yet' waits 30 minutes, then asks once more", () => {
    const z = { ...s, snoozedAt: 1_200_000 };
    expect(checkState(z, 1_200_000 + half - 1)).toBe("waiting");
    expect(checkState(z, 1_200_000 + half)).toBe("second");
    expect(checkState(z, 1_200_000 + 2 * half)).toBe("missed");
    expect(alertTimes(z)).toEqual([1_200_000 + half]);
  });
  it("'not yet' before the first check keeps that check and the one after it (pxwalk11)", () => {
    const at = 10_000_000;
    const set = { ...s, at };
    const early = { ...set, snoozedAt: at - 2 * half };
    expect(alertTimes(early)).toEqual([at - half, at, at + half]);
    expect(checkState(early, at - half - 1)).toBe("waiting");
    expect(checkState(early, at - half)).toBe("second");
    expect(checkState(early, at - 1)).toBe("second");
    expect(checkState(early, at)).toBe("due");
    expect(checkState(early, at + half)).toBe("second");
    expect(checkState(early, at + 2 * half)).toBe("missed");
    // Less than 30 minutes before: the ask falls between the two checks, and each time is alerted once.
    expect(alertTimes({ ...set, snoozedAt: at - half / 2 })).toEqual([at, at + half / 2, at + half]);
    expect(alertTimes({ ...set, snoozedAt: at - half })).toEqual([at, at + half]);
    // At the first check and after it: one ask, 30 minutes later.
    expect(alertTimes({ ...set, snoozedAt: at })).toEqual([at + half]);
    expect(alertTimes({ ...set, snoozedAt: at + 1 })).toEqual([at + 1 + half]);
    expect(alertTimes({ ...early, homeAt: 5 })).toEqual([]);
  });
  it("shares where and until when, a map pin and the code; no live location", () => {
    const m = sharePlanMessage(card(), "Amani");
    expect(m).toContain("Amani is at Saffron Yard, Mpaka Rd, Westlands on Sat 5 Dec from 8pm until about 10pm with 1 friend.");
    expect(m).not.toContain("tonight");
    expect(m).toContain("https://www.google.com/maps/search/");
    expect(m).toContain("Booking code PLS-48K2.");
  });
  it("names no end when nothing says when the night ends (U51)", () => {
    const m = sharePlanMessage({ ...card(), endKnown: false }, "Amani");
    expect(m).toContain("on Sat 5 Dec from 8pm with 1 friend.");
    expect(m).not.toContain("until");
  });
});

describe("Square up maths (B23's)", () => {
  const base: SplitDraft = { mode: "even", total: "11,680", tip: 0, members: [WANJIRU, ME, OTIENO, ACHIENG], fixed: {}, items: [] };
  it("reads amounts people type", () => {
    expect(parseAmount("11,680")).toBe(1_168_000);
    expect(parseAmount("KSh 11 680.5")).toBe(1_168_050);
    expect(parseAmount("12.345")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
  it("splits evenly in whole shillings that add up", () => {
    const a = computeSplit(base);
    expect(a.ok && a.result.lines.map((l) => l.share)).toEqual([2920, 2920, 2920, 2920]);
    const b = computeSplit({ ...base, total: "1,001" });
    expect(b.ok && b.result.lines.map((l) => l.share)).toEqual([251, 250, 250, 250]);
    const t = computeSplit({ ...base, tip: 10 });
    expect(t.ok && t.result.totalShillings).toBe(12_848);
  });
  it("custom and by item, and plain words when it doesn't add up", () => {
    const c = computeSplit({ ...base, mode: "custom", fixed: { [ME]: "5,000" } });
    expect(c.ok && c.result.lines.map((l) => l.share)).toEqual([2227, 5000, 2227, 2226]);
    const over = computeSplit({ ...base, mode: "custom", fixed: { [ME]: "20,000" } });
    expect(over).toMatchObject({ ok: false, message: "The fixed amounts add up to more than the bill." });
    const items = computeSplit({ ...base, mode: "by_item", items: [{ id: "a", label: "Wine", price: "4,000", quantity: 1, sharedBy: [WANJIRU, ME] }, { id: "b", label: "Food", price: "6,000", quantity: 1, sharedBy: [] }] });
    expect(items.ok && items.result.lines.map((l) => l.share)).toEqual([3500, 3500, 1500, 1500]);
    const gone = computeSplit({ ...base, mode: "by_item", members: [WANJIRU, ME], items: [{ id: "a", label: "Wine", price: "4,000", quantity: 1, sharedBy: [OTIENO] }] });
    expect(gone).toMatchObject({ ok: false, message: expect.stringContaining("Pick who shared Wine") });
    expect(computeSplit({ ...base, total: "" })).toMatchObject({ ok: false, empty: true });
    expect(computeSplit({ ...base, members: [] })).toMatchObject({ ok: false });
  });
  it("writes the message with names and amounts, never anyone else's number", () => {
    const m = splitMessage({ venue: "Saffron Yard", collector: "Wanjiru", payTo: "+254 000 345 678", total: 11_680, lines: [{ name: "Wanjiru", amount: 2920, collector: true }, { name: "Amani", amount: 2920, collector: false }] });
    expect(m).toBe('Square up for Saffron Yard: KSh 11,680 in all. Amani KSh 2,920. Please send it to Wanjiru on M-Pesa: +254 000 345 678. Then tap "I\'ve paid" in Plansy.');
    expect(formatKsh(-50)).toBe("-KSh 50");
    expect(maskPhone("+254000345678")).toBe("+254 0•• ••• 678");
  });
  it("uses a copy of B23's file that matches it line for line (only the import differs)", () => {
    const strip = (s: string) => s.split("\n").filter((l) => !l.startsWith("//") && !/from "[^"]*money(\.js)?";$/.test(l));
    // Tests run from apps/mobile.
    const original = readFileSync(`${process.cwd()}/../../services/payments/src/squareup.ts`, "utf8");
    const copy = readFileSync(`${process.cwd()}/src/features/night/logic/b23/squareup.ts`, "utf8");
    expect(strip(copy)).toEqual(strip(original));
    const input = { mode: "even" as const, members: ["a", "b", "c"], totalCents: 1_000_099, tip: { kind: "percent" as const, percent: 12.5 } };
    expect(copySquareUp(input)).toEqual(b23SquareUp(input));
  });
});
