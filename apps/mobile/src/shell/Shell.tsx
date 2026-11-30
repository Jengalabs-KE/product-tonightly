import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { makeAnalytics } from "./analytics";
import { makeClient, sessionClient } from "./api";
import { PLATFORM } from "./config";
import { deviceId as loadDeviceId } from "./device";
import { kv as defaultKv, type Kv } from "./kv";
import { makePrefs, type Prefs } from "./prefs";
import { SessionStore, type SessionState } from "./session";

export interface ShellDeps {
  api: Client;
  session: SessionStore;
  analytics: Analytics;
  prefs: Prefs;
  kv: Kv;
  deviceId: string;
}

const Ctx = createContext<ShellDeps | null>(null);

/** Builds the app's services: device ID, session (restored from the keychain), API client, analytics. */
export async function bootShell(opts: { kv?: Kv; fetch?: typeof fetch; baseUrl?: string } = {}): Promise<ShellDeps> {
  const kv = opts.kv ?? defaultKv;
  const id = await loadDeviceId(kv);
  const clientDeps = { deviceId: id, fetch: opts.fetch, baseUrl: opts.baseUrl };
  const session = new SessionStore({ kv, deviceId: id, platform: PLATFORM, makeClient: (t) => makeClient(t, clientDeps) });
  await session.restore();
  const api = sessionClient(session, clientDeps);
  const analytics = makeAnalytics(() => session.getAccessToken());
  analytics.newSession();
  return { api, session, analytics, prefs: makePrefs(kv), kv, deviceId: id };
}

/** Provides the services. Renders nothing until they are ready (the splash screen stays up). */
export function ShellProvider({ children, deps: given, onReady }: { children: ReactNode; deps?: ShellDeps; onReady?: () => void }) {
  const [deps, setDeps] = useState<ShellDeps | null>(given ?? null);
  useEffect(() => {
    if (deps) return;
    let live = true;
    void bootShell().then((d) => {
      if (live) setDeps(d);
    });
    return () => {
      live = false;
    };
  }, [deps]);
  useEffect(() => {
    if (!deps) return;
    deps.analytics.track("app_opened", { cold_start: true });
    onReady?.();
    // Once per boot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps]);
  if (!deps) return null;
  return <Ctx.Provider value={deps}>{children}</Ctx.Provider>;
}

export function useShell(): ShellDeps {
  const d = useContext(Ctx);
  if (!d) throw new Error("useShell outside ShellProvider");
  return d;
}

export const useApi = (): Client => useShell().api;
export const useAnalytics = (): Analytics => useShell().analytics;

export function useSession(): SessionState {
  const { session } = useShell();
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
