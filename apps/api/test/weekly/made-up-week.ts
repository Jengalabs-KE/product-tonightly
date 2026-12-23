/**
 * pt5a: made-up weeks, and their right answers, written before the counting code.
 *
 * Every answer here was counted by hand from the list above it. The comments show the count. No real
 * people: a plan is a row in a list, and the people on it are numbers.
 *
 * The rules being checked:
 *   - A week is Monday 00:00 to the next Monday 00:00 in Nairobi. A plan belongs to the week it was
 *     started in, whatever happens to it later. Parties are not counted.
 *   - Ways of deciding, each counted once: "I decide"; a one-place RSVP; the full vote (also a Simply
 *     decide plan opened to a vote, and the older pitch-and-vote plan); Simply decide.
 *   - A count of 1 to 4 reads "fewer than 5". 0 reads 0.
 *   - A list is shown only under a total of 5 or more. If its small rows add up to less than 5, or can
 *     only be one set of numbers, every row reads "held back", zeros too.
 *   - Reached and stopped are shown from 10 plans started, and confirmed from 10 bookings asked for,
 *     and then only if neither side is 1 to 4.
 *   - The list of times is shown only if none of its rows is 1 to 4: the typical time is exact, and
 *     would say too much about a small row. A typical time is shown only for a shown count of 5 or more.
 *   - "Plans with a guest" is shown only next to a shown number of guests, from 10 plans started.
 *   - A booking is "asked for" once it has gone to the venue. A walk-in and a draft are not asked for.
 */

export type State = "invited" | "in" | "maybe" | "out";
/** light: joined by the link. chip: a named guest who claimed their name. named: typed by the organiser, never joined. waiting: not let in yet. */
export type Guest = "light" | "chip" | "named" | "waiting";

export interface MadeBooking {
  route: "whatsapp" | "self_whatsapp" | "call_self" | "walk_in";
  /** Every state the booking went through, in order. The last is its state now. */
  history: string[];
}

export interface MadePlan {
  key: string;
  way: "simply" | "full" | "idecide" | "rsvp";
  /** Nairobi time. */
  created: string;
  /** Minutes from start to "It's on". Left out: it never got there. */
  onAfter?: number;
  status: "gathering" | "voting" | "locked" | "booked" | "happened" | "cancelled" | "expired";
  /** Everyone on the plan besides the organiser. */
  members?: State[];
  guests?: Guest[];
  votes?: ("organiser" | "member" | "guest")[];
  /** False: no place was ever added. */
  place?: boolean;
  /** The older pitch-and-vote plan, made before the group loop. */
  older?: boolean;
  /** Opened to a vote again after "It's on" (a second lock is recorded this many minutes after the first). */
  relockAfter?: number;
  party?: boolean;
  bookings?: MadeBooking[];
}

const who = (inN: number, invited = 0): State[] => [...Array<State>(inN).fill("in"), ...Array<State>(invited).fill("invited")];

const day = (d: number, time: string) => `2025-03-${String(d).padStart(2, "0")}T${time}+03:00`;

export const WEEK = "2025-03-03";

export const PLANS: MadePlan[] = [
  // Reached "It's on": Simply decide, 6. Minutes: 20, 30, 44, 120, 180, 480.
  { key: "S1", way: "simply", created: day(3, "00:00:00"), onAfter: 20, status: "happened", members: who(2, 1), bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed"] }] },
  { key: "S2", way: "simply", created: day(9, "23:50:00"), onAfter: 30, status: "booked", members: who(2, 1), guests: ["light", "light"], bookings: [{ route: "self_whatsapp", history: ["handed_off", "confirmed"] }] },
  { key: "S3", way: "simply", created: day(4, "10:00:00"), onAfter: 44, status: "cancelled", members: who(7), bookings: [{ route: "call_self", history: ["handed_off", "confirmed", "cancelled_by_user"] }] },
  { key: "S4", way: "simply", created: day(4, "11:00:00"), onAfter: 120, status: "locked", members: who(4), bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed", "completed"] }] },
  { key: "S5", way: "simply", created: day(5, "09:00:00"), onAfter: 180, status: "locked", members: who(2), guests: ["waiting"], bookings: [{ route: "whatsapp", history: ["draft", "sent", "declined"] }] },
  { key: "S6", way: "simply", created: day(5, "12:00:00"), onAfter: 480, status: "locked", members: who(8), guests: ["light", "light", "light"], bookings: [{ route: "whatsapp", history: ["draft", "sent", "no_reply"] }] },
  // Full vote, 5. Minutes: 40, 300, 600, 720, 1560. F2 was opened from Simply decide, F3 is an older plan, F4 was opened again.
  { key: "F1", way: "full", created: day(3, "08:00:00"), onAfter: 40, status: "locked", members: who(8), bookings: [{ route: "call_self", history: ["handed_off"] }] },
  { key: "F2", way: "full", created: day(3, "09:00:00"), onAfter: 300, status: "booked", members: who(11), guests: ["chip"], bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed"] }] },
  { key: "F3", way: "full", older: true, created: day(4, "08:00:00"), onAfter: 600, status: "booked", members: who(6), bookings: [{ route: "whatsapp", history: ["draft", "sent", "declined"] }, { route: "whatsapp", history: ["draft", "sent", "confirmed"] }] },
  { key: "F4", way: "full", created: day(5, "08:00:00"), onAfter: 720, relockAfter: 600, status: "voting", members: who(9), bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed", "no_show"] }] },
  { key: "F5", way: "full", created: day(6, "08:00:00"), onAfter: 1560, status: "locked", members: who(12), guests: ["light"], bookings: [{ route: "whatsapp", history: ["draft"] }] },
  // I decide, 3. Minutes: 10, 90, 2880.
  { key: "I1", way: "idecide", created: day(5, "13:00:00"), onAfter: 10, status: "locked", members: who(4), guests: ["light"], bookings: [{ route: "self_whatsapp", history: ["handed_off"] }] },
  { key: "I2", way: "idecide", created: day(6, "14:00:00"), onAfter: 90, status: "locked", members: who(2), guests: ["light"], bookings: [{ route: "walk_in", history: ["confirmed"] }] },
  { key: "I3", way: "idecide", created: day(6, "15:00:00"), onAfter: 2880, status: "happened", members: who(1) },
  // One place, RSVP, 2. Minutes: 50, 200.
  { key: "R1", way: "rsvp", created: day(7, "10:00:00"), onAfter: 50, status: "locked", members: who(8), bookings: [{ route: "whatsapp", history: ["draft", "withdrawn"] }] },
  { key: "R2", way: "rsvp", created: day(7, "11:00:00"), onAfter: 200, status: "expired", members: who(3), guests: ["light"] },

  // Stopped, no friend answered, 5. The organiser's own vote and a name the organiser typed are not a friend's answer.
  { key: "N1", way: "simply", created: day(3, "18:00:00"), status: "gathering" },
  { key: "N2", way: "simply", created: day(3, "19:00:00"), status: "expired", members: who(0, 1) },
  { key: "N3", way: "full", created: day(4, "19:00:00"), status: "gathering", guests: ["named"] },
  { key: "N4", way: "simply", created: day(5, "19:00:00"), status: "voting", members: who(0, 1), votes: ["organiser"] },
  { key: "N5", way: "idecide", created: day(6, "19:00:00"), status: "cancelled" },
  // Stopped, a friend answered but nobody voted or picked, 3.
  { key: "A1", way: "simply", created: day(7, "18:00:00"), status: "cancelled", members: who(1, 1) },
  { key: "A2", way: "full", created: day(8, "18:00:00"), status: "gathering", guests: ["light"] },
  { key: "A3", way: "simply", created: day(8, "19:00:00"), status: "cancelled", members: ["out"] },
  // Stopped, friends voted or said yes, not decided, 2. On "I decide", yes is the answer.
  { key: "V1", way: "full", created: day(9, "18:00:00"), status: "expired", members: who(5), votes: ["member", "organiser"] },
  { key: "V2", way: "idecide", created: day(9, "19:00:00"), status: "gathering", members: who(1) },

  // Not counted: the second before the week, the second it ends, and a party.
  { key: "W0", way: "simply", created: day(2, "23:59:59"), onAfter: 5, status: "booked", members: who(20), guests: ["light"], bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed"] }] },
  { key: "W1", way: "simply", created: day(10, "00:00:00"), onAfter: 5, status: "locked", members: who(20), guests: ["light"] },
  { key: "P1", way: "simply", party: true, created: day(5, "10:00:00"), onAfter: 5, status: "locked", members: who(20), guests: ["light"] },
];

/**
 * Started 26 (6 + 5 + 3 + 2 reached, 5 + 3 + 2 stopped). Reached 16. Stopped 10.
 * Minutes, all 16 in order: 10 20 30 40 44 50 90 120 | 180 200 300 480 600 720 1560 2880: median 150.
 *   Simply decide: 20 30 44 | 120 180 480, median 82. Full vote: 40 300 [600] 720 1560.
 *   Under 1 hour 6, 1 to 6 hours 5, 6 to 24 hours 3, 1 to 3 days 2, over 3 days 0. The 3 and the 2 are
 *   small, so the whole list is held back.
 * The small rows elsewhere: ways 3 + 2 = 5, stopped at 3 + 2 = 5, stopped how 3 + 2 = 5, sizes 4 + 2 = 6.
 *   Each adds up to 5 or more and could be other numbers (1 + 4, 2 + 4), so those lists are shown.
 * Stopped how: still open N1 N3 N4 A2 V2 = 5; called off N5 A1 A3 = 3; expired N2 V1 = 2.
 * Group sizes (organiser, members and guests let in):
 *   fewer than 5: N1 N2 N3 N4 N5 A1 A2 A3 V2 S1 S5 I2 I3 = 13
 *   5 to 8: V1 S2 S3 S4 F3 I1 R2 = 7;  9 to 12: S6 F1 F4 R1 = 4;  13 or more: F2 F5 = 2
 * Guests who joined: A2 1, S2 2, S6 3, F2 1, F5 1, I1 1, I2 1, R2 1 = 11 people on 8 plans.
 * Bookings asked for: S1 S2 S3 S4 S5 S6 F1 F2 F3 F3 F4 I1 = 12. Confirmed at some point: S1 S2 S3 S4 F2 F3 F4 = 7.
 * Both sides of each split are 5 or more: 16 and 10 of 26 plans, 8 and 18 with a guest, 7 and 5 bookings.
 */
export const ANSWERS = {
  started: 26,
  reached: 16,
  stopped: 10,
  reachedByWay: { simply: 6, full: 5, idecide: "fewer than 5", rsvp: "fewer than 5" },
  medianMinutes: { all: 150, simply: 82, full: 600, idecide: "fewer than 5", rsvp: "fewer than 5" },
  timeToOn: { under1h: "held back", h1to6: "held back", h6to24: "held back", d1to3: "held back", over3d: "held back" },
  stoppedAt: { noFriend: 5, noPlace: 0, noVote: "fewer than 5", notDecided: "fewer than 5" },
  stoppedHow: { open: 5, calledOff: "fewer than 5", expired: "fewer than 5" },
  groupSizes: { under5: 13, from5to8: 7, from9to12: "fewer than 5", from13: "fewer than 5" },
  guests: { people: 11, plans: 8 },
  bookings: { asked: 12, confirmed: 7 },
} as const;

/** A week the size of the first test: 4 groups. Every total is small, so no list is shown. */
export const SMALL_WEEK = "2025-04-07";

const april = (d: number, time: string) => `2025-04-${String(d).padStart(2, "0")}T${time}+03:00`;

export const SMALL_PLANS: MadePlan[] = [
  { key: "T1", way: "simply", created: april(7, "10:00:00"), onAfter: 25, status: "locked", members: who(4), guests: ["light", "light"], bookings: [{ route: "whatsapp", history: ["draft", "sent", "confirmed"] }] },
  { key: "T2", way: "simply", created: april(8, "10:00:00"), onAfter: 95, status: "locked", members: who(5), bookings: [{ route: "call_self", history: ["handed_off"] }] },
  { key: "T3", way: "idecide", created: april(9, "10:00:00"), onAfter: 15, status: "locked", members: who(2) },
  { key: "T4", way: "full", created: april(10, "10:00:00"), status: "gathering" },
];

/**
 * Started 4, reached 3 (2 Simply decide, 1 I decide), stopped 1 (alone). Sizes: T1 7, T2 6, T3 3, T4 1.
 * Guests: 2 on T1. Bookings asked for: T1 and T2; confirmed: T1. The three totals (plans, guests,
 * bookings asked for) read "fewer than 5". Everything under them is held back.
 */
export const SMALL_ANSWERS = {
  started: "fewer than 5",
  reached: "held back",
  stopped: "held back",
  reachedByWay: { simply: "held back", full: "held back", idecide: "held back", rsvp: "held back" },
  medianMinutes: { all: "held back", simply: "held back", full: "held back", idecide: "held back", rsvp: "held back" },
  timeToOn: { under1h: "held back", h1to6: "held back", h6to24: "held back", d1to3: "held back", over3d: "held back" },
  stoppedAt: { noFriend: "held back", noPlace: "held back", noVote: "held back", notDecided: "held back" },
  stoppedHow: { open: "held back", calledOff: "held back", expired: "held back" },
  groupSizes: { under5: "held back", from5to8: "held back", from9to12: "held back", from13: "held back" },
  guests: { people: "fewer than 5", plans: "held back" },
  bookings: { asked: "fewer than 5", confirmed: "held back" },
} as const;
