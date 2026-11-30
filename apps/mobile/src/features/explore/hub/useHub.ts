import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession, useShell } from "@/src/shell/Shell";

/** Who is asking: the account ID, or "out". Part of every personal list's key. */
export function useWho(): string {
  const s = useSession();
  return s.status === "signedIn" ? s.user.id : s.status;
}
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
 * Runs `load` whenever `key` changes (null: not yet, stays loading). Data belongs to its key: while
 * a new key loads, nothing from the old one is shown (a list for Westlands never sits under a
 * "Kilimani" chip), and answers for an old key are dropped. `load` may read the latest props.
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
      (error: unknown) => live && setHeld({ key, tick, s: { status: "error", error } }),
    );
    return () => void (live = false);
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const s: Async<T> = held.key === key && held.tick === tick ? held.s : { status: "loading" };
  return { ...s, reload };
}
