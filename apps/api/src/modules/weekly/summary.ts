/**
 * pt5a: the weekly summary of how the test groups got on. The counting rules; no database here.
 *
 * What goes in is one row per plan with no id, name, number, message or place (read.ts). What comes
 * out is counts. A count of 1 to 4 reads "fewer than 5", and whatever would let a reader work such a
 * number out reads "held back". What is held back is decided from what the reader sees anyway, so
 * that knowing these rules does not help.
 */

export const SMALL = 5;
/** Plans started (or bookings asked for) from which the two sides of a split may be shown. */
export const SPLIT_FROM = 10;
export const FEWER = "fewer than 5";
export const HELD = "held back";

/** A count as it may be shown. */
export type Figure = number | typeof FEWER | typeof HELD;

export type Way = "simply" | "full" | "idecide" | "rsvp";
export const WAYS: readonly Way[] = ["simply", "full", "idecide", "rsvp"];

export interface PlanFacts {
  mode: string;
  shape: string;
  status: string;
  /** Made by the group loop. False: the older pitch-and-vote plan. */
  loop: boolean;
  iDecide: boolean;
  createdAt: Date;
  /** The first "It's on". */
  onAt: Date | null;
  /** Everyone on the plan: the organiser, members and guests who were let in. */
  people: number;
  /** Guests who came in by the link (a typed-in name is not one). */
  guestsJoined: number;
  friendAnswered: boolean;
  friendVoted: boolean;
  hasPlace: boolean;
  bookingsAsked: number;
  bookingsConfirmed: number;
}

/** Each plan counts in one way only. */
export function wayOf(p: PlanFacts): Way {
  if (p.iDecide) return "idecide";
  if (p.shape === "rsvp") return "rsvp";
  // The older plan is pitch and vote, whatever its mode column says.
  return p.mode === "open" || !p.loop ? "full" : "simply";
}

export const fold = (n: number): Figure => (n > 0 && n < SMALL ? FEWER : n);

/**
 * Could a reader work out a "fewer than 5" number in this list from its total? The small rows together
 * make up what the numbers leave of the total. Below 5 that is a small total of its own; and if every
 * small row must be 1, or every one 4, there is nothing left to guess. Rows are numbers or "fewer than
 * 5" here: a list with a row to hold back is held back whole.
 */
export function canBeWorkedOut(shown: readonly Figure[], total: number): boolean {
  const small = shown.filter((f) => f === FEWER).length;
  if (small === 0) return false;
  const together = total - shown.reduce<number>((sum, f) => (typeof f === "number" ? sum + f : sum), 0);
  return together < SMALL || together === small || together === (SMALL - 1) * small;
}

/**
 * The parts of one total (up to four), safe to show: all of them, or none. Nothing is shown under a
 * total below 5 or one that is not shown itself, zeros included. "held back" can be any number.
 */
export function foldParts(parts: readonly number[], totalShown: Figure): Figure[] {
  const out = parts.map(fold);
  if (typeof totalShown !== "number" || totalShown < SMALL || canBeWorkedOut(out, totalShown)) return parts.map(() => HELD);
  return out;
}

/** One side of a total split in two. The other side is as plain as this one, so both must be safe. */
export function split(part: number, total: number): Figure {
  return total < SPLIT_FROM || fold(part) === FEWER || fold(total - part) === FEWER ? HELD : part;
}

function named<K extends string>(keys: readonly K[], counts: Record<K, number>, total: Figure): Record<K, Figure> {
  const folded = foldParts(keys.map((k) => counts[k]), total);
  return Object.fromEntries(keys.map((k, i) => [k, folded[i]!])) as Record<K, Figure>;
}

function tally<K extends string>(keys: readonly K[], values: readonly K[]): Record<K, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const v of values) out[v] += 1;
  return out;
}

const TIME = ["under1h", "h1to6", "h6to24", "d1to3", "over3d"] as const;
const STOPPED_AT = ["noFriend", "noPlace", "noVote", "notDecided"] as const;
const STOPPED_HOW = ["open", "calledOff", "expired"] as const;
const SIZES = ["under5", "from5to8", "from9to12", "from13"] as const;

const timeBucket = (min: number): (typeof TIME)[number] =>
  min < 60 ? "under1h" : min < 360 ? "h1to6" : min < 1440 ? "h6to24" : min < 4320 ? "d1to3" : "over3d";

/** How far a plan that never got to "It's on" had come. */
function stoppedAt(p: PlanFacts): (typeof STOPPED_AT)[number] {
  if (!p.friendAnswered) return "noFriend";
  if (p.friendVoted) return "notDecided";
  return p.hasPlace ? "noVote" : "noPlace";
}

const stoppedHow = (status: string): (typeof STOPPED_HOW)[number] =>
  status === "cancelled" ? "calledOff" : status === "expired" ? "expired" : "open";

const sizeBucket = (people: number): (typeof SIZES)[number] =>
  people < 5 ? "under5" : people <= 8 ? "from5to8" : people <= 12 ? "from9to12" : "from13";

/** The most guests a plan of each size has room for, beside its organiser. */
const ROOM: Record<(typeof SIZES)[number], number> = { under5: 3, from5to8: 7, from9to12: 11, from13: Infinity };

/**
 * How many guests this many plans have room for at the least, going by the group sizes as shown. More
 * guests than that would tell a reader something about how many plans they are on, or about the sizes.
 */
function roomIn(plans: number, started: number, sizes: Record<(typeof SIZES)[number], Figure>): number {
  if (sizes.under5 === HELD) return Infinity;
  const rooms: number[] = [];
  for (const k of SIZES) for (let i = sizes[k] === FEWER ? 1 : (sizes[k] as number); i > 0; i--) rooms.push(ROOM[k]);
  // The rest are somewhere in the small rows: at the least, all in the first of them.
  const first = SIZES.find((k) => sizes[k] === FEWER);
  while (first && rooms.length < started) rooms.push(ROOM[first]);
  return rooms.sort((a, b) => b - a).slice(0, Math.max(plans, 0)).reduce((sum, room) => sum + room, 0);
}

/**
 * Guests, and the plans they are on. A plan no friend answered has no guest, so that row and the group
 * sizes both say something about these two; they are shown only where that is not enough to go by.
 */
function guestFigures(plans: readonly PlanFacts[], sizes: Counts["groupSizes"], noFriend: Figure): Counts["guests"] {
  const people = plans.reduce((n, p) => n + p.guestsJoined, 0);
  const withGuest = plans.filter((p) => p.guestsJoined > 0).length;
  if (people < SMALL) return { people: fold(people), plans: people === 0 ? 0 : HELD };
  // One plan to spare under 10, where the page says nothing else about them; from there, five or more.
  const spare = plans.length < SPLIT_FROM ? 1 : Math.max(SMALL, typeof noFriend === "number" ? noFriend + 1 : 0);
  if (people > roomIn(plans.length - spare, plans.length, sizes)) return { people: HELD, plans: HELD };
  // Exactly 5 is held back too: where "no friend answered" leaves five plans, "held back" must not mean 4.
  if (withGuest <= SMALL || people > roomIn(withGuest, plans.length, sizes)) return { people, plans: HELD };
  return { people, plans: split(withGuest, plans.length) };
}

/** The middle value in whole minutes. Under five plans it is one organiser's own time, so it is not shown. */
export function median(values: readonly number[]): number | typeof FEWER {
  if (values.length < SMALL) return FEWER;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
}

/** A typical time as it may be shown: only next to a count that is shown as a number. */
export type Typical = number | typeof FEWER | typeof HELD;
const typical = (countShown: Figure, values: readonly number[]): Typical => (countShown === HELD ? HELD : median(values));

export interface Counts {
  started: Figure;
  reached: Figure;
  stopped: Figure;
  reachedByWay: Record<Way, Figure>;
  medianMinutes: Record<"all" | Way, Typical>;
  timeToOn: Record<(typeof TIME)[number], Figure>;
  stoppedAt: Record<(typeof STOPPED_AT)[number], Figure>;
  stoppedHow: Record<(typeof STOPPED_HOW)[number], Figure>;
  groupSizes: Record<(typeof SIZES)[number], Figure>;
  guests: { people: Figure; plans: Figure };
  bookings: { asked: Figure; confirmed: Figure };
}

export function count(plans: readonly PlanFacts[]): Counts {
  const on = plans.filter((p) => p.onAt !== null);
  const off = plans.filter((p) => p.onAt === null);
  const minutes = (p: PlanFacts) => (p.onAt!.getTime() - p.createdAt.getTime()) / 60_000;
  const sum = (pick: (p: PlanFacts) => number) => plans.reduce((n, p) => n + pick(p), 0);

  const started = fold(plans.length);
  const reached = split(on.length, plans.length);
  const stopped = split(off.length, plans.length);
  const reachedByWay = named(WAYS, tally(WAYS, on.map(wayOf)), reached);
  // The typical times are exact, and the middle plan's row is then known: next to them a small row of
  // this list could be worked out. So it is shown only when no row is small.
  const inTime = tally(TIME, on.map((p) => timeBucket(minutes(p))));
  const timesShown = TIME.some((k) => fold(inTime[k]) === FEWER) ? HELD : reached;
  const stoppedAtShown = named(STOPPED_AT, tally(STOPPED_AT, off.map(stoppedAt)), stopped);
  const groupSizes = named(SIZES, tally(SIZES, plans.map((p) => sizeBucket(p.people))), started);
  const asked = sum((p) => p.bookingsAsked);
  const confirmed = sum((p) => p.bookingsConfirmed);

  return {
    started,
    reached,
    stopped,
    reachedByWay,
    medianMinutes: {
      all: typical(reached, on.map(minutes)),
      ...(Object.fromEntries(
        WAYS.map((w) => [w, typical(reachedByWay[w], on.filter((p) => wayOf(p) === w).map(minutes))]),
      ) as Record<Way, Typical>),
    },
    timeToOn: named(TIME, inTime, timesShown),
    stoppedAt: stoppedAtShown,
    stoppedHow: named(STOPPED_HOW, tally(STOPPED_HOW, off.map((p) => stoppedHow(p.status))), stopped),
    groupSizes,
    guests: guestFigures(plans, groupSizes, stoppedAtShown.noFriend),
    bookings: { asked: fold(asked), confirmed: asked === 0 ? 0 : split(confirmed, asked) },
  };
}

/** What the order asks about that nothing writes down today, and the event each would need. */
export const NOT_RECORDED: readonly { what: string; needs: string }[] = [
  { what: "The screen a group was on when it stopped", needs: "a screen view event from the app and the web pages" },
  { what: "Invite links opened, by people who did not join too", needs: "link_opened" },
  { what: "Plans sent to friends, and the time from starting to sending", needs: "plan_shared" },
  { what: "Taps a friend made before answering", needs: "taps_to_in" },
  { what: "Taps the organiser made in all", needs: "organiser_taps_total" },
  { what: "Plans started without an account and never signed in (they stay on the phone)", needs: "an event when a plan is first kept on a phone" },
];

// The week ----------------------------------------------------------------------------------------

/** Nairobi is three hours ahead of UTC all year. */
const NAIROBI_MS = 3 * 3600_000;
const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export interface Week {
  monday: string;
  sunday: string;
  /** The first instant in the week, and the first after it. */
  from: Date;
  to: Date;
}

/** The week holding this day. With no day, the last week that has ended. Null: not a real day. */
export function weekOf(day: string | undefined, now: Date): Week | null {
  let at: number;
  if (day === undefined || day === "") {
    at = Date.parse(`${isoDay(now.getTime() + NAIROBI_MS)}T00:00:00Z`) - 7 * DAY_MS;
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    at = Date.parse(`${day}T00:00:00Z`);
    if (Number.isNaN(at) || isoDay(at) !== day) return null;
  }
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY_MS;
  return { monday: isoDay(monday), sunday: isoDay(monday + 6 * DAY_MS), from: new Date(monday - NAIROBI_MS), to: new Date(monday - NAIROBI_MS + 7 * DAY_MS) };
}

export interface WeeklySummary extends Counts {
  week: { monday: string; sunday: string; ended: boolean };
  madeAt: string;
  notRecorded: readonly { what: string; needs: string }[];
}

export function summarise(plans: readonly PlanFacts[], week: Week, now: Date): WeeklySummary {
  return {
    week: { monday: week.monday, sunday: week.sunday, ended: now.getTime() >= week.to.getTime() },
    madeAt: now.toISOString(),
    ...count(plans),
    notRecorded: NOT_RECORDED,
  };
}
