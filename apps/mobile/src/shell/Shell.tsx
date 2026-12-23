import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { accountKv } from "./accountKv";
import { makeAnalytics } from "./analytics";
import { ErrorScreen } from "./ErrorBoundary";
import { makeClient, sessionClient } from "./api";
import { PLATFORM } from "./config";
import { deviceId as loadDeviceId } from "./device";
import { kv as defaultKv, memoryKv, type Kv } from "./kv";
import { forgetLostHomeSafe } from "@/src/features/night/data/homeSafeTell";
import { writePhoneSaves } from "@/src/features/onboarding/phoneKept";
import { clearPhonePlans } from "@/src/features/onboarding/phonePlans";
import { forgetAccount, makePrefs, type Prefs } from "./prefs";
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
  const kv = accountKv(opts.kv ?? defaultKv);
  const prefs = makePrefs(kv);
  const id = await loadDeviceId(kv);
  const clientDeps = { deviceId: id, fetch: opts.fetch, baseUrl: opts.baseUrl };
  let analytics: Analytics | null = null;
  const session = new SessionStore({
    kv,
    deviceId: id,
    platform: PLATFORM,
    makeClient: (t) => makeClient(t, clientDeps),
    // Marked before the app sees the sign-in, so a kill right after it still resumes onboarding.
    onSignedIn: async (s, isNew) => {
      kv.open(s.user.id);
      forgetLostHomeSafe();
      await prefs.markFirstOpenSeen();
      // No name: sign-up was left at the name step, so the rest of it is still to come.
      if (isNew || !s.user.firstName) await prefs.setOnboardingPending(s.user.id);
      analytics?.newSession();
    },
    // Events of this account leave under its own session, before it ends.
    beforeSignOut: async () => analytics?.flush(),
    onSignedOut: async (userId) => {
      await kv.close(userId);
      await forgetAccount(kv, userId);
      // Anything still kept from before the account must not move into the next one that signs in here.
      await clearPhonePlans(kv);
      await writePhoneSaves(kv, []);
      analytics?.newSession();
    },
  });
  await session.restore();
  const api = sessionClient(session, clientDeps);
  analytics = makeAnalytics(() => session.getAccessToken());
  analytics.newSession();
  return { api, session, analytics, prefs, kv, deviceId: id };
}

/**
 * Provides the services. Renders nothing until they are ready (the splash screen stays up). If they cannot start even
 * on memory, it says so (`onFailed`, so the splash still goes) and shows the error screen with Try again.
 */
export function ShellProvider({ children, deps: given, onReady, onFailed, boot = bootShell }: {
  children: ReactNode;
  deps?: ShellDeps;
  onReady?: () => void;
  onFailed?: () => void;
  /** For tests: how the services start. */
  boot?: typeof bootShell;
}) {
  const [deps, setDeps] = useState<ShellDeps | null>(given ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (deps) return;
    let live = true;
    // If the keychain itself fails, start signed out on memory rather than hang on the splash screen.
    void boot()
      .catch(() => boot({ kv: memoryKv() }))
      .then(
        (d) => {
          if (live) setDeps(d);
        },
        () => {
          if (!live) return;
          setFailed(true);
          onFailed?.();
        },
      );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, attempt]);
  useEffect(() => {
    if (!deps) return;
    deps.analytics.track("app_opened", { cold_start: true });
    onReady?.();
    // Once per boot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps]);
  if (!deps) {
    if (!failed) return null;
    return (
      <ErrorScreen
        onTryAgain={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
        onToday={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  return <Ctx.Provider value={deps}>{children}</Ctx.Provider>;
}

export function useShell(): ShellDeps {
  const d = useContext(Ctx);
  if (!d) throw new Error("useShell outside ShellProvider");
  return d;
}

/** The shell when there is one, else null: for screens that also run on fixtures with no shell (the v3 Explore). */
export function useShellIfAny(): ShellDeps | null {
  return useContext(Ctx);
}

export const useApi = (): Client => useShell().api;
export const useAnalytics = (): Analytics => useShell().analytics;

export function useSession(): SessionState {
  const { session } = useShell();
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
