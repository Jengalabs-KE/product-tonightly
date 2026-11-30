import { useCallback, useRef } from "react";

/**
 * Wraps a write so a second tap while the first is still going is dropped. A ref, not state: two
 * taps in one frame both see the same state, but not the same ref.
 */
export function useOnce(): <T>(fn: () => Promise<T>) => Promise<T | undefined> {
  const busy = useRef(false);
  return useCallback(async <T,>(fn: () => Promise<T>) => {
    if (busy.current) return undefined;
    busy.current = true;
    try {
      return await fn();
    } finally {
      busy.current = false;
    }
  }, []);
}
