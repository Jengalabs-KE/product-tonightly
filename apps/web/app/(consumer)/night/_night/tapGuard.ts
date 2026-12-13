// One send at a time per button. "We're here" and "I'm home safe" write to the crew's view, so a
// double click must not send twice. React state is too slow for this (the second click can land
// before the page redraws), so the guard is a plain set that changes at once.
import type { MarkResult } from "./load";

export type TapKey = "here" | "homeSafe" | "askCrew";

export interface TapGuard {
  /** True while a send for this key is on its way. */
  busy(key: TapKey): boolean;
  /** Runs `send` unless one for this key is already on its way. Returns null when it was skipped. */
  run<R = MarkResult>(key: TapKey, send: () => Promise<R>): Promise<R | null>;
}

export function createTapGuard(): TapGuard {
  const inFlight = new Set<TapKey>();
  return {
    busy: (key) => inFlight.has(key),
    async run<R>(key: TapKey, send: () => Promise<R>): Promise<R | null> {
      if (inFlight.has(key)) return null;
      inFlight.add(key);
      try {
        return await send();
      } finally {
        // Free the button on every way out, so a failed or thrown send can be tapped again.
        inFlight.delete(key);
      }
    },
  };
}
