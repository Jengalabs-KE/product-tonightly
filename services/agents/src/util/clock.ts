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
 * City time: the time zone of the city a person is looking at, never the phone's.
 *
 * A city is given by its IANA time zone ("Africa/Nairobi", "Europe/London"); local time is worked
 * out from the zone with the runtime's own `Intl`, so a city whose clocks change is right on both
 * sides of the change. A city given with only a fixed offset (the older shape) still works.
 */
export interface CityTime {
  city: string;
  /** IANA time zone. When set, it decides the local time. */
  timeZone?: string;
  /** Fixed minutes ahead of UTC. Used only when no time zone is given. */
  utcOffsetMinutes?: number;
}

export const NAIROBI: CityTime = { city: 'Nairobi', timeZone: 'Africa/Nairobi', utcOffsetMinutes: 180 };

/** A city's time from its IANA zone. Throws on a zone the runtime does not know. */
export function cityTime(city: string, timeZone: string): CityTime {
  formatterFor(timeZone);
  return { city, timeZone };
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Minutes the city is ahead of UTC at this instant (180 for Nairobi; 0 or 60 for London). */
export function utcOffsetMinutesAt(d: Date, tz: CityTime): number {
  if (!tz.timeZone) return tz.utcOffsetMinutes ?? 0;
  const part: Record<string, number> = {};
  for (const p of formatterFor(tz.timeZone).formatToParts(d)) if (p.type !== 'literal') part[p.type] = Number(p.value);
  const wall = Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!);
  return Math.round((wall - Math.floor(d.getTime() / 1000) * 1000) / MINUTE);
}

/** Local wall-clock parts of an instant in a city. */
export function localParts(d: Date, tz: CityTime) {
  const shifted = new Date(d.getTime() + utcOffsetMinutesAt(d, tz) * MINUTE);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(), // 0-based
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), // 0 = Sunday
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

/**
 * The instant of a local wall-clock time in a city. Days and hours may run over (day 32, hour 29):
 * they roll on in local time, so "05:00 the next day" is `hour = 29` whatever the clocks do that night.
 * A time the clocks skip (the spring change) is moved on by the size of the change; a time that
 * happens twice (the autumn change) is the first of the two.
 */
export function fromLocal(
  tz: CityTime,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  const wall = Date.UTC(year, month, day, hour, minute);
  if (!tz.timeZone) return new Date(wall - (tz.utcOffsetMinutes ?? 0) * MINUTE);
  // The offsets a day either side: the same unless the clocks change close to this time.
  const before = utcOffsetMinutesAt(new Date(wall - DAY), tz);
  const after = utcOffsetMinutesAt(new Date(wall + DAY), tz);
  if (before === after) return new Date(wall - before * MINUTE);
  const fits = (x: number) => utcOffsetMinutesAt(new Date(x), tz) * MINUTE === wall - x;
  const real = [wall - before * MINUTE, wall - after * MINUTE].filter(fits).sort((a, b) => a - b);
  return new Date(real[0] ?? wall - before * MINUTE);
}

/** An instant as ISO 8601 with the city's own offset ("2026-12-05T17:00:00+03:00"). */
export function isoWithOffset(d: Date, tz: CityTime): string {
  const off = utcOffsetMinutesAt(d, tz);
  const p = localParts(d, tz);
  const two = (n: number) => String(n).padStart(2, '0');
  const sign = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  return `${p.year}-${two(p.month + 1)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}:00${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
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
