/**
 * Whether a part that helps takes no press now: in the second after it moved, so that a press aimed at it opens nothing
 * else. Only its own move counts. A part that stays where it is answers all the time.
 * `at`: how far down the page it stands, from the heights above it; null until they are known. `what`: anything else
 * that puts it somewhere else, or something else in its place.
 */
import { useEffect, useState } from "react";
import { TELLS_MS } from "./Settle";

/** A height that came again within a point is the same. */
const same = (a: number | null, b: number | null) => a === b || (a !== null && b !== null && Math.abs(a - b) <= 1);

export function useHeld(at: number | null, what = "", o: { /** How long the first drawing takes no press. */ first?: number; /** Where it would stand had nothing moved since the page before this drawing. There, it answers at once; elsewhere it has moved. */ was?: number | null } = {}): boolean {
  const { first = 0, was = null } = o;
  const [s, setS] = useState({ at, what, n: 0, ms: first });
  const [calm, setCalm] = useState(s.ms === 0 ? 0 : -1);
  if (s.what !== what) setS({ at, what, n: s.n + 1, ms: TELLS_MS });
  else if (at !== null && !same(s.at, at)) {
    // The first time its place is known it has not moved, unless it stood somewhere else before.
    if (s.at !== null || (s.n === 0 && was !== null && !same(was, at))) setS({ at, what, n: s.n + 1, ms: TELLS_MS });
    else {
      setS({ ...s, at });
      if (s.n === 0 && was !== null) setCalm(0);
    }
  }
  useEffect(() => {
    if (!s.ms) return;
    const id = setTimeout(() => setCalm(s.n), s.ms);
    return () => clearTimeout(id);
  }, [s.n, s.ms]);
  return calm !== s.n;
}
