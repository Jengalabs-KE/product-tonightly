import { ApiCallError } from "@tonightly/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSaidUnder18, useSession } from "@/src/shell/Shell";
import { isNotServed } from "./caller";
import { forgetLoad, keepLoad, onRemoved, recallLoad, timesEmptied, timesRemoved } from "./memory";
import { sayError } from "./say";
import { forgetTapped } from "./tapped";

export interface Loaded<T> {
  data: T | null;
  /** A read is on its way and there is nothing to show yet. A reload keeps the old data on screen, so this stays false. */
  loading: boolean;
  /** A read is on its way, over old data or not: for a control that must wait for the newest answer. */
  reading: boolean;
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
  /**
   * Like `setData`, for what the server has just saved: a read that was already on its way may have been answered
   * before the save, so the change is put on its answer too. `f` must give the same result when run twice.
   */
  write: (f: (d: T) => T) => void;
}

/**
 * Loads once on mount and whenever `key`, the signed-in account or its "I'm under 18" answer changes, with a reload. Old data
 * is cleared at once on such a change (never one Crew's or one person's data under another's name),
 * and an answer that arrives after a newer load, or after the screen moved on, is dropped.
 * With `remember`, the last answer of each key is kept (memory.ts) and drawn at once while it is read again.
 * `fn` is given what is on screen, so a long list can be read again as far as it had been.
 * With `onFocus`, it loads again each time the screen comes back into view (after an edit or a post
 * on a screen pushed on top of it).
 * A 403 or a 404 takes away what is on screen too: it is gone, or no longer this person's to see. After a block or a
 * deleted Take, a remembered page that is not in view lets go of its rows at once and is read again when it comes back.
 */
export function useLoad<T>(fn: (shown: T | null) => Promise<T>, key: string, enabled = true, opts: { onFocus?: boolean; remember?: boolean } = {}): Loaded<T> {
  const session = useSession();
  const who = session.status === "signedIn" ? session.user.id : "-";
  const young = useSaidUnder18();
  // What a remembered answer is kept under, and `full`, which also says whether the load is on.
  const name = `${who}${young ? ":u18" : ""}:${key}`;
  const full = `${name}:${enabled ? 1 : 0}`;
  const kept = () => (opts.remember && enabled ? recallLoad<T>(name) : null);
  const [held, setHeld] = useState<{ full: string; data: T | null }>(() => ({ full, data: kept() }));
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [notServed, setNotServed] = useState(false);
  // A changed key resets the state during render, so old data is never shown under the new key.
  if (held.full !== full) {
    setHeld({ full, data: kept() });
    setError(null);
    setNotServed(false);
    setLoading(enabled);
  }
  const gen = useRef(0);
  /** The last removal that what is on screen was read after. */
  const removedRef = useRef(timesRemoved());
  const fnRef = useRef(fn);
  const shownRef = useRef(held.data);
  const fullRef = useRef(full);
  const nameRef = useRef(opts.remember ? name : null);
  useEffect(() => {
    fnRef.current = fn;
    shownRef.current = held.data;
    fullRef.current = full;
    nameRef.current = opts.remember ? name : null;
  });
  /** Saved changes to put on the answers of reads that were already on their way (`until`: the last of them). */
  const patches = useRef<Array<{ full: string; until: number; apply: (d: T) => T }>>([]);

  // Applies one load's answer to the account and key it was made for, unless a newer load or an unmount came first.
  const settle = useCallback(async (mine: number) => {
    const of = fullRef.current;
    const keepAs = nameRef.current;
    let emptied = timesEmptied();
    let removed = timesRemoved();
    try {
      let d: T = await fnRef.current(shownRef.current);
      // A block or a deleted Take meanwhile: the answer may be from before it, so it is asked for again.
      while (mine === gen.current && removed !== timesRemoved()) {
        emptied = timesEmptied();
        removed = timesRemoved();
        d = await fnRef.current(shownRef.current);
      }
      if (mine !== gen.current) return;
      patches.current = patches.current.filter((p) => p.until >= mine);
      for (const p of patches.current) if (p.full === of && d !== null) d = p.apply(d);
      // Emptied while this was on its way (a block, an unfollow): the answer may be from before it.
      if (keepAs && emptied === timesEmptied()) keepLoad(keepAs, d);
      removedRef.current = removed;
      setHeld((h) => (h.full === of ? { full: of, data: d } : h));
      setNotServed(false);
      setError(null);
    } catch (e) {
      if (mine !== gen.current) return;
      // Gone, or no longer yours to see: never draw the old copy again, on this page or the next. Only when our API
      // says so: the client gives "unavailable" or "internal" to an answer that is not one of its own.
      if (e instanceof ApiCallError && (e.status === 403 || e.status === 404) && e.code !== "unavailable" && e.code !== "internal") {
        if (keepAs) forgetLoad(keepAs);
        forgetTapped();
        setHeld((h) => (h.full === of ? { full: of, data: null } : h));
      }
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
  const inView = useRef(false);
  const dropped = useRef(false);
  const onFocus = !!opts.onFocus;
  const remember = !!opts.remember;
  const drop = useCallback(() => {
    removedRef.current = timesRemoved();
    dropped.current = true;
    gen.current++;
    setLoading(true);
    setError(null);
    setHeld((h) => ({ full: h.full, data: null }));
  }, []);
  useEffect(() => (remember ? onRemoved(() => { if (!inView.current) drop(); }) : undefined), [remember, drop]);
  useFocusEffect(
    useCallback(() => {
      inView.current = true;
      const away = () => { inView.current = false; };
      if (!enabled) return away;
      if (!focused.current) {
        focused.current = true;
        return away;
      }
      if (remember && removedRef.current !== timesRemoved()) drop();
      if (onFocus || dropped.current) {
        dropped.current = false;
        void settle(++gen.current);
      }
      return away;
    }, [onFocus, enabled, remember, settle, drop]),
  );

  const setData = useCallback((f: (d: T | null) => T | null) => setHeld((h) => {
    if (h.full !== full) return h;
    const data = f(h.data);
    if (remember) keepLoad(name, data);
    return { full, data };
  }), [full, name, remember]);
  const write = useCallback((f: (d: T) => T) => {
    patches.current.push({ full, until: gen.current, apply: f });
    const last = remember ? recallLoad<T>(name) : null;
    // Also when the page has gone: the next visit starts from what was saved.
    if (last !== null) keepLoad(name, f(last));
    setHeld((h) => (h.full === full && h.data !== null ? { full, data: f(h.data) } : h));
  }, [full, name, remember]);
  return { data: held.data, loading: enabled && loading && held.data === null, reading: enabled && loading, error, notServed, reload, setData, write };
}
