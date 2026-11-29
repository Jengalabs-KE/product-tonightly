/** Time source, injectable so tests and the simulator control time. */
export interface Clock {
  now(): Date;
  sleep(ms: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** A clock that only moves when told to. `sleep` advances time instantly. */
export class FakeClock implements Clock {
  private t: number;
  constructor(start: Date | string = '2026-12-05T12:00:00Z') {
    this.t = new Date(start).getTime();
  }
  now(): Date {
    return new Date(this.t);
  }
  async sleep(ms: number): Promise<void> {
    this.t += ms;
  }
  advance(ms: number): void {
    this.t += ms;
  }
  set(date: Date | string): void {
    this.t = new Date(date).getTime();
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Launch city time zone. Kenya has no daylight saving (UTC+3 all year). */
export const DEFAULT_TIME_ZONE = 'Africa/Nairobi';

/** YYYY-MM-DD for the given instant in the given zone. */
export function localDay(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** YYYY-MM for the given instant in the given zone. */
export function localMonth(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return localDay(date, timeZone).slice(0, 7);
}

/** Hour and minute (0-23, 0-59) and weekday (0 Sunday) in the given zone. */
export function localParts(date: Date, timeZone = DEFAULT_TIME_ZONE): { hour: number; minute: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return { hour: Number(get('hour')) % 24, minute: Number(get('minute')), weekday: days.indexOf(get('weekday')) };
}

/** "Fri 5 Dec" in the brand style. */
export function formatDay(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('day')} ${get('month')}`;
}

/** "8pm" or "8:30pm" in the brand style. */
export function formatTime(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const { hour, minute } = localParts(date, timeZone);
  const suffix = hour >= 12 ? 'pm' : 'am';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0 ? `${h12}${suffix}` : `${h12}:${String(minute).padStart(2, '0')}${suffix}`;
}
