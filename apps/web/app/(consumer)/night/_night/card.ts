// The night's plan card for the web (docs/product/11 screen 33). Same rules as the phone's card
// (apps/mobile/src/features/night/logic/card.ts), built from what the web already reads: the Plan,
// the winning Pitch and the place. Plain data and plain functions: no clock of its own, `now` is
// always passed in, so every phase can be tested at a set time.
//
// The card holds only what the person already sees on the Plan page: no member phone numbers, no
// private needs, no location.
import { comingGuests, comingOf, placeShutWord, type ResponseOf } from "@tonightly/contracts";
import { CITY_TZ, clock, dayLabel } from "@/src/consumer/lib/format";
import { cityDate, wallToIso } from "@/src/consumer/lib/time";

export type Plan = ResponseOf<"getPlan">["plan"];
export type Pitch = ResponseOf<"listPitches">["pitches"][number];
export type Result = ResponseOf<"getResult">["result"];
export type Place = ResponseOf<"getPlace">["place"];
export type PersonState = "in" | "maybe" | "out" | "invited";

/** How long the night lasts when nothing says otherwise. */
export const DEFAULT_LENGTH_MIN = 180;
/** From this long before the start the card says when to leave. */
export const SOON_MS = 2 * 3600_000;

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
  placeId: string | null;
  eventId: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** The venue's own public numbers (from its place page). */
  phone: string | null;
  whatsapp: string | null;
  /** pt4: why it cannot be booked in the friends' test; null or missing when it can. */
  bookingNote?: string | null;
  /** Source credits we must show with place facts. */
  credits: string[];
}

export interface NightCard {
  planId: string;
  title: string;
  kind: "plan" | "party";
  status: Plan["status"];
  tz: string;
  /** Epoch ms; null until the plan has a time. */
  startMs: number | null;
  endMs: number | null;
  /** True when the plan's window says when it ends. Otherwise `endMs` is a stand-in, never printed. */
  endKnown?: boolean;
  /** "booking" once a table is confirmed: the plan's time is then the table's. */
  timeFrom: "booking" | "event" | "window" | null;
  venue: CardVenue | null;
  people: CardPerson[];
  /** The winning event's status, when the winner is an event. */
  eventStatus?: string | null;
  /** The place's own status, when the winner is a place. Missing on a copy saved before this was kept. */
  placeStatus?: string | null;
  /**
   * The server's count of who is coming, and the first names of guests who joined from the link. They
   * are kept out of `people`: they have no account, so no home-safe ask, and Square up adds them itself.
   */
  coming?: { count: number; maybe: number; guests: string[] };
  myId: string;
  myState: PersonState;
  myRole: Plan["myRole"];
  organiserName: string | null;
  organiserId: string | null;
}

export const isDecidedStatus = (s: Plan["status"]) => s === "locked" || s === "booking" || s === "booked" || s === "happened";

const nameOf = (m: { firstName: string | null; kind: string }) => m.firstName?.trim() || (m.kind === "guest" ? "Guest" : "Friend");

/** The pitch that won, when the Plan is decided. */
export function winningPitch(result: Result | null, pitches: readonly Pitch[]): Pitch | null {
  if (!result || result.status !== "decided" || !result.winningPitchId) return null;
  return pitches.find((p) => p.id === result.winningPitchId) ?? null;
}

const OCCASION_TITLE: Record<string, string> = {
  dinner: "Dinner", drinks: "Drinks", lunch: "Lunch", brunch: "Brunch", night_out: "Night out", event: "An event", coffee: "Coffee",
  date: "Date night", birthday: "Birthday", team_outing: "Team outing", breakfast: "Breakfast", munchies: "Late-night munchies",
};

/** The plan's one count, and its guests by first name. */
function comingCard(plan: Plan): NonNullable<NightCard["coming"]> {
  const c = comingOf(plan);
  return { count: c.count, maybe: c.maybe, guests: comingGuests(c) };
}

export function buildCard(input: { plan: Plan; winner: Pitch | null; place: Place | null; bookingNote?: string | null; myId: string }): NightCard {
  const { plan, winner, place, bookingNote, myId } = input;
  const window = plan.agreedWindow ?? plan.proposedWindow;
  const eventStart = winner?.target?.startsAt ? Date.parse(winner.target.startsAt) : NaN;
  let startMs: number | null = null;
  let endMs: number | null = null;
  let timeFrom: NightCard["timeFrom"] = null;
  if (Number.isFinite(eventStart)) {
    startMs = eventStart;
    timeFrom = "event";
  } else if (window) {
    startMs = Date.parse(window.start);
    timeFrom = plan.status === "booked" ? "booking" : "window";
  }
  if (startMs !== null && Number.isNaN(startMs)) startMs = null;
  let endKnown = false;
  if (startMs !== null) {
    const wEnd = window ? Date.parse(window.end) : NaN;
    endKnown = Number.isFinite(wEnd) && wEnd > startMs;
    endMs = endKnown ? wEnd : startMs + DEFAULT_LENGTH_MIN * 60_000;
  }
  const venue: CardVenue | null = winner
    ? {
        name: winner.target?.name ?? "The place you picked",
        placeId: winner.placeId,
        eventId: winner.eventId,
        address: place?.address ?? null,
        lat: place?.location.lat ?? null,
        lng: place?.location.lng ?? null,
        phone: place?.phone ?? null,
        whatsapp: place?.whatsapp ?? null,
        ...(bookingNote ? { bookingNote } : {}),
        credits: (place?.credits ?? []).map((c) => c.attribution ?? c.source).filter((c, i, a) => !!c && a.indexOf(c) === i),
      }
    : null;
  const organiser = plan.members.find((m) => m.role === "organiser");
  return {
    planId: plan.id,
    title: plan.title?.trim() || OCCASION_TITLE[plan.occasion] || "Plan",
    kind: plan.kind,
    status: plan.status,
    tz: CITY_TZ,
    startMs,
    endMs,
    endKnown,
    timeFrom,
    venue,
    people: plan.members.filter((m) => m.joinApproved).map((m) => ({ id: m.userId, name: nameOf(m), state: m.state, organiser: m.role === "organiser", me: m.userId === myId, guest: m.kind === "guest" })),
    coming: comingCard(plan),
    myId,
    myState: plan.myState,
    myRole: plan.myRole,
    organiserName: organiser ? nameOf(organiser) : null,
    organiserId: plan.organiserId ?? organiser?.userId ?? null,
    eventStatus: winner?.eventId ? winner.target?.eventStatus ?? null : null,
    placeStatus: winner?.placeId ? winner.target?.placeStatus ?? place?.status ?? null : null,
  };
}

/**
 * Where the night is, seen from `now`:
 * `not_decided` still voting; `called_off` cancelled or expired; `no_time` decided with no time yet;
 * `ahead` a day or more away; `today` later today; `soon` within 2 hours of the start; `on` between
 * start and end; `after` from the end until 6am; `morning` the morning after (6am to midnight);
 * `past` later than that.
 */
export type NightPhase = "not_decided" | "called_off" | "no_time" | "ahead" | "today" | "soon" | "on" | "after" | "morning" | "past";

/** 6am after the night ends, and midnight after that (both in the city's time). */
export function morningAfter(endMs: number, tz = CITY_TZ): { morning: number; morningEnd: number } {
  const endDay = cityDate(new Date(endMs));
  const endIso = wallToIso(endDay, 6 * 60, tz);
  // A night that ends before 6am has its morning after the same day; otherwise the next one.
  const day = endMs < Date.parse(endIso) ? endDay : cityDate(new Date(endMs), 1);
  return { morning: Date.parse(wallToIso(day, 6 * 60, tz)), morningEnd: Date.parse(wallToIso(day, 24 * 60, tz)) };
}

export function phaseOf(card: Pick<NightCard, "status" | "startMs" | "endMs" | "tz">, now: number): NightPhase {
  if (card.status === "cancelled" || card.status === "expired") return "called_off";
  if (!isDecidedStatus(card.status)) return "not_decided";
  if (card.startMs === null || card.endMs === null) return "no_time";
  const { morning, morningEnd } = morningAfter(card.endMs, card.tz);
  if (now >= card.startMs && now < card.endMs) return "on";
  if (now >= card.endMs) return now < morning ? "after" : now < morningEnd ? "morning" : "past";
  if (card.startMs - now <= SOON_MS) return "soon";
  return cityDate(new Date(now)) === cityDate(new Date(card.startMs)) ? "today" : "ahead";
}

// Leave now ------------------------------------------------------------------------------------------

export const TRAVEL_CHOICES = [10, 20, 30, 45, 60, 90] as const;
export const DEFAULT_TRAVEL_MIN = 45;

/** A saved or typed trip time, kept to something sensible. */
export function cleanTravelMin(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 120 ? Math.round(v) : null;
}

export type LeaveState =
  | { kind: "later"; at: number; inMs: number }
  | { kind: "now"; at: number; lateMs: number; startsInMs: number }
  | { kind: "started" };

/** When to set off to be there at the start, from the trip time the person gave (45 minutes until they do). */
export function leaveState(card: Pick<NightCard, "startMs">, travelMin: number | null, now: number): LeaveState | null {
  if (card.startMs === null) return null;
  const at = card.startMs - (travelMin ?? DEFAULT_TRAVEL_MIN) * 60_000;
  if (now >= card.startMs) return { kind: "started" };
  if (now < at) return { kind: "later", at, inMs: at - now };
  return { kind: "now", at, lateMs: now - at, startsInMs: card.startMs - now };
}

// Words ----------------------------------------------------------------------------------------------

export function minutesText(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h >= 24) {
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function peopleCount(card: Pick<NightCard, "people">): { in: number; maybe: number; out: number; invited: number } {
  const n = { in: 0, maybe: 0, out: 0, invited: 0 };
  for (const p of card.people) n[p.state] += 1;
  return n;
}

/** "4 going, with Akinyi and Baraka · 1 maybe": never more than names the group already sees. The names are guests with no app, who are not in `people`. */
export function whoLine(card: Pick<NightCard, "people" | "coming">): string {
  const n = peopleCount(card);
  const { count, maybe, guests } = card.coming ?? { count: n.in, maybe: n.maybe, guests: [] };
  const parts = [`${count} going${withGuests(guests)}`];
  if (maybe) parts.push(`${maybe} maybe`);
  if (n.out) parts.push(`${n.out} can't make it`);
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

/** "Fri 5 Dec · 7:30pm". */
export function whenText(ms: number, tz = CITY_TZ): string {
  return `${dayLabel(ms, tz)} · ${clock(ms, tz)}`;
}

/** The night has been: whether the place is open now no longer matters. */
export const isOver = (phase: NightPhase) => phase === "after" || phase === "morning" || phase === "past";

/** An event that is off: telling someone to leave for it would send them out for nothing. */
export const eventIsOff = (status: string | null | undefined) => status === "cancelled" || status === "postponed";

/** Nobody should set off for it: the event is off, or the place is shut. */
export const isOff = (card: Pick<NightCard, "eventStatus" | "placeStatus">) => eventIsOff(card.eventStatus) || placeShutWord(card.placeStatus) !== null;

/** The one line that changes with the clock. */
export function phaseLine(card: NightCard, phase: NightPhase, now: number, travelMin: number | null): { text: string; leaveNow?: boolean } | null {
  if (phase !== "called_off" && isOff(card) && !(placeShutWord(card.placeStatus) && isOver(phase))) return null;
  switch (phase) {
    case "called_off":
      return { text: "This plan was called off." };
    case "ahead":
    case "today":
      return card.startMs !== null ? { text: `Starts in ${minutesText(card.startMs - now)}` } : null;
    case "soon": {
      const l = leaveState(card, travelMin, now);
      if (!l || l.kind === "started") return null;
      if (l.kind === "later") return { text: `Leave in about ${minutesText(l.inMs)}, at ${clock(l.at, card.tz)}, to be there on time` };
      return { text: `Leave now. Starts in ${minutesText(l.startsInMs)}.`, leaveNow: true };
    }
    case "on":
      return { text: "It's on now. Have a good one." };
    case "after":
    case "morning":
    case "past":
      return { text: "That's a wrap." };
    default:
      return null;
  }
}
