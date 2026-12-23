"use client";
// The signed-in session in the browser, and the contract client that uses it.
//
// The browser talks to the API directly (CORS is open to our origins). Sign-in and refresh are not
// proxied through this web server: the API counts signed-out calls per IP, so a proxy would put
// every visitor in one bucket. The session lives in localStorage so it survives a reload and every
// tab shares it; refresh tokens are single-use, so tabs take turns through a browser lock.
// Follow-up (STATUS.md): move the refresh token into an httpOnly cookie once the API trusts our proxy.
import { ApiCallError, type Client, type ResponseOf } from "@tonightly/contracts";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { guestClient } from "../../../app/(guest)/_lib/guest/client";
import { clearLinkPlans, readLinkPlans } from "../../../app/(guest)/_lib/linkPlans";
import { clearKeptPlans } from "../kept/keptList";
import { API_URL } from "../lib/config";
import { createLazyClient } from "../lib/lazy-client";
import { browserStore, clearBrowserSaves } from "./browserKept";

type Session = ResponseOf<"otpVerify">;
export type Me = Session["user"];

const KEY = "tn.session.v1";
const DEVICE_KEY = "tn.device.v1";

type Stored = Pick<Session, "accessToken" | "refreshToken" | "expiresAt" | "sessionEndsAt" | "user">;

/** A session ended, however it did: the next person at this browser must not get what this one opened, kept or saved. */
function forgetBrowser() {
  // And not be the same guest on those links. If one cannot be reached, its list entry still goes.
  for (const p of readLinkPlans()) void guestClient.forget(p.code).catch(() => {});
  clearKeptPlans(browserStore());
  clearBrowserSaves(browserStore());
  clearLinkPlans();
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s.refreshToken || !s.user?.id) return null;
    if (Date.parse(s.sessionEndsAt) < Date.now()) {
      localStorage.removeItem(KEY);
      forgetBrowser();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function write(s: Stored | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or storage off: the session lasts until its access token expires.
  }
}

/** One id per browser, so the API can apply its per-device limits. A new one after each sign-out,
 * so two people who share a computer are not linked by it. */
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web-${crypto.randomUUID()}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "web-unknown-device";
  }
}

/** Runs fn while holding a lock shared by every tab (falls back to no lock in old browsers). */
async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return fn();
  return locks.request("tn-session-refresh", fn) as Promise<T>;
}

export type SessionState =
  | { status: "loading"; me: null }
  | { status: "signed-out"; me: null }
  | { status: "signed-in"; me: Me };

type Ctx = {
  state: SessionState;
  api: Client;
  /** The current access token (refreshed when near its end), for calls the shared client cannot make yet. */
  getToken: () => Promise<string | null>;
  /** After a successful otpVerify. */
  signedIn: (s: Session) => void;
  signOut: () => Promise<void>;
  /** Replace the cached account after an update. */
  setMe: (me: Me) => void;
};

const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", me: null });
  const current = useRef<Stored | null>(null);
  const inflight = useRef<Promise<Stored | null> | null>(null);

  const adopt = useCallback((s: Stored | null) => {
    current.current = s;
    setState(s ? { status: "signed-in", me: s.user } : { status: "signed-out", me: null });
  }, []);

  // A bare client for the refresh call itself (no token, no retry loop).
  const bare = useMemo(() => createLazyClient({ baseUrl: API_URL, headers: typeof window === "undefined" ? {} : { "x-device-id": deviceId() } }), []);

  /** `refused`: the access token the API just refused, so its end time says nothing. */
  const refresh = useCallback(async (refused?: string): Promise<Stored | null> => {
    if (inflight.current) return inflight.current;
    const run = withLock(async () => {
      // Another tab may have refreshed while we waited for the lock.
      const latest = read();
      if (!latest) return null;
      if (refused ? latest.accessToken !== refused : Date.parse(latest.expiresAt) - Date.now() > 60_000) return latest;
      try {
        const s = await bare.call("refresh", { body: { refreshToken: latest.refreshToken } });
        const next: Stored = { accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, sessionEndsAt: s.sessionEndsAt, user: s.user };
        write(next);
        return next;
      } catch (e) {
        // Another tab (or a lost answer) may have just rotated the token: the API answers "conflict"
        // inside its grace window. Wait a beat and take whatever is stored now.
        if (e instanceof ApiCallError && e.code === "conflict") {
          await new Promise((r) => setTimeout(r, 1200));
          const now = read();
          if (now && now.refreshToken !== latest.refreshToken) return now;
          return latest;
        }
        // Only our API refusing the token ends the session (the phone's rule, shell/session.ts): 401, or bad_request for
        // a malformed one. Anything else, a proxy's page ("unavailable") included, keeps it, to try again later.
        const refused = e instanceof ApiCallError && ((e.status === 401 && e.code !== "unavailable") || e.code === "bad_request");
        if (!refused) return latest;
        // Only sign out if nobody has stored a newer session meanwhile.
        const now = read();
        if (now && now.refreshToken !== latest.refreshToken) return now;
        write(null);
        forgetBrowser();
        return null;
      }
    }).finally(() => {
      inflight.current = null;
    });
    inflight.current = run;
    const s = await run;
    adopt(s);
    return s;
  }, [adopt, bare]);

  const getToken = useCallback(async (): Promise<string | null> => {
    let s = current.current ?? read();
    if (!s) return null;
    if (Date.parse(s.expiresAt) - Date.now() < 60_000) s = await refresh();
    return s?.accessToken ?? null;
  }, [refresh]);

  // getToken reads refs when a call is made, never during render.
  const api = useMemo(
    (): Client => {
      // eslint-disable-next-line react-hooks/refs
      const c = createLazyClient({
        baseUrl: API_URL,
        getToken,
        headers: typeof window === "undefined" ? {} : { "x-device-id": deviceId() },
        validate: process.env.NODE_ENV !== "production",
      });
      return {
        call: (name, req) =>
          c.call(name, req).catch((e: unknown) => {
            // The session was ended elsewhere (staff, another phone, a cancelled invite code): the refresh is refused
            // too, so this browser signs out now and not when the token runs out.
            const token = current.current?.accessToken;
            if (e instanceof ApiCallError && e.code === "session_ended" && token) void refresh(token);
            throw e;
          }),
      };
    },
    [getToken, refresh],
  );

  useEffect(() => {
    // The session lives in localStorage, which only exists in the browser: read it after mount
    // so the server and first client render agree ("loading").
    const s = read();
    if (!s) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      adopt(null);
      return;
    }
    adopt(s);
    if (Date.parse(s.expiresAt) - Date.now() < 60_000) void refresh();
    // Other tabs signing in, refreshing or out.
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) adopt(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [adopt, refresh]);

  // Keep the access token fresh while the page is open.
  useEffect(() => {
    if (state.status !== "signed-in") return;
    const t = setInterval(() => {
      const s = current.current;
      if (s && Date.parse(s.expiresAt) - Date.now() < 90_000) void refresh();
    }, 30_000);
    return () => clearInterval(t);
  }, [state.status, refresh]);

  const signedIn = useCallback(
    (s: Session) => {
      const next: Stored = { accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, sessionEndsAt: s.sessionEndsAt, user: s.user };
      write(next);
      adopt(next);
    },
    [adopt],
  );

  const signOut = useCallback(async () => {
    try {
      if (current.current) await api.call("signOut");
    } catch {
      // Signed out here either way; the API ends the session when the token expires.
    }
    write(null);
    try {
      localStorage.removeItem(DEVICE_KEY);
    } catch {
      // storage off: nothing stored
    }
    forgetBrowser();
    adopt(null);
  }, [adopt, api]);

  const setMe = useCallback(
    (me: Me) => {
      const s = current.current;
      if (!s) return;
      const next = { ...s, user: me };
      write(next);
      adopt(next);
    },
    [adopt],
  );

  const value = useMemo(() => ({ state, api, getToken, signedIn, signOut, setMe }), [state, api, getToken, signedIn, signOut, setMe]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("useSession outside SessionProvider");
  return c;
}

/** Plain-English message for an API error, safe to show. */
export function errorText(e: unknown): string {
  if (e instanceof ApiCallError) {
    if (e.code === "network") return "We can't reach Plansy right now. Check your connection and try again.";
    if (e.code === "rate_limited") return e.retryAfterSeconds ? `${e.message} Try again in ${Math.ceil(e.retryAfterSeconds / 60)} min.` : e.message;
    return e.message;
  }
  return "That didn't work on our side. Try again in a moment.";
}
