import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShell } from "@/src/shell/Shell";
import { makeHubCaller } from "./call";
import type { HubSource } from "./feeds";

let shared: { key: unknown; source: HubSource } | null = null;

/** The hub's API access: the contracts client plus the caller for routes not in contracts yet. */
export function useHubSource(): HubSource {
  const shell = useShell();
  return useMemo(() => {
    // One per shell, so "this route is missing" is learned once per session, not per screen.
    if (shared?.key === shell.session) return shared.source;
    const source: HubSource = { api: shell.api, hub: makeHubCaller({ session: shell.session, deviceId: shell.deviceId }), missing: new Set() };
    shared = { key: shell.session, source };
    return source;
  }, [shell.api, shell.deviceId, shell.session]);
}

export type Async<T> =
  | { status: "loading"; data?: T }
  | { status: "ready"; data: T }
  | { status: "error"; error: unknown; data?: T };

/**
 * Runs `load` when `deps` change, keeps the last data while reloading, and ignores answers that
 * arrive after a newer request (typing in search).
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): Async<T> & { reload: () => void } {
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  useEffect(() => {
    const my = ++seq.current;
    setState((s) => ({ status: "loading", data: s.data }));
    run().then(
      (data) => my === seq.current && setState({ status: "ready", data }),
      (error: unknown) => my === seq.current && setState((s) => ({ status: "error", error, data: s.data })),
    );
  }, [run, tick]);
  useEffect(() => () => void (seq.current = -1), []);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
