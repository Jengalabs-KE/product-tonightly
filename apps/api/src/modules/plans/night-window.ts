/**
 * When a night opens (review plg3i-r1, finding 2). "We're here" from a link guest is refused until
 * the night is near, so a stray tap days ahead cannot end a plan.
 *
 * The night opens 2 hours before the table time, as the app's "We're here" button does.
 * The table time is the first of: a live booking's confirmed slot, its requested slot, the start of
 * the agreed window, the start of the proposed window. With none of these it is the start of the
 * plan date in the city's time zone. There is no closing limit.
 *
 * Pure: no database, no clock of its own. Keep it free of imports.
 */

export const NIGHT_OPENS_BEFORE_MS = 2 * 3600_000;

export interface TableTimeSources {
  confirmedSlot?: Date | null;
  requestedSlot?: Date | null;
  agreedFrom?: Date | null;
  proposedFrom?: Date | null;
  /** The plan's date as `YYYY-MM-DD`, or null. */
  planDate?: string | null;
  /** IANA name; defaults to Nairobi. */
  timeZone?: string | null;
}

/** The instant a calendar day starts in a time zone. */
export function startOfDayIn(day: string, timeZone: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  const offsetAt = (ms: number): number => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(new Date(ms));
    const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
    return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - ms;
  };
  // Local midnight = guess - offset; one more pass settles a day where the offset changes.
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t);
  return new Date(t);
}

/** The table time, or null when nothing at all says when (no plan date either). */
export function tableTime(s: TableTimeSources): Date | null {
  const first = s.confirmedSlot ?? s.requestedSlot ?? s.agreedFrom ?? s.proposedFrom;
  if (first) return first;
  return s.planDate ? startOfDayIn(s.planDate, s.timeZone || "Africa/Nairobi") : null;
}

/** When the night opens, or null when there is no table time (nothing to wait for). */
export function nightOpensAt(s: TableTimeSources): Date | null {
  const t = tableTime(s);
  return t ? new Date(t.getTime() - NIGHT_OPENS_BEFORE_MS) : null;
}

/** True at the opening instant and after it. */
export function nightIsOpen(s: TableTimeSources, now: Date): boolean {
  const opens = nightOpensAt(s);
  return opens === null || now.getTime() >= opens.getTime();
}
