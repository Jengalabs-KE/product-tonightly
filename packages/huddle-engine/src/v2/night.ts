/**
 * Who hears what, before and after the lock (ps34, plan/19 3b.3): T34 nudges and reminders, T35
 * Going / Maybe / Can't and "Still coming?", T37 the organiser's pinned note and change alerts.
 * Pure functions; every time is in `ktable.ts` (`FLOW_TIMES`).
 *
 * The rules, in words:
 *
 * N1  Reminders (T34) go to people who owe an answer: they are in, can vote, are reachable, and have
 *     not answered (no pick in Simple mode; no vote on any place in the open vote). Two times: half-way
 *     from the share to the cutoff, and 1 hour before the cutoff (one when they fall within 20 minutes).
 *     Each goes to a person once.
 * N2  "Nudge N people" (T34): the organiser's button reaches the same people, each at most once an hour.
 * N3  Going / Maybe / Can't (T35) is the person's own answer; "Still coming? Yes / No / Late" goes about
 *     2.5 hours before the table to the people Going who can be reached, once. A "No" makes them Can't,
 *     the head count drops, and the organiser is offered "Resize the booking?" when a table was asked
 *     for (the head-count rule says whether the venue must be told now or on arrival).
 * N4  The organiser's pinned note, and a change of time, place or booking (T37), reach the people
 *     Going or Maybe who can be reached, never the person who made the change, never Can't.
 */

import type { EpochMs } from "../types.js";
import { latestPicks, latestVotes, voters } from "./decide.js";
import { FLOW_TIMES } from "./ktable.js";
import type { PlanInput } from "./plan.js";
import { headCountChange } from "./repick.js";
import type { Person, PersonId } from "./types.js";

// ---------------------------------------------------------------------------
// N1, N2: reminders and nudges
// ---------------------------------------------------------------------------

export type ReminderSlot = "half_time" | "hour_before";

/** When the two reminders go, between the share and the cutoff (N1). Past or too-close ones are left out. */
export function reminderTimes(sharedAt: EpochMs, cutoff: EpochMs): { slot: ReminderSlot; at: EpochMs }[] {
  if (cutoff <= sharedAt) return [];
  const half = sharedAt + Math.floor((cutoff - sharedAt) / 2);
  const before = cutoff - FLOW_TIMES.reminderBeforeCloseMs;
  const out: { slot: ReminderSlot; at: EpochMs }[] = [{ slot: "half_time", at: half }];
  if (before > half + FLOW_TIMES.reminderMinGapMs) out.push({ slot: "hour_before", at: before });
  return out;
}

/** People who owe an answer now: in, can vote, reachable, and silent (N1). */
export function owesAnswer(input: PlanInput): Person[] {
  const ids = input.options.filter((o) => !o.breaksLimit).map((o) => o.placeId);
  const can = voters(input.people).filter((p) => p.reachable);
  if (input.plan.mode === "simple") {
    const picks = latestPicks(input.votes, input.people, ids);
    return can.filter((p) => !picks.has(p.id));
  }
  const voted = new Set([...latestVotes(input.votes, "vote", input.people, ids), ...latestVotes(input.votes, "pick", input.people, ids)].map((v) => v.personId));
  return can.filter((p) => !voted.has(p.id));
}

/** Reminder keys already sent: `${personId}|${slot}`. */
export type SentKeys = ReadonlySet<string>;

/**
 * Who gets the reminder of `slot` now: people who owe an answer and have not had this one (N1).
 * The organiser is left out: they get the lock prompts instead.
 */
export function whoToRemind(input: PlanInput, slot: ReminderSlot, sent: SentKeys): PersonId[] {
  if (input.plan.state !== "open") return [];
  return owesAnswer(input)
    .filter((p) => p.id !== input.plan.organiserId && !sent.has(`${p.id}|${slot}`))
    .map((p) => p.id);
}

/** The reminder slots due at `now` (at or past their time, before the cutoff). */
export function remindersDue(sharedAt: EpochMs, cutoff: EpochMs, now: EpochMs): ReminderSlot[] {
  if (now >= cutoff) return [];
  return reminderTimes(sharedAt, cutoff)
    .filter((r) => r.at <= now)
    .map((r) => r.slot);
}

/**
 * "Nudge N people" (N2): the people who owe an answer and were not nudged by hand in the last hour.
 * `lastNudged` holds when each was last nudged by hand.
 */
export function nudgeTargets(input: PlanInput, lastNudged: ReadonlyMap<PersonId, EpochMs>): PersonId[] {
  if (input.plan.state !== "open") return [];
  return owesAnswer(input)
    .filter((p) => p.id !== input.plan.organiserId)
    .filter((p) => {
      const t = lastNudged.get(p.id);
      return t === undefined || input.now - t >= FLOW_TIMES.manualNudgeGapMs;
    })
    .map((p) => p.id);
}

// ---------------------------------------------------------------------------
// N3: Going / Maybe / Can't, and "Still coming?"
// ---------------------------------------------------------------------------

export type Attendance = "going" | "maybe" | "cant";
export type StillComing = "yes" | "no" | "late";

export interface Attendee {
  id: PersonId;
  kind: Person["kind"];
  reachable: boolean;
  attendance: Attendance;
  /** Their answer to "Still coming?", if any. */
  stillComing?: StillComing;
}

/** When "Still coming?" goes (N3), or undefined when the plan was decided too late for it. */
export function stillComingAt(tableTime: EpochMs, decidedAt: EpochMs): EpochMs | undefined {
  if (decidedAt > tableTime - FLOW_TIMES.stillComingNotInsideMs) return undefined;
  return Math.max(tableTime - FLOW_TIMES.stillComingBeforeTableMs, decidedAt);
}

/** Who is asked "Still coming?": Going, reachable, not yet answered (N3). The organiser too. */
export function stillComingAsk(people: Attendee[]): PersonId[] {
  return people.filter((p) => p.attendance === "going" && p.reachable && p.stillComing === undefined && p.kind !== "named_guest").map((p) => p.id);
}

/** The head count: everyone Going (named guests included), or the organiser's own number. */
export function goingCount(people: Attendee[], override?: number): number {
  return override ?? people.filter((p) => p.attendance === "going").length;
}

export interface StillComingResult {
  attendance: Attendance;
  headCountBefore: number;
  headCountAfter: number;
  /** "Resize the booking?" for the organiser, when a table was asked for and the number changed. */
  offerResize?: { from: number; to: number; send: "tell_on_arrival" | "after_one_tap" };
}

/**
 * Apply a "Still coming?" answer (N3). "No" makes the person Can't and drops the head count; with a
 * table asked for at `bookedFor`, the organiser is offered a resize. "Late" and "Yes" keep them Going.
 * A head count set by hand is the organiser's and does not move: a drop only offers a table one smaller.
 */
export function answerStillComing(people: Attendee[], personId: PersonId, answer: StillComing, opts: { headCountOverride?: number; bookedFor?: number } = {}): StillComingResult {
  const before = goingCount(people, opts.headCountOverride);
  const me = people.find((p) => p.id === personId);
  const attendance: Attendance = answer === "no" ? "cant" : me?.attendance === "cant" ? "going" : (me?.attendance ?? "going");
  const after = goingCount(people.map((p) => (p.id === personId ? { ...p, attendance } : p)), opts.headCountOverride);
  const out: StillComingResult = { attendance, headCountBefore: before, headCountAfter: after };
  const { bookedFor, headCountOverride: byHand } = opts;
  if (bookedFor === undefined) return out;
  const dropped = answer === "no" && me?.attendance === "going";
  const to = byHand === undefined ? after : dropped ? Math.max(0, Math.min(byHand, bookedFor) - 1) : bookedFor;
  const rule = headCountChange(bookedFor, to);
  if (rule.send !== "nothing") out.offerResize = { from: bookedFor, to, send: rule.send };
  return out;
}

// ---------------------------------------------------------------------------
// N4: the pinned note and change alerts
// ---------------------------------------------------------------------------

export type ChangeKind = "note" | "time" | "place" | "booking";

/** Who hears about a note or a change (N4): Going or Maybe, reachable, not the one who made it. */
export function alertAudience(people: Attendee[], by: PersonId | null): PersonId[] {
  return people
    .filter((p) => (p.attendance === "going" || p.attendance === "maybe") && p.reachable && p.kind !== "named_guest" && p.id !== by)
    .map((p) => p.id);
}
