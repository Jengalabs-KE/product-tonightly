/**
 * The night's plan card (docs/product/11 screen 33): where, when, who, booking code, directions and
 * parking, built from the Plan bundle (B14), the booking (B14's port) and the place or event.
 *
 * The card is plain data so the phone can keep a copy and open it in flight mode (E12). It holds
 * only what the person already sees on the Plan screens: no one's private needs, no phone numbers
 * of members, no location history.
 */
import { comingGuests, comingOf, placeShutWord } from "@tonightly/contracts";
import { dayOf, isoAt, minutesOf, DEFAULT_TZ } from "../../plan/logic/time";
import { isDecided, occasionLabel } from "../../plan/logic/rules";
import { planMovedOn, type Booking } from "../../plan/data/booking";
import type { Pitch, Plan, PlanStatus, Result } from "../../plan/logic/types";
import { DEFAULT_LENGTH_MIN, morningAfter, SOON_MS, stageOf } from "./stage";

export const CARD_VERSION = 3;

export { DEFAULT_LENGTH_MIN, morningAfter, SOON_MS };

export type PersonState = "in" | "maybe" | "out" | "invited";

export interface CardPerson {
  id: string;
  name: string;
  state: PersonState;
  organiser: boolean;
  me: boolean;
  /** A guest with no app: Plansy cannot notify them. */
  guest?: boolean;
}

export interface CardVenue {
  name: string;
  category: string | null;
  placeId: string | null;
  eventId: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** The venue's own public numbers (from the place page), for "call" and "message". */
  phone: string | null;
  whatsapp: string | null;
  /** Parking in words when we know it; null when we don't (the card then says to ask). */
  parking: string | null;
  /** Source credits we must show with place facts. */
  credits: string[];
  /** The place takes bookings, by its own record. Missing until the place is read, or on a copy saved before this was kept. */
  takesBookings?: boolean;
  /** The place takes walk-ins only. */
  walkIn?: boolean;
}

export interface CardBooking {
  /** Booked and confirmed by the venue (or by the person, when they booked it themselves). */
  confirmed: boolean;
  state: Booking["state"];
  /** The exact state on the server, so the card never says more than is so. Missing on a copy saved before this was kept, and in a test build. */
  on?: Booking["on"];
  /** A person on our desk has it. */
  desk?: boolean;
  /** The plan moved on from this request: it is no table for the plan as it is now. */
  moved?: boolean;
  /** The organiser took the venue's other time, and the venue has yet to get it. */
  tookCounter?: boolean;
  code: string | null;
  freeCancelUntil: string | null;
  partySize: number;
  /** "tilly" (WhatsApp by Plansy) or the person's own message or call. */
  by: "tilly" | "self";
  name: string;
}

export interface NightCard {
  v: typeof CARD_VERSION;
  planId: string;
  title: string;
  /** "party" plans get B24's party reminders (3 hours before, no leave-now, no review nudge). */
  kind: "plan" | "party";
  status: PlanStatus;
  tz: string;
  planDate: string | null;
  /** Minutes after midnight of the plan date (can pass 1440). Null until there is a time. */
  startMin: number | null;
  /** The plan's own start, when a table is booked for later than that: the night is on from then, as on the website and the plan page. */
  openMin?: number | null;
  endMin: number | null;
  /** True when the event or the plan's window says when it ends. Otherwise `endMin` is a stand-in, never printed. */
  endKnown?: boolean;
  /** Where the start time came from, so the card can say "booked for" or "from". */
  timeFrom: "booking" | "event" | "window" | null;
  venue: CardVenue | null;
  booking: CardBooking | null;
  people: CardPerson[];
  /**
   * The server's count of who is coming, and the first names of guests who joined from the link. They
   * are kept out of `people`: they have no account, so no home-safe ask, and Square up adds them itself.
   */
  coming?: { count: number; maybe: number; guests: string[] };
  myId: string;
  myState: PersonState;
  organiserName: string | null;
  /** When this copy was made (ms). Shown as "Saved 2h ago" when offline. */
  savedAt: number;
  /** The decision (result lockedAt) the card was made under: a saved booking counts only for the same one. */
  decision: string | null;
  /** The event's own status when the card was made. Missing on a place, or a copy saved before this was kept. */
  eventStatus?: string | null;
  /** The place's own status, when the night is at a place. Missing on a copy saved before this was kept. */
  placeStatus?: string | null;
}

export interface PlaceFacts {
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  whatsapp: string | null;
  category: string | null;
  parking: string | null;
  credits: string[];
  takesBookings?: boolean;
  walkIn?: boolean;
}

export interface EventFacts {
  title: string;
  /** The event's own status now ("cancelled", "sold_out"…). */
  status?: string;
  startsAt: string;
  endsAt: string | null;
  placeId: string | null;
  venueText: string | null;
  timeZone: string;
}

const nameOf = (m: { firstName: string | null; kind: string }) => m.firstName?.trim() || (m.kind === "guest" ? "Guest" : "Friend");

/** The pitch that won, when the Plan is decided. */
export function winningPitch(result: Result | null, pitches: readonly Pitch[]): Pitch | null {
  if (!result || result.status !== "decided" || !result.winningPitchId) return null;
  return pitches.find((p) => p.id === result.winningPitchId) ?? null;
}

/**
 * The pitch the night is at: the one the current booking is for (a runner-up booked after the winner
 * said no), else the winner. Venue, directions, share text and calendar all follow it.
 */
export function nightPitch(result: Result | null, pitches: readonly Pitch[], booking: Booking | null | undefined, saved?: NightCard | null): Pitch | null {
  const win = winningPitch(result, pitches);
  if (!win) return null;
  // A request the plan moved on from is for another place or time: the night is at the plan's own place.
  const live = booking && !ended(booking) && !(planMovedOn(booking) && booking.state !== "confirmed") ? pitches.find((p) => p.id === booking.pitchId) : undefined;
  if (live) return live;
  // No booking came back at all (a restart, a failed call): the saved card's booked place, if it is
  // still one of this plan's pitches (a runner-up booked after the winner said no).
  if (booking === null && saved?.booking && saved.venue && saved.decision !== null && saved.decision === (result?.lockedAt ?? null)) {
    const v = saved.venue;
    const kept = pitches.find((p) => p.status !== "withdrawn" && (p.placeId ?? null) === v.placeId && (p.eventId ?? null) === v.eventId);
    if (kept) return kept;
  }
  return win;
}

const ENDED_BOOKING: readonly Booking["state"][] = ["withdrawn", "cancelled_by_user", "declined", "no_reply"];

/** No answer in time is still open on the server: the card says so, and the way to it stays. */
const ended = (b: Booking): boolean => ENDED_BOOKING.includes(b.state) && b.on !== "no_reply";

/** A confirmed booking, or one waiting, is shown; history from an earlier decision is not (B14's rule). */
function cardBooking(b: Booking | null | undefined): CardBooking | null {
  if (!b) return null;
  if (ended(b)) return null;
  return {
    confirmed: b.state === "confirmed",
    state: b.state,
    on: b.on,
    desk: b.handoff?.withDesk || undefined,
    moved: (b.state !== "confirmed" && planMovedOn(b)) || undefined,
    tookCounter: b.tookCounter || undefined,
    code: b.code,
    freeCancelUntil: b.freeCancelUntil,
    partySize: b.details.partySize,
    by: b.route === "whatsapp" ? "tilly" : "self",
    name: b.details.name,
  };
}

/** The plan's one count, and its guests by first name. */
function comingCard(plan: Plan): NonNullable<NightCard["coming"]> {
  const c = comingOf(plan);
  return { count: c.count, maybe: c.maybe, guests: comingGuests(c) };
}

export function buildCard(input: {
  plan: Plan;
  pitches: readonly Pitch[];
  result: Result | null;
  /** B14's booking for this decision; `null` also when the booking call failed (B14's port can't tell). */
  booking: Booking | null | undefined;
  /** The copy saved on this phone: its booking is kept when no booking came back (flight mode, a failed call). */
  saved?: NightCard | null;
  place: PlaceFacts | null;
  event: EventFacts | null;
  myId: string;
  now: number;
  tz?: string;
}): NightCard {
  const { plan, result, myId } = input;
  const tz = input.event?.timeZone || input.tz || DEFAULT_TZ;
  const saved = input.saved && input.saved.planId === plan.id && input.saved.myId === myId ? input.saved : null;
  const win = nightPitch(result, input.pitches, input.booking, saved);
  const decided = isDecided(plan.status);
  let booking = decided ? cardBooking(input.booking) : null;
  // No booking came back at all (not "ended"): keep the saved one for the same place, so a failed
  // call or a restart never wipes the code the person needs at the door.
  // Only under the same decision: after a re-vote, an old booking is history (B14's currentBooking rule).
  const sameDecision = !!saved && saved.decision !== null && saved.decision === (result?.lockedAt ?? null);
  // The plan was read just now: a kept request stands only while the plan is still booking, and a kept table
  // only while the plan has one (or is over). Otherwise the copy is older than what the plan says.
  // One that waits for the organiser's OK leaves the plan locked.
  const stands = saved?.booking?.confirmed ? plan.status !== "booking" && plan.status !== "locked"
    : plan.status === "booking" || (saved?.booking?.state === "needs_ok" && plan.status === "locked");
  const keepSaved = decided && stands && input.booking === null && sameDecision && !!saved?.booking && !!win && saved!.venue?.placeId === (win.placeId ?? null) && saved!.venue?.eventId === (win.eventId ?? null);
  if (keepSaved) booking = saved!.booking;
  const day = plan.planDate ?? (input.event ? dayOf(new Date(input.event.startsAt), tz) : null);

  let startMin: number | null = null;
  let endMin: number | null = null;
  let timeFrom: NightCard["timeFrom"] = null;
  const window = plan.agreedWindow ?? plan.proposedWindow;
  if (day && plan.status === "booked" && plan.agreedWindow && !input.event) {
    // The server's plan carries the table's own time (another time than asked, or changed on another
    // phone), so it wins over the booking this phone has kept.
    startMin = minutesOf(plan.agreedWindow.start, day, tz);
    timeFrom = "booking";
  } else if (day && booking?.confirmed && input.booking) {
    startMin = input.booking.details.time;
    timeFrom = "booking";
  } else if (keepSaved && saved!.timeFrom === "booking" && saved!.planDate === day) {
    startMin = saved!.startMin;
    timeFrom = "booking";
  } else if (day && input.event) {
    startMin = minutesOf(input.event.startsAt, day, tz);
    if (input.event.endsAt) endMin = minutesOf(input.event.endsAt, day, tz);
    timeFrom = "event";
  } else if (day && window) {
    startMin = minutesOf(window.start, day, tz);
    timeFrom = "window";
  }
  if (startMin !== null && endMin === null && day && window) {
    const wEnd = minutesOf(window.end, day, tz);
    endMin = wEnd > startMin ? wEnd : null;
  }
  const planStart = day && window && timeFrom === "booking" ? minutesOf((input.event ? { start: input.event.startsAt } : window).start, day, tz) : null;
  const openMin = planStart !== null && startMin !== null && planStart < startMin ? planStart : null;
  const endKnown = startMin !== null && endMin !== null && endMin > startMin;
  if (startMin !== null && !endKnown) endMin = startMin + DEFAULT_LENGTH_MIN;

  const venue: CardVenue | null = win
    ? {
        name: win.target?.name ?? input.event?.title ?? "The place you picked",
        category: input.place?.category ?? win.target?.category ?? null,
        placeId: win.placeId ?? input.event?.placeId ?? null,
        eventId: win.eventId,
        address: input.place?.address ?? input.event?.venueText ?? null,
        lat: input.place?.lat ?? null,
        lng: input.place?.lng ?? null,
        phone: input.place?.phone ?? null,
        whatsapp: input.place?.whatsapp ?? null,
        parking: input.place?.parking ?? null,
        credits: input.place?.credits ?? [],
        takesBookings: input.place?.takesBookings,
        walkIn: input.place?.walkIn,
      }
    : null;

  // Someone still waiting for the organiser's approval is not in the Plan yet (as on the web).
  const people: CardPerson[] = plan.members.filter((m) => m.joinApproved).map((m) => ({
    id: m.userId,
    name: nameOf(m),
    state: m.state,
    organiser: m.role === "organiser",
    me: m.userId === myId,
    guest: m.kind === "guest",
  }));
  const organiser = plan.members.find((m) => m.role === "organiser");

  return {
    v: CARD_VERSION,
    planId: plan.id,
    title: plan.title?.trim() || occasionLabel(plan.occasion),
    kind: plan.kind,
    status: plan.status,
    tz,
    planDate: day,
    startMin,
    ...(openMin === null ? {} : { openMin }),
    endMin,
    endKnown,
    timeFrom,
    venue,
    booking,
    people,
    coming: comingCard(plan),
    myId,
    myState: plan.myState,
    organiserName: organiser ? nameOf(organiser) : null,
    savedAt: input.now,
    decision: result?.lockedAt ?? null,
    eventStatus: win?.eventId ? input.event?.status ?? win.target?.eventStatus ?? null : null,
    placeStatus: win?.placeId ? win.target?.placeStatus ?? null : null,
  };
}

/** Nobody should set off for it: the event is off, or the place is shut. */
export const isOff = (card: Pick<NightCard, "eventStatus" | "placeStatus">): boolean =>
  card.eventStatus === "cancelled" || card.eventStatus === "postponed" || placeShutWord(card.placeStatus) !== null;

/** The start and end as epoch milliseconds, or null without a time. */
export function cardTimes(card: Pick<NightCard, "planDate" | "startMin" | "endMin" | "tz">): { start: number; end: number } | null {
  if (!card.planDate || card.startMin === null) return null;
  const start = Date.parse(isoAt(card.planDate, card.startMin, card.tz));
  const end = Date.parse(isoAt(card.planDate, card.endMin ?? card.startMin + DEFAULT_LENGTH_MIN, card.tz));
  return { start, end: end > start ? end : start + DEFAULT_LENGTH_MIN * 60000 };
}

/**
 * Where the night is, seen from `now` (the rule is `stage.ts`):
 * - `not_decided`: still voting; `called_off`: cancelled or expired. `no_time`: no day is known.
 * - `ahead`: a day or more away; `today`: later today; `soon`: within 2 hours of the start.
 * - `on`: from the start, or the first "We're here", to the planned end; `after`: from the planned end until 6am.
 *   The night is on in both. `ended`: the same for a plan that ends in the day; its words are past, its ways home stay.
 * - `morning`: the morning after (6am to midnight), when the Take prompt and Square up lead.
 * - `past`: later than that.
 */
export type NightPhase = "not_decided" | "called_off" | "no_time" | "ahead" | "today" | "soon" | "on" | "after" | "ended" | "morning" | "past";

export function phaseOf(card: NightCard, now: number): NightPhase {
  if (card.status === "cancelled" || card.status === "expired") return "called_off";
  if (!isDecided(card.status)) return "not_decided";
  const t = cardTimes(card);
  const there = card.status === "happened";
  if (!card.planDate && !there) return "no_time";
  const from = t && { ...t, endKnown: card.endKnown, start: card.planDate && card.openMin != null ? Math.min(t.start, Date.parse(isoAt(card.planDate, card.openMin, card.tz))) : t.start };
  switch (stageOf({ there, planDate: card.planDate, times: from, tz: card.tz }, now)) {
    case "before": return "ahead";
    case "day": return from && from.start - now <= SOON_MS ? "soon" : "today";
    case "on": return "on";
    case "late": return "after";
    case "ended": return "ended";
    case "over": {
      const end = t ? morningAfter(t.end, card.tz).morningEnd : card.planDate ? Date.parse(isoAt(card.planDate, 2 * 1440, card.tz)) : 0;
      return now < end ? "morning" : "past";
    }
  }
}

/** It has started, or somebody is there, and it is not 6am yet: people may be out or on their way home, whatever the planned end. */
export const isOn = (p: NightPhase): boolean => p === "on" || p === "after" || p === "ended";
/** From 6am on. */
export const isOver = (p: NightPhase): boolean => p === "morning" || p === "past";

export function peopleCount(card: Pick<NightCard, "people">): { in: number; maybe: number; out: number; invited: number } {
  const n = { in: 0, maybe: 0, out: 0, invited: 0 };
  for (const p of card.people) n[p.state] += 1;
  return n;
}

/** "4 going, with Akinyi and Baraka · 1 maybe": never more than names the group already sees. The names are guests with no app, who are not in `people`. */
export function whoLine(card: Pick<NightCard, "people" | "coming">, past = false): string {
  const n = peopleCount(card);
  const { count, maybe, guests } = card.coming ?? { count: n.in, maybe: n.maybe, guests: [] };
  const parts = [`${count} ${past ? "in" : "going"}${withGuests(guests)}`];
  if (maybe) parts.push(`${maybe} maybe`);
  if (n.out) parts.push(`${n.out} ${past ? "couldn't" : "can't"} make it`);
  return parts.join(" · ");
}

const withGuests = (names: readonly string[]): string => (names.length ? `, with ${joinNames(names)}` : "");

function joinNames(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more guests`] : [...names];
  const last = shown.pop()!;
  return `${shown.length ? `${shown.join(", ")} and ` : ""}${last}`;
}

/**
 * Only the organiser can add guests to a split, and whoever shares a split is the one who gets paid back.
 * So a member is told to ask the organiser only when the organiser paid. Otherwise the guests' part comes off the
 * bill, and the person who paid collects it from them.
 */
export function guestsLeftOut(card: Pick<NightCard, "people" | "coming">, paidBy: string): string | null {
  const names = card.coming?.guests ?? [];
  if (names.length === 0 || card.people.some((p) => p.me && p.organiser)) return null;
  const who = names.length === 1 ? `Guest ${names[0]} isn't` : `${names.length > 3 ? "" : "Guests "}${joinNames(names)} aren't`;
  const missing = `${who} in this split.`;
  const payer = card.people.find((p) => p.id === paidBy);
  if (!payer || payer.me) return `${missing} Take their part off the bill first, or everyone else pays too much. Then ask them for it directly.`;
  if (payer.organiser) return `${missing} Only ${payer.name} can add them: ask ${payer.name} to share the split.`;
  return `${missing} Take their part off the bill to see your right share. ${payer.name} needs to do the same, and ask them for it directly.`;
}

/** Is a saved copy for an account and plan still useful? (Kept for a week after the night.) */
export const KEEP_AFTER_MS = 7 * 24 * 3600_000;

export function stillUseful(card: NightCard, now: number): boolean {
  const t = cardTimes(card);
  if (!t) return now - card.savedAt < KEEP_AFTER_MS;
  return now - t.end < KEEP_AFTER_MS;
}

/** A card read back from storage, or null if it is not one this version can show. */
export function readCard(raw: string | null): NightCard | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<NightCard>;
    if (c.v !== CARD_VERSION || typeof c.planId !== "string" || typeof c.title !== "string" || !Array.isArray(c.people)) return null;
    return c as NightCard;
  } catch {
    return null;
  }
}
