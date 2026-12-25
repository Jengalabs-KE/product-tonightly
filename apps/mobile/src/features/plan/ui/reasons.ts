import { useCallback, useState } from "react";
import { sayOnce } from "../data/told";

/** Why the changes tapped on this page did not go through, one per change, so taking one back leaves the others. */
export function useReasons() {
  const [by, setBy] = useState<ReadonlyMap<string, { message: string; unsure?: string | null }>>(new Map());
  const say = useCallback((about: string, why: { message: string; unsure?: string | null }) => setBy((m) => new Map(m).set(about, why)), []);
  const takeBack = useCallback((about: string) => setBy((m) => (m.has(about) ? new Map([...m].filter(([a]) => a !== about)) : m)), []);
  const clear = useCallback(() => setBy((m) => (m.size ? new Map() : m)), []);
  return { text: sayOnce([...by.values()].map((w) => ({ what: w.unsure ?? null, reason: w.message }))), say, takeBack, clear };
}
