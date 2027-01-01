// The night's plan card for the web (docs/product/11 screen 33). Same rules as the phone's card
// (apps/mobile/src/features/night/logic/card.ts), built from what the web already reads: the Plan,
// the winning Pitch and the place. Plain data and plain functions: no clock of its own, `now` is
// always passed in, so every phase can be tested at a set time.
//
// The card holds only what the person already sees on the Plan page: no member phone numbers, no
// private needs, no location.
import { comingGuests, comingOf, placeShutWord, type ResponseOf } from "@tonightly/contracts";
import { CITY_TZ, clock, dayLabel } from "@/src/consumer/lib/format";
import { DEFAULT_LENGTH_MIN, endsInTheDay, morningAfter, nightStage, nightTimes, SOON_MS, type NightOf } from "@/src/consumer/lib/night";

export type Plan = ResponseOf<"getPlan">["plan"];
export type Pitch = ResponseOf<"listPitches">["pitches"][number];
export type Result = ResponseOf<"getResult">["result"];
export type Place = ResponseOf<"getPlace">["place"];
export type PersonState = "in" | "maybe" | "out" | "invited";

export { DEFAULT_LENGTH_MIN };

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
  /** The place was not read this time: its address and numbers are those of an earlier look, or missing. It is asked for again. */
  placeLate?: true;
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

/** What the place's own page adds to the card. */
const placeFacts = (place: Place | null) => ({
  address: place?.address ?? null,
  lat: place?.location.lat ?? null,
  lng: place?.location.lng ?? null,
  phone: place?.phone ?? null,
  whatsapp: place?.whatsapp ?? null,
  credits: (place?.credits ?? []).map((c) => c.attribution ?? c.source).filter((c, i, a) => !!c && a.indexOf(c) === i),
});

/** The place could not be read: what an earlier look at the same place said stays. Never another place's numbers. */
export function keepVenue(card: NightCard, was: NightCard | null): NightCard {
  const [v, old] = [card.venue, was?.venue];
  if (!card.placeLate || !v?.placeId || old?.placeId !== v.placeId) return card;
  return { ...card, placeStatus: card.placeStatus ?? was?.placeStatus ?? null, venue: { ...old, name: v.name, eventId: v.eventId } };
}

/** The place has come after all. */
export function withPlace(card: NightCard, place: Place): NightCard {
  if (!card.venue || card.venue.placeId !== place.id) return card;
  const { placeId, eventId, name } = card.venue;
  return {
    ...card, placeLate: undefined, placeStatus: card.placeStatus ?? place.status ?? null,
    venue: { name, placeId, eventId, ...placeFacts(place), ...(place.bookingNote ? { bookingNote: place.bookingNote } : {}) },
  };
}

export function buildCard(input: { plan: Plan; winner: Pitch | null; place: Place | null; placeLate?: boolean; bookingNote?: string | null; myId: string }): NightCard {
  const { plan, winner, place, bookingNote, myId } = input;
  const window = plan.agreedWindow ?? plan.proposedWindow;
  const startsAt = winner?.target?.startsAt ?? null;
  const times = nightTimes({ agreedWindow: window, startsAt });
  const timeFrom: NightCard["timeFrom"] = Number.isFinite(Date.parse(startsAt ?? "")) ? "event" : window ? (plan.status === "booked" ? "booking" : "window") : null;
  const venue: CardVenue | null = winner
    ? {
        name: winner.target?.name ?? "The place you picked",
        placeId: winner.placeId,
        eventId: winner.eventId,
        ...placeFacts(place),
        ...(bookingNote ? { bookingNote } : {}),
      }
    : null;
  const organiser = plan.members.find((m) => m.role === "organiser");
  return {
    planId: plan.id,
    title: plan.title?.trim() || OCCASION_TITLE[plan.occasion] || "Plan",
    kind: plan.kind,
    status: plan.status,
    tz: CITY_TZ,
    startMs: times?.startMs ?? null,
    endMs: times?.endMs ?? null,
    endKnown: times?.endKnown ?? false,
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
    ...(input.placeLate ? { placeLate: true as const } : {}),
  };
}

/**
 * Where the night is, seen from `now`:
 * `not_decided` still voting; `called_off` cancelled or expired; `no_time` decided with no time yet;
 * `ahead` a day or more away; `today` later today; `soon` within 2 hours of the start; `on` from the
 * start, or the first "We're here", to the planned end; `after` from there until 6am: the night is still on;
 * `ended` the same for a plan that ends in the day: words speak of the past, and the ways home stay;
 * `morning` the morning after (6am to midnight);
 * `past` later than that.
 */
export type NightPhase = "not_decided" | "called_off" | "no_time" | "ahead" | "today" | "soon" | "on" | "after" | "ended" | "morning" | "past";

export { morningAfter };

type Times = Pick<NightCard, "startMs" | "endMs" | "endKnown">;
/** The card's hours as the one rule reads them. An end that is a guess is left out, so the rule makes the same guess. */
const windowOf = (c: Times): NightOf["agreedWindow"] =>
  c.startMs === null || c.endMs === null ? null : { start: new Date(c.startMs).toISOString(), end: c.endKnown === false ? "" : new Date(c.endMs).toISOString() };

/** A lunch, or a night that ran until the morning: never "tonight". */
export const isDayPlan = (c: Times): boolean => endsInTheDay({ agreedWindow: windowOf(c) });

export function phaseOf(card: Pick<NightCard, "status" | "tz"> & Times, now: number): NightPhase {
  if (card.status === "cancelled" || card.status === "expired") return "called_off";
  if (!isDecidedStatus(card.status)) return "not_decided";
  if (card.startMs === null || card.endMs === null) return "no_time";
  // The one rule for every page (lib/night.ts); this page only cuts it finer.
  const stage = nightStage({ status: card.status, agreedWindow: windowOf(card) }, now);
  if (stage === "on") return "on";
  if (stage === "late") return "after";
  if (stage === "ended") return "ended";
  if (stage === "over") return now < morningAfter(card.endMs, card.tz).morningEnd ? "morning" : "past";
  if (stage === "before") return "ahead";
  return card.startMs - now <= SOON_MS ? "soon" : "today";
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

/** The night is over: from 6am the next morning. */
export const isOver = (phase: NightPhase) => phase === "morning" || phase === "past";
/** In words it is past. */
export const isPastPhase = (phase: NightPhase) => phase === "ended" || isOver(phase);
/** Its planned end has passed: whether the place is open now no longer matters. */
export const hasEnded = (phase: NightPhase) => phase === "after" || isPastPhase(phase);
/** People may still be out or on their way home: from the start until 6am, for every plan. */
export const isOut = (phase: NightPhase) => phase === "on" || phase === "after" || phase === "ended";

/**
 * A copy kept before the crew chose, while the night is on: it knows no place, and what it says ("still deciding") is
 * most likely not so any more.
 */
export const copyTooOld = (card: NightCard, now: number): boolean => phaseOf(card, now) === "not_decided" && isOut(phaseOf({ ...card, status: "locked" }, now));

/** An event that is off: telling someone to leave for it would send them out for nothing. */
export const eventIsOff = (status: string | null | undefined) => status === "cancelled" || status === "postponed";

/** Nobody should set off for it: the event is off, or the place is shut. */
export const isOff = (card: Pick<NightCard, "eventStatus" | "placeStatus">) => eventIsOff(card.eventStatus) || placeShutWord(card.placeStatus) !== null;

/** The one line that changes with the clock. */
export function phaseLine(card: NightCard, phase: NightPhase, now: number, travelMin: number | null): { text: string; leaveNow?: boolean } | null {
  if (phase !== "called_off" && isOff(card) && !(placeShutWord(card.placeStatus) && hasEnded(phase))) return null;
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
      // A friend is there already and this person may still be on the way.
      return (card.startMs !== null && now < card.startMs && phaseLine(card, "soon", now, travelMin)) || { text: "It's on now. Have a good one." };
    case "after":
      return { text: card.endKnown ? "The planned end has passed. Get home safe." : "It's on now. Have a good one." };
    case "ended":
      return { text: "The planned end has passed. Get home safe." };
    case "morning":
    case "past":
      return { text: "That's a wrap." };
    default:
      return null;
  }
}
