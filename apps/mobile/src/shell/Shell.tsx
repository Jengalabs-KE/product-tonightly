import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppState } from "react-native";
import { makeAnalytics } from "./analytics";
import { ErrorScreen } from "./ErrorBoundary";
import { accountClient, makeClient, sessionClient } from "./api";
import { PLATFORM } from "./config";
import { deviceId as loadDeviceId } from "./device";
import { forgetPreviousInstall } from "./freshInstall";
import { kv as defaultKv, memoryKv, type Kv } from "./kv";
import { startHomeSafeRetries } from "@/src/features/night/data/homeSafeTell";
import { phoneDevice } from "@/src/features/night/data/device";
import { takeAwayDone } from "@/src/features/night/data/homeAlerts";
import { dropNotTold, keepNotTold, loadNotTold, settleNotTold, takeBackNotTold } from "@/src/features/night/data/notTold";
import { noteSignIn, sendTerms } from "@/src/features/onboarding/terms";
import { LeavingKv } from "./leaving";
import { clearAlerts } from "./notifications";
import { phoneData } from "./phoneKeys";
import { makePrefs, type Prefs } from "./prefs";
import { dropPush, settlePush, stopPush } from "./push";
import { SessionStore, signedInAs, type SessionState } from "./session";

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
  // Every screen reads and writes through this, so nothing of an account that left is shown or kept again.
  const kv = LeavingKv.of(opts.kv ?? defaultKv, phoneData);
  // Only on the phone's own store: a stand-in on memory has nothing left over from before.
  if (!opts.kv) await forgetPreviousInstall(kv);
  const prefs = makePrefs(kv);
  const id = await loadDeviceId(kv);
  await loadNotTold(kv);
  const clientDeps = { deviceId: id, fetch: opts.fetch, baseUrl: opts.baseUrl };
  let analytics: Analytics | null = null;
  const session = new SessionStore({
    kv,
    deviceId: id,
    platform: PLATFORM,
    makeClient: (t) => makeClient(t, clientDeps),
    // Marked before the app sees the sign-in, so a kill right after it still resumes onboarding.
    onSignedIn: async (s, isNew) => {
      await noteSignIn(kv, s);
      await takeBackNotTold(kv, s.user.id);
      await prefs.markFirstOpenSeen();
      // No name: sign-up was left at the name step, so the rest of it is still to come.
      if (isNew || !s.user.firstName) await prefs.setOnboardingPending(s.user.id);
      analytics?.newSession();
    },
    // Under the account's own session, before it ends: its events leave, and the API forgets this phone's push address.
    beforeSignOut: async () => {
      const id = session.accountId();
      await Promise.allSettled([analytics?.flush(), id ? dropPush(api, kv, id) : undefined]);
    },
    clearAlerts,
    stopPush: () => stopPush(kv),
    // Not their choice: an "I'm home" still waiting is kept for them, and they are told.
    onLeaving: (userId, how, kept) => (how === "ended" ? keepNotTold(kept, userId) : dropNotTold(kept, userId)),
    // What the phone kept for the account is cleared by the session store itself.
    onSignedOut: async () => {
      // What could not be sent under this account is dropped: it would go out under whoever signs in next.
      analytics?.discard();
      analytics?.newSession();
    },
  });
  await session.restore();
  const here = session.accountId();
  if (here) await settleNotTold(kv, here);
  // Not waited for: the phone may answer late or never.
  if (here) void takeAwayDone(kv, phoneDevice, here).catch(() => undefined);
  const api = sessionClient(session, clientDeps);
  // An "I'm home" still waiting goes out whatever screen is open: from here on, and after every sign-in.
  const sendWaiting = () => {
    const st = session.getState();
    if (st.status === "signedIn") startHomeSafeRetries(api, kv, st.user.id, signedInAs(session, st.user.id));
  };
  // Plan alerts come to this phone for whoever is signed in, and to nobody else: at app start, and after every sign-in.
  let pushFor: string | null | undefined;
  const settle = () => {
    const st = session.getState();
    const id = st.status === "signedIn" ? st.user.id : null;
    if (id === pushFor) return;
    // A sign-out stops the pushes itself.
    if (id !== null || pushFor === undefined) void settlePush(api, kv, id);
    pushFor = id;
  };
  // A terms answer the API has not taken yet goes again: at app start, and whenever the app comes to the front.
  const sendWaitingTerms = () => {
    const st = session.getState();
    if (st.status === "signedIn" && !st.user.deleteAt) void sendTerms(accountClient(session, api, st.user.id), kv, st.user.id);
  };
  AppState.addEventListener("change", (s) => {
    if (s === "active") sendWaitingTerms();
  });
  sendWaitingTerms();
  session.subscribe(sendWaiting);
  session.subscribe(settle);
  sendWaiting();
  settle();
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

const noSession = () => () => undefined;

/**
 * Does the person signed in say they are under 18? Lists that can hold places and events load again when it changes,
 * so an 18+ place already on screen goes at once. False with no shell (screens on fixtures).
 */
export function useSaidUnder18(): boolean {
  const session = useContext(Ctx)?.session;
  const read = () => {
    const s = session?.getState();
    return s?.status === "signedIn" && s.user.saidUnder18 === true;
  };
  return useSyncExternalStore(session?.subscribe ?? noSession, read, read);
}

/** What a failed load never touches: it only reads. */
export const SAFE = "Your votes and plans are safe.";

/**
 * `SAFE`, only for the person it is so for: signed in, with an account that does not wait to be deleted. Nobody else
 * has votes and plans that stay. Undefined on pages with no shell, where nobody is known.
 */
export function useSafeLine(): string | undefined {
  const session = useContext(Ctx)?.session;
  const read = () => {
    const s = session?.getState();
    return s?.status === "signedIn" && !s.user.deleteAt ? SAFE : undefined;
  };
  return useSyncExternalStore(session?.subscribe ?? noSession, read, read);
}

export function useSession(): SessionState {
  const { session } = useShell();
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
