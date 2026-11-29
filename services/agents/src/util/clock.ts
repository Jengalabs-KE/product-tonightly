/**
 * Time helpers. Every agent takes a Clock so tests and the evaluation run on a
 * fixed, controllable time instead of the machine clock.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** A clock that only moves when told to. Used by tests and the evaluation. */
export class ManualClock implements Clock {
  private t: number;
  constructor(start: Date | string) {
    this.t = new Date(start).getTime();
  }
  now(): Date {
    return new Date(this.t);
  }
  set(to: Date | string): void {
    this.t = new Date(to).getTime();
  }
  advanceMinutes(minutes: number): void {
    this.t += minutes * 60_000;
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/**
 * City time. Each city has a fixed UTC offset. Nairobi is UTC+3 all year
 * (no daylight saving). Cities with daylight saving need an IANA time zone
 * lookup; that is noted as an open item in the README.
 */
export interface CityTime {
  city: string;
  utcOffsetMinutes: number;
}

export const NAIROBI: CityTime = { city: 'Nairobi', utcOffsetMinutes: 180 };

/** Local wall-clock parts of an instant in a city. */
export function localParts(d: Date, tz: CityTime) {
  const shifted = new Date(d.getTime() + tz.utcOffsetMinutes * MINUTE);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(), // 0-based
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), // 0 = Sunday
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

/** The instant of a local wall-clock time in a city. */
export function fromLocal(
  tz: CityTime,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute) - tz.utcOffsetMinutes * MINUTE);
}

/** Start of the local day (00:00) that contains the instant. */
export function startOfLocalDay(d: Date, tz: CityTime): Date {
  const p = localParts(d, tz);
  return fromLocal(tz, p.year, p.month, p.day);
}

/** A key like "2026-12-03" for the local day, used for daily limits. */
export function localDayKey(d: Date, tz: CityTime): string {
  const p = localParts(d, tz);
  return `${p.year}-${String(p.month + 1).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * MINUTE);
}

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
export type WeekdayName = (typeof WEEKDAYS)[number];

/** "HH:MM" to minutes after midnight. */
export function hhmm(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
