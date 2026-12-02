/**
 * "Leave now", worked out from how long the trip takes. The person says how long it takes them to get
 * there (a few choices, kept on this phone for this plan); Plansy tracks no location, so it never
 * guesses from where they are. With no answer it uses the same 45 minutes the server's leave-now
 * nudge does (services/notify DEFAULT_CONFIG).
 */
import { cardTimes, type NightCard } from "./card";

export const TRAVEL_CHOICES = [10, 20, 30, 45, 60, 90] as const;
export const DEFAULT_TRAVEL_MIN = 45;
const MAX_TRAVEL_MIN = 120;

/** A saved or typed value, kept to something sensible. */
export function cleanTravelMin(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= MAX_TRAVEL_MIN ? Math.round(v) : null;
}

/** When to set off to be there at the start. Null without a time. */
export function leaveAt(card: Pick<NightCard, "planDate" | "startMin" | "endMin" | "tz">, travelMin: number | null): number | null {
  const t = cardTimes(card);
  return t ? t.start - (travelMin ?? DEFAULT_TRAVEL_MIN) * 60_000 : null;
}

export type LeaveState =
  /** Leave time is still ahead. */
  | { kind: "later"; at: number; inMs: number }
  /** It's time to set off (the start is still ahead). `lateMs` is how long after the leave time it is. */
  | { kind: "now"; at: number; lateMs: number; startsInMs: number }
  /** The night has started: nothing to leave for. */
  | { kind: "started" };

export function leaveState(card: Pick<NightCard, "planDate" | "startMin" | "endMin" | "tz">, travelMin: number | null, now: number): LeaveState | null {
  const t = cardTimes(card);
  const at = leaveAt(card, travelMin);
  if (!t || at === null) return null;
  if (now >= t.start) return { kind: "started" };
  if (now < at) return { kind: "later", at, inMs: at - now };
  return { kind: "now", at, lateMs: now - at, startsInMs: t.start - now };
}
