/**
 * The K-table: every time, wait and limit of the group loop, numbered as in
 * `plan/12` section 1.6 (K1 to K24). This is the only file in `src/v2` that
 * may hold a time value. Every other v2 file asks for a time by its K number.
 *
 * The few limits that are counts, not times (list size, the floor of 2, slots),
 * sit in `LIMITS` below, each with the section it comes from.
 *
 * Local clock times ("12:00 on the day", "09:00 to 21:00") need the plan's
 * UTC offset in minutes (Nairobi: 180). The engine never reads the system clock.
 */

import type { EpochMs } from "../types.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The values of K1 to K24, in milliseconds or local clock minutes. */
export const K = {
  K1: {
    name: "cutoff (plan_deadline)",
    sameDayBeforeTableMs: 2 * HOUR + 30 * MINUTE,
    sameDayAfterCreateMs: 2 * HOUR,
    minAfterCreateMs: 20 * MINUTE,
    /** A plan at or after this local time is an "evening plan". */
    eveningFromLocalMin: 15 * 60,
    /** Evening plan made a day or more ahead: this local time on the day. */
    aheadEveningLocalMin: 12 * 60,
    /** Plan before 15:00 made a day or more ahead: this local time the evening before. */
    aheadDaytimeLocalMin: 20 * 60,
  },
  K2: {
    name: "lock confirm (plan_lock_confirm)",
    afterK1Ms: 15 * MINUTE,
    /** The vote closes, and the plan locks, at least this long before the table time. */
    beforeTableMs: 5 * MINUTE,
  },
  K3: { name: "suggestions close", beforeK1Ms: 30 * MINUTE, atK1WhenUnderMs: 45 * MINUTE },
  K4: {
    name: "RSVP by (shape D)",
    farAheadDays: 3,
    farAheadDaysBefore: 2,
    farAheadLocalMin: 20 * 60,
  },
  K5: { name: "early agreement", minInOnLeader: 2, sinceShareMs: 2 * HOUR },
  K6: {
    name: "agent sending window",
    fromLocalMin: 9 * 60,
    toLocalMin: 21 * 60,
    notWithinTableMs: 2 * HOUR,
  },
  K7: { name: "hold confirm by (confirm_by)", afterK1Ms: 20 * MINUTE },
  K8: { name: "moving the cutoff with a hold", beforeK7Ms: 20 * MINUTE },
  K9: {
    name: "silent organiser (organiser_silent)",
    afterPromptMs: 60 * MINUTE,
    afterPromptCloseMs: 30 * MINUTE,
    closeWhenTableWithinMs: 3 * HOUR,
    notRunUnderMs: 90 * MINUTE,
    nextHelperAfterMs: 30 * MINUTE,
  },
  K10: { name: "agent chase", peakMs: 20 * MINUTE, otherMs: 30 * MINUTE },
  K11: { name: "agent no reply", afterFirstSendMs: 45 * MINUTE, waitMoreMs: 30 * MINUTE },
  K12: {
    name: "self-route check (booking_selfcheck)",
    firstAfterMs: 45 * MINUTE,
    secondAfterFirstMs: 2 * HOUR,
    secondBeforeTableMs: 3 * HOUR,
    noneWithinTableMs: 2 * HOUR,
  },
  K13: { name: "walk-in offer", beforeTableMs: 2 * HOUR },
  K14: {
    name: "still-on check (still_on_check)",
    beforeTableMs: 3 * HOUR,
    ownTapWithinMs: 3 * HOUR,
    releaseCheckBeforeTableMs: 2 * HOUR,
    releaseUnderIn: 2,
  },
  K15: { name: "cancel and release speed", withinMs: 5 * MINUTE },
  K16: {
    name: "re-pick deadline (repick_close_at)",
    beforeTableMs: 90 * MINUTE,
    beforeTableConfirmedMs: 3 * HOUR,
  },
  K17: { name: "re-pick ask lapses", afterAskMs: 30 * MINUTE },
  K18: { name: "quick re-pick ends", afterStartMs: 20 * MINUTE, afterK16Ms: 15 * MINUTE },
  K19: { name: "approval life", singleTapMs: 30 * MINUTE },
  K20: { name: "check-in and did you go", nextMorningLocalMin: 10 * 60 },
  K21: { name: "booking completed", afterTableMs: 3 * HOUR },
  K22: { name: "plan expires (plan_expire)", afterTableMs: 48 * HOUR },
  K23: { name: "weekly prompt", localMin: 18 * 60, daysBefore: 1 },
  K24: {
    name: "desk hours (pilot)",
    /** Days of the week, 0 = Sunday. Thursday to Sunday. */
    days: [4, 5, 6, 0] as readonly number[],
    fromLocalMin: 10 * 60,
    toLocalMin: 21 * 60,
  },
} as const;

export type KNumber = keyof typeof K;

/**
 * Times for the group flow's messages (ps34, plan/19 3b.3: T34, T35, T37). Not K numbers: they come
 * from the research tasks, not plan/12 1.6, and plan/12 may later take them in.
 */
export const FLOW_TIMES = {
  /** T34: reminders to people who have not answered, at half-time and this long before the vote closes. */
  reminderBeforeCloseMs: 1 * HOUR,
  /** T34: two reminders closer together than this become one (the half-time one). */
  reminderMinGapMs: 20 * MINUTE,
  /** T34: the organiser's "Nudge N people" reaches one person at most once in this long. */
  manualNudgeGapMs: 1 * HOUR,
  /** T35: "Still coming? Yes / No / Late", about 2 to 3 hours before the table. */
  stillComingBeforeTableMs: 2 * HOUR + 30 * MINUTE,
  /** T35: not asked when the plan is decided later than this before the table. */
  stillComingNotInsideMs: 1 * HOUR,
} as const;

/** Counts and sizes (not times), with the section of the spec each comes from. */
export const LIMITS = {
  /** Simple mode offers 2 or 3 options (04 Simple mode; plan/12 1.0). */
  simpleOptionsMin: 2,
  simpleOptionsMax: 3,
  /** The open vote list holds up to 6 places (04 step 5). */
  openListMax: 6,
  /** Tapped Can'ts never take the list below 2 places (04 step 5). */
  cantFloor: 2,
  /** Up to 3 time slots (04 shapes). */
  slotsMax: 3,
  /** A quick re-pick has at most 3 places (04 step 10). */
  quickRepickMax: 3,
  /** Two re-pick asks per plan, one per person (plan/12 1.8). */
  repickAsksPerPlan: 2,
  /** Up to 40 people per plan (04 step 3). */
  peopleMax: 40,
  /** After a table is asked for, a head-count change below this is never sent (plan/12 1.4). */
  headCountSendFrom: 2,
} as const;

// ---------------------------------------------------------------------------
// Local clock helpers
// ---------------------------------------------------------------------------

/** Local day number (days since 1970-01-01 local) and minute of the day. */
export function localParts(at: EpochMs, utcOffsetMin: number): { day: number; min: number; dow: number } {
  const local = at + utcOffsetMin * MINUTE;
  const day = Math.floor(local / DAY);
  const min = Math.floor((local - day * DAY) / MINUTE);
  // 1970-01-01 was a Thursday (4).
  const dow = (((day + 4) % 7) + 7) % 7;
  return { day, min, dow };
}

/** The epoch time of a local day and minute. */
export function atLocal(day: number, min: number, utcOffsetMin: number): EpochMs {
  return day * DAY + min * MINUTE - utcOffsetMin * MINUTE;
}

// ---------------------------------------------------------------------------
// K1 to K5: the vote
// ---------------------------------------------------------------------------

export interface CutoffInput {
  createdAt: EpochMs;
  tableTime: EpochMs;
  utcOffsetMin: number;
}

/** K1: the cutoff the rule gives (shape D has none; the caller skips it). */
export function k1Cutoff({ createdAt, tableTime, utcOffsetMin }: CutoffInput): EpochMs {
  const made = localParts(createdAt, utcOffsetMin);
  const table = localParts(tableTime, utcOffsetMin);
  let cutoff: EpochMs;
  if (made.day >= table.day) {
    cutoff = Math.min(tableTime - K.K1.sameDayBeforeTableMs, createdAt + K.K1.sameDayAfterCreateMs);
  } else if (table.min >= K.K1.eveningFromLocalMin) {
    cutoff = atLocal(table.day, K.K1.aheadEveningLocalMin, utcOffsetMin);
  } else {
    cutoff = atLocal(table.day - 1, K.K1.aheadDaytimeLocalMin, utcOffsetMin);
  }
  return Math.max(cutoff, createdAt + K.K1.minAfterCreateMs);
}

/** K2: the plan locks on the leader this long after the cutoff. */
export function k2LockAt(cutoff: EpochMs): EpochMs {
  return cutoff + K.K2.afterK1Ms;
}

/**
 * The latest a vote may close, for a plan made or changed at `from`: 5 minutes before the table time,
 * or half-way there when the table is under 10 minutes away. A plan has to decide before it starts.
 * Undefined when the table time is not ahead of `from`.
 */
export function lastCutoff(from: EpochMs, tableTime: EpochMs): EpochMs | undefined {
  if (tableTime <= from) return undefined;
  return tableTime - Math.min(K.K2.beforeTableMs, Math.ceil((tableTime - from) / 2));
}

/**
 * When the plan locks: K2, or as soon as the vote closes when K2 would come under 5 minutes before the
 * table time or after it. The group then hears in time, and the organiser's wait to confirm is skipped.
 */
export function lockAtFor(cutoff: EpochMs, tableTime: EpochMs): EpochMs {
  const k2 = k2LockAt(cutoff);
  return k2 <= tableTime - K.K2.beforeTableMs ? k2 : cutoff;
}

/** K3: suggestions close. */
export function k3SuggestionsClose(createdAt: EpochMs, cutoff: EpochMs): EpochMs {
  return cutoff - createdAt < K.K3.atK1WhenUnderMs ? cutoff : cutoff - K.K3.beforeK1Ms;
}

/** K4: "RSVP by" for shape D. A prompt to the organiser, not a cutoff. */
export function k4RsvpBy(input: CutoffInput): EpochMs {
  const made = localParts(input.createdAt, input.utcOffsetMin);
  const table = localParts(input.tableTime, input.utcOffsetMin);
  if (table.day - made.day >= K.K4.farAheadDays) {
    return atLocal(table.day - K.K4.farAheadDaysBefore, K.K4.farAheadLocalMin, input.utcOffsetMin);
  }
  return k1Cutoff(input);
}

export interface EarlyAgreementInput {
  inOnLeader: number;
  passOnLeader: number;
  headCount: number;
  sharedAt: EpochMs;
  now: EpochMs;
}

/** K5: early agreement is met (the T3 prompt). */
export function k5EarlyAgreement(x: EarlyAgreementInput): boolean {
  if (x.inOnLeader < K.K5.minInOnLeader || x.passOnLeader > 0) return false;
  return x.inOnLeader > x.headCount / 2 || x.now - x.sharedAt >= K.K5.sinceShareMs;
}

// ---------------------------------------------------------------------------
// K6 to K9: the agent, holds and the helper
// ---------------------------------------------------------------------------

/** K24: inside the pilot desk's hours. */
export function k24InsideDeskHours(at: EpochMs, utcOffsetMin: number): boolean {
  const p = localParts(at, utcOffsetMin);
  return K.K24.days.includes(p.dow) && p.min >= K.K24.fromLocalMin && p.min < K.K24.toLocalMin;
}

/** K6: the agent may send a new request at `at` for a table at `tableTime`. */
export function k6InsideSendingWindow(
  at: EpochMs,
  tableTime: EpochMs,
  utcOffsetMin: number,
  opts: { deskStandsIn?: boolean } = {},
): boolean {
  const p = localParts(at, utcOffsetMin);
  if (p.min < K.K6.fromLocalMin || p.min >= K.K6.toLocalMin) return false;
  if (at > tableTime - K.K6.notWithinTableMs) return false;
  if (opts.deskStandsIn && !k24InsideDeskHours(at, utcOffsetMin)) return false;
  return true;
}

/** K6: the last moment the agent may send a new request for this table. */
export function k6SendUntil(tableTime: EpochMs): EpochMs {
  return tableTime - K.K6.notWithinTableMs;
}

/**
 * K7: the hold's "confirm by". Undefined when it falls outside K6, so no hold
 * is offered. `base` is K1 (or K4 for shape D).
 */
export function k7HoldConfirmBy(
  base: EpochMs,
  tableTime: EpochMs,
  utcOffsetMin: number,
  opts: { deskStandsIn?: boolean } = {},
): EpochMs | undefined {
  const at = base + K.K7.afterK1Ms;
  return k6InsideSendingWindow(at, tableTime, utcOffsetMin, opts) ? at : undefined;
}

/** K8: the latest cutoff allowed while a hold exists (unless the venue agreed a later confirm-by). */
export function k8LatestCutoffWithHold(confirmBy: EpochMs): EpochMs {
  return confirmBy - K.K8.beforeK7Ms;
}

/**
 * K9: when to ask the first reachable member "Can you help book?". Undefined
 * when it would come with under 90 minutes to go (K13 covers that).
 * `promptAt` is when the unanswered prompt was shown.
 */
export function k9HelperAskAt(promptAt: EpochMs, cutoff: EpochMs, tableTime: EpochMs): EpochMs | undefined {
  const close = tableTime - promptAt <= K.K9.closeWhenTableWithinMs;
  const at = Math.max(promptAt + (close ? K.K9.afterPromptCloseMs : K.K9.afterPromptMs), cutoff);
  return tableTime - at < K.K9.notRunUnderMs ? undefined : at;
}

/** K9: the next reachable member is asked this long after the previous one. */
export function k9NextHelperAt(previousAskAt: EpochMs): EpochMs {
  return previousAskAt + K.K9.nextHelperAfterMs;
}

// ---------------------------------------------------------------------------
// K13, K14: the night
// ---------------------------------------------------------------------------

/** K13: walk-in places show from this time (from `locked` or `booking` only). */
export function k13WalkInAt(tableTime: EpochMs, lockedAt: EpochMs): EpochMs {
  return Math.max(tableTime - K.K13.beforeTableMs, lockedAt);
}

/**
 * K14: the still-on check for a confirmed table. Undefined when the confirm
 * came later than 3 hours before the table, or the organiser or co-organiser
 * confirmed by their own tap in the 3 hours before the check.
 */
export function k14StillOnAt(
  tableTime: EpochMs,
  confirmedAt: EpochMs,
  ownTapAt?: EpochMs,
): EpochMs | undefined {
  const at = tableTime - K.K14.beforeTableMs;
  if (confirmedAt > at) return undefined;
  if (ownTapAt !== undefined && ownTapAt <= at && at - ownTapAt < K.K14.ownTapWithinMs) return undefined;
  return at;
}

// ---------------------------------------------------------------------------
// K16 to K18: re-pick
// ---------------------------------------------------------------------------

/** K16: no re-pick asks after this. Never after a deposit is marked paid. */
export function k16RepickCloseAt(
  tableTime: EpochMs,
  opts: { tableConfirmed: boolean; depositPaidAt?: EpochMs | undefined },
): EpochMs {
  const close = tableTime - (opts.tableConfirmed ? K.K16.beforeTableConfirmedMs : K.K16.beforeTableMs);
  return opts.depositPaidAt !== undefined ? Math.min(close, opts.depositPaidAt) : close;
}

/** K17: a re-pick ask lapses. */
export function k17AskLapsesAt(askAt: EpochMs, repickCloseAt: EpochMs): EpochMs {
  return Math.min(askAt + K.K17.afterAskMs, repickCloseAt);
}

/** K18: a quick re-pick ends. */
export function k18QuickRepickEndsAt(startAt: EpochMs, repickCloseAt: EpochMs): EpochMs {
  return Math.min(startAt + K.K18.afterStartMs, repickCloseAt + K.K18.afterK16Ms);
}
