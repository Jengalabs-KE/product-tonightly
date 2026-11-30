import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShell } from "@/src/shell/Shell";
import { makeHubCaller } from "./call";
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

type Held<T> = { key: string | null; tick: number; s: Async<T> };

/**
 * Runs `load` whenever `key` changes (null: not yet, stays loading). Keeps the last data while a
 * new key loads, and drops answers for an old key (typing in search). `load` may read the latest
 * props: it is called once per key.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>): Async<T> & { reload: () => void } {
  const [held, setHeld] = useState<Held<T>>({ key: null, tick: -1, s: { status: "loading" } });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    if (key === null) return;
    let live = true;
    loadRef.current().then(
      (data) => live && setHeld({ key, tick, s: { status: "ready", data } }),
      (error: unknown) => live && setHeld((h) => ({ key, tick, s: { status: "error", error, data: h.s.data } })),
    );
    return () => void (live = false);
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const s: Async<T> = held.key === key && held.tick === tick ? held.s : { status: "loading", data: held.s.data };
  return { ...s, reload };
}
