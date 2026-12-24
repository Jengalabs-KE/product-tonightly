import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSaidUnder18, useSession } from "@/src/shell/Shell";
import { isNotServed } from "./caller";
import { sayError } from "./say";

export interface Loaded<T> {
  data: T | null;
  loading: boolean;
  /** A sentence safe to show, or null. */
  error: string | null;
  /** The API has no such route yet: show "opens soon", not an error. */
  notServed: boolean;
  reload: () => Promise<void>;
  /**
   * Change the shown data after a write (an optimistic update or the write's answer). It belongs to the account and key
   * it was taken under: once either has changed, it does nothing.
   */
  setData: (f: (d: T | null) => T | null) => void;
}

/**
 * Loads once on mount and whenever `key`, the signed-in account or its "I'm under 18" answer changes, with a reload. Old data
 * is cleared at once on such a change (never one Crew's or one person's data under another's name),
 * and an answer that arrives after a newer load, or after the screen moved on, is dropped.
 * With `onFocus`, it loads again each time the screen comes back into view (after an edit or a post
 * on a screen pushed on top of it).
 */
export function useLoad<T>(fn: () => Promise<T>, key: string, enabled = true, opts: { onFocus?: boolean } = {}): Loaded<T> {
  const session = useSession();
  const who = session.status === "signedIn" ? session.user.id : "-";
  const young = useSaidUnder18();
  const full = `${who}${young ? ":u18" : ""}:${key}:${enabled ? 1 : 0}`;
  const [held, setHeld] = useState<{ full: string; data: T | null }>({ full, data: null });
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [notServed, setNotServed] = useState(false);
  // A changed key resets the state during render, so old data is never shown under the new key.
  if (held.full !== full) {
    setHeld({ full, data: null });
    setError(null);
    setNotServed(false);
    setLoading(enabled);
  }
  const gen = useRef(0);
  const fnRef = useRef(fn);
  const fullRef = useRef(full);
  useEffect(() => {
    fnRef.current = fn;
    fullRef.current = full;
  });

  // Applies one load's answer to the account and key it was made for, unless a newer load or an unmount came first.
  const settle = useCallback(async (mine: number) => {
    const of = fullRef.current;
    try {
      const d = await fnRef.current();
      if (mine !== gen.current) return;
      setHeld((h) => (h.full === of ? { full: of, data: d } : h));
      setNotServed(false);
      setError(null);
    } catch (e) {
      if (mine !== gen.current) return;
      if (isNotServed(e)) setNotServed(true);
      else setError(sayError(e));
    } finally {
      if (mine === gen.current) setLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    await settle(++gen.current);
  }, [settle]);

  useEffect(() => {
    if (!enabled) return;
    void settle(++gen.current);
    const g = gen;
    return () => {
      g.current++;
    };
  }, [full, enabled, settle]);

  // Fresh again when the screen is shown again (not on the first showing: the effect above loads).
  const focused = useRef(false);
  const onFocus = !!opts.onFocus;
  useFocusEffect(
    useCallback(() => {
      if (!onFocus || !enabled) return;
      if (!focused.current) {
        focused.current = true;
        return;
      }
      void settle(++gen.current);
    }, [onFocus, enabled, settle]),
  );

  const setData = useCallback((f: (d: T | null) => T | null) => setHeld((h) => (h.full === full ? { full, data: f(h.data) } : h)), [full]);
  return { data: held.data, loading: enabled && loading, error, notServed, reload, setData };
}
