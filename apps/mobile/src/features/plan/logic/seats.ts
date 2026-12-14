/**
 * "Most people" and the line (plan/17 T36; prototype v3 `waitlist`), in plain words. Pure, so the
 * words are tested without a phone.
 */
import { formatClock } from "@tonightly/ui-native";
import { dayOf, minutesOf } from "./time";
import type { Plan } from "./types";

export type Seats = NonNullable<Plan["seats"]>;

const ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth"];

/** "First in line", "Second in line", then "6th in line". */
export const lineWords = (position: number): string => `${ORDINAL[position - 1] ?? `${position}th`} in line`;

/** "8 of 8 going · 2 waiting", or "5 going" without a limit. */
export function seatsLine(s: Seats): string {
  const going = s.limit !== null ? `${s.going} of ${s.limit} going` : `${s.going} going`;
  return s.waiting > 0 ? `${going} · ${s.waiting} waiting` : going;
}

/** The organiser's one-tap raise: room for everyone waiting, within the 40-person cap. Null when not needed. */
export function raiseTo(s: Seats): number | null {
  if (s.limit === null || s.waiting === 0) return null;
  const n = s.limit + s.waiting;
  return n <= 40 ? n : null;
}

/** A number the organiser typed, or null when it is not a limit the API takes (1 to 40). */
export function parseLimit(text: string): number | null {
  if (!/^\d{1,2}$/.test(text.trim())) return null;
  const n = Number.parseInt(text.trim(), 10);
  return n >= 1 && n <= 40 ? n : null;
}

/** "9:30 PM": the time an offered seat is held until, in the city's time. */
export function untilText(iso: string): string {
  return formatClock(minutesOf(iso, dayOf(new Date(iso))));
}
