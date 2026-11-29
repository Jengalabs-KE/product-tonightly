/**
 * Time helpers. Nairobi is UTC+3 all year (no daylight saving), so local
 * times convert with a fixed offset. Everything is built relative to one
 * anchor so the seed can move the whole world to "now".
 */
export const EAT_OFFSET_HOURS = 3;

/** Default anchor: Friday 5 February 2027, 12:00 in Nairobi (launch week 1). */
export const DEFAULT_ANCHOR = new Date("2027-02-05T09:00:00.000Z");

const DAY_MS = 86_400_000;

export interface Clock {
  anchor: Date;
}

/** The local Nairobi date ("YYYY-MM-DD") `days` from the anchor. */
export function localDate(clock: Clock, days: number): string {
  const local = new Date(clock.anchor.getTime() + EAT_OFFSET_HOURS * 3_600_000 + days * DAY_MS);
  return local.toISOString().slice(0, 10);
}

/** ISO UTC for a Nairobi local date and "HH:MM". Hours past 24 roll into the next day. */
export function eat(date: string, hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const base = Date.parse(`${date}T00:00:00.000Z`);
  return new Date(base + (h - EAT_OFFSET_HOURS) * 3_600_000 + m * 60_000).toISOString();
}

/** ISO UTC `days` (may be fractional or negative) from the anchor. */
export function fromAnchor(clock: Clock, days: number): string {
  return new Date(clock.anchor.getTime() + days * DAY_MS).toISOString();
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}

/** Monday-based weekday of a local date. */
export function weekdayOf(date: string): "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun" {
  const d = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  return (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[d]!;
}

/** Snap an anchor to midday Nairobi time on its local date, so "now" seeds stay readable. */
export function middayAnchor(d: Date): Date {
  const local = new Date(d.getTime() + EAT_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
  return new Date(eat(local, "12:00"));
}
