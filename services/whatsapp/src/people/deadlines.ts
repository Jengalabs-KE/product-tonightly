import { dayKey, localDayOf, parseDayKey, zoned } from './time.js';
import type { PeopleConfig } from './types.js';

const MIN = 60_000;

export interface Deadlines {
  /** When suggestions close (plan/12 K3): 30 minutes before the cutoff, or at the cutoff when that is soon. */
  ideasCloseAt: Date;
  /** When the vote is counted (K1). */
  cutoffAt: Date;
  /** When the leader is locked if the organiser has not answered (K2). */
  lockAt: Date;
  /** One reminder before the plan, or none if there is no room for it. */
  reminderAt?: Date;
}

/**
 * When the leader is locked (K2): 15 minutes after the vote is counted, or straight away when that would
 * leave the group under 5 minutes before the start (DECISIONS #58).
 */
export function lockTimeFor(cutoff: number, start: number, cfg: PeopleConfig): number {
  const k2 = cutoff + cfg.lockGraceMin * MIN;
  return k2 <= start - cfg.lockBeforeStartMin * MIN ? k2 : cutoff;
}

/**
 * The cutoff by plan/12 K1:
 * - a plan for later today: 2 hours 30 minutes before the time, or 2 hours after it was made,
 *   whichever is earlier, and never less than 20 minutes after it was made;
 * - an evening plan (3pm or later) made a day or more ahead: 12:00 on the day;
 * - a plan before 3pm made a day or more ahead: 20:00 the evening before;
 * - always before the start: by 5 minutes, or half-way there when it is under 10 minutes away.
 */
export function deadlinesFor(createdAt: Date, startsAt: Date, tz: string, cfg: PeopleConfig): Deadlines {
  const created = createdAt.getTime();
  const start = startsAt.getTime();
  const today = dayKey(localDayOf(createdAt, tz));
  const planDay = localDayOf(startsAt, tz);
  const sameDay = dayKey(planDay) === today;
  let cutoff: number;
  if (sameDay) {
    cutoff = Math.min(start - 150 * MIN, created + 120 * MIN);
  } else {
    const startMinutes = (start - zoned(planDay, 0, tz).getTime()) / MIN;
    if (startMinutes >= 15 * 60) cutoff = zoned(planDay, 12 * 60, tz).getTime();
    else {
      const evening = parseDayKey(dayKey(planDay))!;
      const prev = new Date(Date.UTC(evening.y, evening.m - 1, evening.d - 1));
      cutoff = zoned({ y: prev.getUTCFullYear(), m: prev.getUTCMonth() + 1, d: prev.getUTCDate() }, 20 * 60, tz).getTime();
    }
  }
  cutoff = Math.max(cutoff, created + 20 * MIN);
  // A plan very soon: the vote closes 5 minutes before the start, or half-way there when that is nearer (K1).
  if (start > created) cutoff = Math.min(cutoff, start - Math.min(cfg.lockBeforeStartMin * MIN, Math.ceil((start - created) / 2)));
  else cutoff = Math.min(cutoff, start - 20 * MIN);
  const ideasClose = cutoff - created < 45 * MIN ? cutoff : cutoff - 30 * MIN;
  const lock = lockTimeFor(cutoff, start, cfg);
  let reminder = start - cfg.reminderLeadMin * MIN;
  reminder = Math.max(reminder, lock + 10 * MIN);
  return {
    ideasCloseAt: new Date(ideasClose),
    cutoffAt: new Date(cutoff),
    lockAt: new Date(lock),
    ...(reminder <= start - 20 * MIN ? { reminderAt: new Date(reminder) } : {}),
  };
}
