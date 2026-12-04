import { useSyncExternalStore } from "react";

/*
 * When the phone last heard back from the API. The offline bar says "Showing what was saved at 6:12pm" with this
 * time; with no answer yet this session it leaves the time out. Kept in memory only: a cold start offline has no time.
 */

let last: Date | null = null;
const listeners = new Set<() => void>();

/** Called by the API client after each answer. */
export function markSaved(at: Date = new Date()): void {
  last = at;
  for (const l of listeners) l();
}

/** For tests. */
export function resetSaved(): void {
  last = null;
  for (const l of listeners) l();
}

export function lastSaved(): Date | null {
  return last;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useSavedAt(): Date | null {
  return useSyncExternalStore(subscribe, lastSaved, lastSaved);
}

/** "6:12pm": the phone's local time, 12-hour, lower-case am or pm, as the brand writes times. */
export function clockLabel(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** The offline bar's line (FIX-SPEC pdes03). */
export function offlineLine(savedAt: Date | null): string {
  return savedAt ? `You're offline. Showing what was saved at ${clockLabel(savedAt)}.` : "You're offline. Showing what was saved.";
}
