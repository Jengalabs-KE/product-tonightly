import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@/src/shell/api";
import { isNotServed } from "./client";

export interface Loaded<T> {
  data: T | null;
  loading: boolean;
  /** A sentence safe to show, or null. */
  error: string | null;
  /** The API has no such route yet: show "opens soon", not an error. */
  notServed: boolean;
  reload: () => Promise<void>;
  /** Change the shown data after a write (an optimistic update or the write's answer). */
  setData: (f: (d: T | null) => T | null) => void;
}

/**
 * Loads once on mount (and when `key` changes), with a reload. An answer that arrives after the
 * screen moved on, or after a newer load, is dropped.
 */
export function useLoad<T>(fn: () => Promise<T>, key: string, enabled = true): Loaded<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [notServed, setNotServed] = useState(false);
  const gen = useRef(0);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  // Applies one load's answer, unless a newer load or an unmount came first.
  const settle = useCallback(async (mine: number) => {
    try {
      const d = await fnRef.current();
      if (mine !== gen.current) return;
      setDataState(d);
      setNotServed(false);
      setError(null);
    } catch (e) {
      if (mine !== gen.current) return;
      if (isNotServed(e)) setNotServed(true);
      else setError(messageFor(e));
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
  }, [key, enabled, settle]);

  const setData = useCallback((f: (d: T | null) => T | null) => setDataState((d) => f(d)), []);
  return { data, loading: enabled && loading, error, notServed, reload, setData };
}
