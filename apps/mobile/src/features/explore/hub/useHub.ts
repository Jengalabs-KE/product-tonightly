import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession, useShell } from "@/src/shell/Shell";

/** Who is asking: the account ID, or "out". Part of every personal list's key. */
export function useWho(): string {
  const s = useSession();
  return s.status === "signedIn" ? s.user.id : s.status;
}
import { makeHubCaller } from "./call";
import { useRefresh } from "./refresh";
import type { HubSource } from "./feeds";

const sources = new WeakMap<object, HubSource>();

/** The hub's API access: the contracts client plus the caller for routes not in contracts yet. */
export function useHubSource(): HubSource {
  const shell = useShell();
  return useMemo(() => {
    // One per session store, so "this route is missing" is learned once, not per screen.
    let source = sources.get(shell.session);
    if (!source) {
      source = { api: shell.api, hub: makeHubCaller({ session: shell.session, deviceId: shell.deviceId }), missing: new Set() };
      sources.set(shell.session, source);
    }
    return source;
  }, [shell.api, shell.deviceId, shell.session]);
}

export type Async<T> =
  | { status: "loading"; data?: T }
  | { status: "ready"; data: T }
  | { status: "error"; error: unknown; data?: T };

type Held<T> = { key: string | null; tick: number; s: Async<T>; refreshError?: unknown };

/**
 * Runs `load` whenever `key` changes (null: not yet, stays loading). Data belongs to its key: while
 * a new key loads, nothing from the old one is shown (a list for Westlands never sits under a
 * "Kilimani" chip), and answers for an old key are dropped. `load` may read the latest props.
 *
 * Under a `RefreshProvider`, a pull loads again in place: what is on screen stays until the new answer
 * arrives, and if the new load fails the old data stays with `refreshError` set (the screen says so).
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>): Async<T> & { reload: () => void; refreshError?: unknown } {
  const pull = useRefresh();
  const epoch = pull?.epoch ?? 0;
  const [held, setHeld] = useState<Held<T>>({ key: null, tick: -1, s: { status: "loading" } });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  const heldRef = useRef(held);
  const seenEpoch = useRef(epoch);
  useEffect(() => {
    loadRef.current = load;
    heldRef.current = held;
  });
  const begin = pull?.begin;
  const end = pull?.end;
  useEffect(() => {
    // A loader that mounts after a pull has nothing to refresh: it just loads.
    const isPull = epoch !== seenEpoch.current;
    seenEpoch.current = epoch;
    if (key === null) return;
    const h = heldRef.current;
    const keep = isPull && h.key === key && h.tick === tick && h.s.status === "ready";
    let live = true;
    let counted = isPull;
    if (counted) begin?.();
    const done = () => {
      if (counted) end?.();
      counted = false;
    };
    loadRef.current().then(
      (data) => {
        if (live) setHeld({ key, tick, s: { status: "ready", data } });
        done();
      },
      (error: unknown) => {
        if (live) setHeld(keep ? (cur) => ({ ...cur, refreshError: error }) : { key, tick, s: { status: "error", error } });
        done();
      },
    );
    return () => {
      live = false;
      done();
    };
  }, [key, tick, epoch, begin, end]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const mine = held.key === key && held.tick === tick;
  const s: Async<T> = mine ? held.s : { status: "loading" };
  return { ...s, reload, refreshError: mine ? held.refreshError : undefined };
}
