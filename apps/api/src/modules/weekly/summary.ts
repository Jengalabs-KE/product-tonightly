/**
 * pt5a: the weekly summary of how the test groups got on. The counting rules; no database here.
 *
 * What goes in is one row per plan with no id, name, number, message or place (read.ts). What comes
 * out is counts. A count of 1 to 4 reads "fewer than 5", and where such a number could be worked out
 * from a total, another number is held back too.
 */

export const SMALL = 5;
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
 * Could a reader work out a "fewer than 5" number in this list from its total? The reader knows the
 * rules: a "fewer than 5" is 1 to 4, a "held back" is 5 or more.
 */
export function canBeWorkedOut(shown: readonly Figure[], total: number): boolean {
  const small = shown.filter((f) => f === FEWER).length;
  if (small === 0) return false;
  const held = shown.filter((f) => f === HELD).length;
  const rest = total - shown.reduce<number>((sum, f) => (typeof f === "number" ? sum + f : sum), 0);
  const possible = [1, 2, 3, 4].filter((value) => {
    const others = rest - value;
    if (held > 0) return others >= small - 1 + SMALL * held;
    return others >= small - 1 && others <= (SMALL - 1) * (small - 1);
  });
  return possible.length < 2;
}

/**
 * The parts of one total, safe to show. `totalShown` is how the total itself reads: parts of a total
 * that is held back are all held back, or adding them up would give it away.
 */
export function foldParts(parts: readonly number[], totalShown: Figure): Figure[] {
  if (totalShown === HELD) return parts.map(() => HELD);
  const out = parts.map(fold);
  if (totalShown === FEWER) return out;
  while (canBeWorkedOut(out, totalShown)) {
    let smallest = -1;
    out.forEach((f, i) => {
      if (typeof f === "number" && f > 0 && (smallest < 0 || f < (out[smallest] as number))) smallest = i;
    });
    if (smallest < 0) return parts.map(() => HELD);
    out[smallest] = HELD;
  }
  return out;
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

/** The middle value in whole minutes. Under five plans it is one organiser's own time, so it is not shown. */
export function median(values: readonly number[]): number | typeof FEWER {
  if (values.length < SMALL) return FEWER;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
}

export interface Counts {
  started: Figure;
  reached: Figure;
  stopped: Figure;
  reachedByWay: Record<Way, Figure>;
  medianMinutes: Record<"all" | Way, number | typeof FEWER>;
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
  const [reached, stopped] = foldParts([on.length, off.length], started) as [Figure, Figure];
  const withGuest = plans.filter((p) => p.guestsJoined > 0).length;
  const asked = sum((p) => p.bookingsAsked);
  const confirmed = sum((p) => p.bookingsConfirmed);

  return {
    started,
    reached,
    stopped,
    reachedByWay: named(WAYS, tally(WAYS, on.map(wayOf)), reached),
    medianMinutes: {
      all: median(on.map(minutes)),
      ...(Object.fromEntries(WAYS.map((w) => [w, median(on.filter((p) => wayOf(p) === w).map(minutes))])) as Record<Way, number | typeof FEWER>),
    },
    timeToOn: named(TIME, tally(TIME, on.map((p) => timeBucket(minutes(p)))), reached),
    stoppedAt: named(STOPPED_AT, tally(STOPPED_AT, off.map(stoppedAt)), stopped),
    stoppedHow: named(STOPPED_HOW, tally(STOPPED_HOW, off.map((p) => stoppedHow(p.status))), stopped),
    groupSizes: named(SIZES, tally(SIZES, plans.map((p) => sizeBucket(p.people))), started),
    guests: { people: fold(sum((p) => p.guestsJoined)), plans: foldParts([withGuest, plans.length - withGuest], started)[0]! },
    bookings: { asked: fold(asked), confirmed: foldParts([confirmed, asked - confirmed], fold(asked))[0]! },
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
