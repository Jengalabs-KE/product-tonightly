"use client";
/**
 * The venue page's signed-in session and the two callers that use it: `api` (the shared contract
 * client) and `venue` (the venue routes in routes.ts).
 *
 * Its own session, apart from the consumer web's, because the consumer provider does not share its
 * token getter (request to B18 in the README). Refresh tokens work once: tabs take turns through a
 * browser lock, and the newest token is always the one stored.
 */
import { ApiCallError, type Client, type ResponseOf } from "@tonightly/contracts";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createLazyClient } from "@/src/consumer/lib/lazy-client";
import { createVenueCaller, type VenueCaller } from "./client";
import { apiBase, MOCK_BASE } from "./config";
import { clearDrafts } from "./draft";
import { AccountChanged } from "./errors";

type Session = ResponseOf<"otpVerify">;
export type Me = Session["user"];
type Stored = Pick<Session, "accessToken" | "refreshToken" | "expiresAt" | "sessionEndsAt" | "user">;

export const SESSION_KEY = "tn.venue.session.v1";
const DEVICE_KEY = "tn.venue.device.v1";

export function readStored(now = Date.now()): Stored | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s.refreshToken || !s.user?.id) return null;
    if (Date.parse(s.sessionEndsAt) < now) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function writeStored(s: Stored | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage off: the session lasts until the access token runs out.
  }
}

/** One id per browser for the API's per-device limits; a new one after sign-out. None when the browser cannot
 * keep one: nothing is sent then, and the API counts the address (see the consumer SessionProvider). */
export function deviceId(): string | undefined {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web-venue-${crypto.randomUUID()}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request("tn-venue-refresh", fn) as Promise<T>) : fn();
}

export type SessionState = { status: "loading"; me: null } | { status: "signed-out"; me: null } | { status: "signed-in"; me: Me };

type Ctx = {
  state: SessionState;
  api: Client;
  venue: VenueCaller;
  mockOn: boolean;
  /** False: the API runs without WhatsApp, so nothing about claims or WhatsApp is shown. */
  claimsOpen: boolean;
  signedIn: (s: Session) => void;
  signOut: () => Promise<void>;
  /** Drops the public place page's cached reads after a change. False when that did not work. */
  refreshPublicPage: (placeId: string) => Promise<boolean>;
};

const SessionCtx = createContext<Ctx | null>(null);

const toStored = (s: Session | Stored): Stored => ({ accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, sessionEndsAt: s.sessionEndsAt, user: s.user });

export function VenueSessionProvider({ children, mockOn, claimsOpen }: { children: ReactNode; mockOn: boolean; claimsOpen: boolean }) {
  const [state, setState] = useState<SessionState>({ status: "loading", me: null });
  const current = useRef<Stored | null>(null);
  const inflight = useRef<Promise<Stored | null> | null>(null);
  const userId = state.me?.id;

  const adopt = useCallback((s: Stored | null) => {
    current.current = s;
    setState(s ? { status: "signed-in", me: s.user } : { status: "signed-out", me: null });
  }, []);

  // The device id is read on every call, so a new one after sign-out applies at once.
  const withDevice = useCallback<typeof fetch>(
    (input, init) => {
      const id = typeof window === "undefined" ? undefined : deviceId();
      return fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...(id ? { "x-device-id": id } : {}) } });
    },
    [],
  );
  const bare = useMemo(() => createLazyClient({ baseUrl: apiBase(), fetch: withDevice }), [withDevice]);

  /**
   * Swaps the refresh token for a new session. `refused`: the access token the API just refused;
   * then the local clock is not trusted, and only a newer token from another tab is taken as is.
   */
  const refresh = useCallback(async (refused?: string): Promise<Stored | null> => {
    if (inflight.current) return inflight.current;
    const run = withLock(async () => {
      const latest = readStored();
      if (!latest) return null;
      // Another tab refreshed while this one waited for the lock.
      if (refused ? latest.accessToken !== refused : Date.parse(latest.expiresAt) - Date.now() > 60_000) return latest;
      try {
        const next = toStored(await bare.call("refresh", { body: { refreshToken: latest.refreshToken } }));
        // Signed out, or someone else signed in, while this was on its way: what is stored now stands.
        const now = readStored();
        if (now?.refreshToken !== latest.refreshToken) return now;
        writeStored(next);
        return next;
      } catch (e) {
        if (e instanceof ApiCallError && (e.code === "network" || e.status >= 500 || e.code === "rate_limited")) return readStored();
        if (e instanceof ApiCallError && e.code === "conflict") {
          await new Promise((r) => setTimeout(r, 1200));
          return readStored();
        }
        const now = readStored();
        if (now && now.refreshToken !== latest.refreshToken) return now;
        writeStored(null);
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

  const fresh = useCallback(async (): Promise<Stored | null> => {
    const s = current.current ?? readStored();
    return s && Date.parse(s.expiresAt) - Date.now() < 60_000 ? refresh() : s;
  }, [refresh]);

  // A refused token gets one refresh and one retry; then the page goes back to sign-in. Every try belongs
  // to the account the page was drawn for, so the calls of one claim do too: once that account is no
  // longer the one signed in, nothing more is sent. A page drawn signed out sends as before.
  const retrying = useCallback(
    <T,>(run: (token: () => Promise<string | null>) => Promise<T>): Promise<T> => {
      // The session this call went out with. By the time it is refused, a newer one may be in place.
      let sent = null as Stored | null;
      return run(async () => {
        sent = await fresh();
        if (userId && sent?.user.id !== userId) throw new AccountChanged();
        return sent?.accessToken ?? null;
      }).catch(async (e: unknown) => {
        if (!(e instanceof ApiCallError) || e instanceof AccountChanged || e.status !== 401 || !sent) throw e;
        const { accessToken: refused, user } = sent;
        if (current.current?.user.id !== user.id) throw new AccountChanged();
        const s = await refresh(refused);
        if (s?.user.id !== user.id) throw new AccountChanged();
        // No new token (offline, or the API is down): keep the session and show the error.
        if (s.accessToken === refused) throw e;
        try {
          return await run(async () => {
            const again = await fresh();
            if (again?.user.id !== user.id) throw new AccountChanged();
            return again.accessToken;
          });
        } catch (e2) {
          const now = readStored() ?? current.current;
          if (e2 instanceof ApiCallError && e2.status === 401 && now?.user.id === user.id) {
            writeStored(null);
            adopt(null);
            throw new AccountChanged();
          }
          throw e2;
        }
      });
    },
    [adopt, fresh, refresh, userId],
  );

  // The token is read from refs when a call is made, never during render (same as the consumer provider).
  // A client per call, so each call knows which token it sent; the contracts load once all the same.
  const api = useMemo<Client>(
    () => ({ call: (name, req) => retrying((token) => createLazyClient({ baseUrl: apiBase(), getToken: token, fetch: withDevice, validate: process.env.NODE_ENV !== "production" }).call(name, req)) }),
    [withDevice, retrying],
  );

  const venue = useMemo<VenueCaller>(() => {
    const f: typeof fetch = (input, init) => withDevice(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) });
    return (name, req) => retrying((token) => createVenueCaller({ baseUrl: apiBase(), mockBase: MOCK_BASE, mockOn, getToken: token, fetch: f })(name, req));
  }, [withDevice, mockOn, retrying]);

  useEffect(() => {
    const s = readStored();
    // localStorage exists only in the browser: read it after mount so server and client agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    adopt(s);
    if (s && Date.parse(s.expiresAt) - Date.now() < 60_000) void refresh();
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) adopt(readStored());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [adopt, refresh]);

  useEffect(() => {
    if (state.status !== "signed-in") return;
    const t = setInterval(() => {
      const s = current.current;
      if (s && Date.parse(s.expiresAt) - Date.now() < 90_000) void refresh();
    }, 30_000);
    return () => clearInterval(t);
  }, [state.status, refresh]);

  // An unsent claim stays in the tab only for the person signed in. Whatever ended the session (signing
  // out here or in another tab, or a refused renewal), it is cleared once their pages are gone, so
  // nothing on screen can write it again.
  useEffect(() => {
    if (state.status !== "loading") clearDrafts(userId);
  }, [state.status, userId]);

  const signedIn = useCallback(
    (s: Session) => {
      const next = toStored(s);
      writeStored(next);
      adopt(next);
    },
    [adopt],
  );

  const signOut = useCallback(async () => {
    try {
      if (current.current) await api.call("signOut");
    } catch {
      // Signed out here either way.
    }
    writeStored(null);
    try {
      localStorage.removeItem(DEVICE_KEY);
    } catch {
      // nothing to clear
    }
    adopt(null);
  }, [adopt, api]);

  // This web app's own route, not the API: it holds the public page's cache.
  const refreshPublicPage = useCallback(
    (placeId: string): Promise<boolean> =>
      retrying(async (token) => {
        const t = await token();
        const res = await withDevice(`/api/places/${encodeURIComponent(placeId)}/refresh`, { method: "POST", headers: t ? { authorization: `Bearer ${t}` } : {}, signal: AbortSignal.timeout(15_000) });
        if (res.status === 401) throw new ApiCallError(401, "unauthorised", "Sign in again.");
        return res.ok;
      }).catch(() => false),
    [retrying, withDevice],
  );

  const value = useMemo<Ctx>(() => ({ state, api, venue, mockOn, claimsOpen, signedIn, signOut, refreshPublicPage }), [state, api, venue, mockOn, claimsOpen, signedIn, signOut, refreshPublicPage]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useVenueSession(): Ctx {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("useVenueSession outside VenueSessionProvider");
  return c;
}
