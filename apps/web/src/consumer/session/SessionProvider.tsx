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
import { SIGN_OUT_MS, createLazyClient } from "../lib/lazy-client";
import { browserStore, clearBrowserSaves } from "./browserKept";
import { clearBrowser } from "./browserKeys";
import { sendUnsavedNo } from "./unsavedNo";

type Session = ResponseOf<"otpVerify">;
export type Me = Session["user"];

const KEY = "tn.session.v1";
const DEVICE_KEY = "tn.device.v1";
// Kept from the first look at a sign-in until the person chooses to sign out. So with nobody signed in, it means
// that the last sign-in ended by itself: ./ended.ts reads it. This file is on every page and the plan page has
// almost no room left, so the reading is not in here.
const HAD_KEY = "tn.had.v1";
export let hadSession = false; // the same, for a browser that blocks storage

type Stored = Pick<Session, "accessToken" | "refreshToken" | "expiresAt" | "sessionEndsAt" | "user">;

/** What is kept of a new sign-in: all but the two fields only the sign-in page needs. */
const toStored = ({ sessionId: _id, isNewAccount: _new, askTerms: _ask, ...s }: Session): Stored => s;

const msLeft = (s: Stored) => Date.parse(s.expiresAt) - Date.now();

/** A session ended, however it did: the next person at this browser must not get what this one opened, kept or saved.
 * `left`: it ended by itself, and the person did not sign out. */
function endSession(userId?: string, left?: boolean) {
  write(null);
  // And not be the same guest on those links. If one cannot be reached, its list entry still goes.
  for (const p of readLinkPlans()) void guestClient.forget(p.code).catch(() => {});
  clearKeptPlans(browserStore());
  clearBrowserSaves(browserStore());
  clearLinkPlans();
  put("tonightly.web.answers", null); // the usual spend and areas given at sign-up (SignIn.tsx)
  // Nor stay signed in on a plan link. Loaded only then: this file is on every page.
  const link = clearBrowser(userId, left);
  if (link) void import("../../../app/(guest)/_lib/api").then((m) => m.endLinkSession(link)).catch(() => {});
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s.refreshToken || !s.user?.id) return null;
    put(HAD_KEY, "1");
    if (Date.parse(s.sessionEndsAt) < Date.now()) {
      endSession(s.user.id, true);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

/** Keeps or removes one value in this browser. */
function put(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Private mode or storage off: the session lasts until its access token expires.
    // A sign-in was to be kept (true), or a chosen sign-out was to remove it (false).
    hadSession = !!value;
  }
}

const write = (s: Stored | null) => put(KEY, s && JSON.stringify(s));

/** One id per browser, so the API can apply its per-device limits. A new one after each sign-out,
 * so two people who share a computer are not linked by it. None when the browser cannot keep one: send nothing
 * then, never a stand-in, and the API counts the address. A shared stand-in would be one limit for all of them. */
export function deviceId(): string | undefined {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web-${crypto.randomUUID()}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

const deviceHeader = (): Record<string, string> => {
  const id = typeof window === "undefined" ? undefined : deviceId();
  return id ? { "x-device-id": id } : {};
};

/** Runs fn while holding a lock shared by every tab (falls back to no lock in old browsers). */
async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return fn();
  return locks.request("tn-session-refresh", fn) as Promise<T>;
}

export type SessionState =
  | { status: "loading"; me: null }
  /** `over`: the API ended it, not the person. ./SignInOver.tsx then opens sign-in. */
  | { status: "signed-out"; me: null; over?: boolean }
  | { status: "signed-in"; me: Me };

type Ctx = {
  state: SessionState;
  api: Client;
  /** The current access token (refreshed when near its end), for calls the shared client cannot make yet.
   * Pass a token the API has just refused to renew it now. The same token back means the renewal failed for a
   * passing reason and the sign-in is kept; null means it has ended, or is now someone else's. */
  getToken: (refused?: string) => Promise<string | null>;
  /** Who is signed in now, also between two renders: work with several steps asks before each one. */
  accountId: () => string | null;
  /** After a successful otpVerify. */
  signedIn: (s: Session) => void;
  signOut: () => Promise<void>;
  /** Replace the cached account after an update. An answer about someone who has left since is dropped. */
  setMe: (me: Me) => void;
};

const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", me: null });
  const current = useRef<Stored | null>(null);
  const inflight = useRef<Promise<Stored | null> | null>(null);

  const over = useRef(false); // the API said this sign-in has ended
  const leaving = useRef(false); // the person chose to sign out: what the API refuses from then on does not count

  const adopt = useCallback((s: Stored | null) => {
    current.current = s;
    if (s) over.current = false;
    setState(s ? { status: "signed-in", me: s.user } : { status: "signed-out", me: null, over: over.current && !leaving.current });
  }, []);

  const keep = useCallback((s: Stored) => {
    write(s);
    adopt(s);
  }, [adopt]);

  // A bare client for the refresh call itself (no token, no retry loop).
  const bare = useMemo(() => createLazyClient({ baseUrl: API_URL, headers: deviceHeader() }), []);

  const refresh = useCallback(async (refusedToken?: string): Promise<Stored | null> => {
    while (inflight.current) {
      const s = await inflight.current;
      if (s?.accessToken !== refusedToken) return s;
    }
    const run = withLock(async () => {
      // Another tab may have refreshed while we waited for the lock.
      const latest = read();
      if (!latest) {
        // A browser that blocks storage: the refused sign-in was only in this page.
        over.current ||= !!refusedToken && current.current?.accessToken === refusedToken;
        return null;
      }
      if (latest.accessToken !== refusedToken && msLeft(latest) > 60_000) return latest;
      try {
        const s = await bare.call("refresh", { body: { refreshToken: latest.refreshToken } });
        const now = read();
        // Signed out in some tab while this was on its way: the answer is dropped, and what it renewed ends at the API.
        if (!now) void createLazyClient({ baseUrl: API_URL, getToken: () => s.accessToken }).call("signOut").catch(() => {});
        // Or somebody signed in since: theirs stands.
        if (now?.refreshToken !== latest.refreshToken) return now;
        const next = toStored(s);
        write(next);
        return next;
      } catch (e) {
        // Another tab (or a lost answer) may have just rotated the token: the API answers "conflict"
        // inside its grace window. Wait a beat and take whatever is stored now.
        const conflict = e instanceof ApiCallError && e.code === "conflict";
        if (conflict) await new Promise((r) => setTimeout(r, 1200));
        // Whatever is stored now stands: a sign-out or a newer sign-in meanwhile, and after a conflict any of it.
        const now = read();
        if (conflict || now?.refreshToken !== latest.refreshToken) return now;
        // Only our API's own refusal ends the session (the phone's rule, shell/session.ts): 401 session_ended, or 400
        // bad_request for a malformed token. A proxy's 401, 403 or 404 keeps it, to try again later, whatever its body.
        if (!(e instanceof ApiCallError && ((e.status === 401 && e.code === "session_ended") || (e.status === 400 && e.code === "bad_request")))) return now;
        endSession(latest.user.id, true);
        over.current = true;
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

  /** The API refused `token`: renew it, or end the sign-in. While an account waits to be deleted the API still renews
   * its sign-in, but takes it on the privacy page only (Keep my account): anywhere else it is over. */
  const refused = useCallback(async (token: string): Promise<Stored | null> => {
    const s = await refresh(token);
    if (!s?.user.deleteAt || s.accessToken === token || window.location.pathname === "/me/privacy") return s;
    // Already ended by another refused call, or somebody signed in since.
    if (current.current?.accessToken !== s.accessToken) return current.current;
    endSession(s.user.id, true);
    over.current = true;
    adopt(null);
    return null;
  }, [adopt, refresh]);

  const accountId = useCallback(() => current.current?.user.id ?? null, []);

  const getToken = useCallback(async (refusedToken?: string): Promise<string | null> => {
    let s = current.current ?? read();
    if (!s) return null;
    const { id } = s.user;
    if (refusedToken) s = await refused(refusedToken);
    else if (msLeft(s) < 60_000) s = await refresh();
    // Someone else may have signed in during the renewal: a call begun for one person is never sent as another.
    return s?.user.id === id ? s.accessToken : null;
  }, [refresh, refused]);

  // getToken reads refs when a call is made, never during render.
  const api = useMemo(
    (): Client => {
      const headers = deviceHeader();
      return {
        call: (name, req) => {
          // The first call downloads the client, and someone else may sign in meanwhile: theirs is not this call's token.
          const id = accountId();
          return createLazyClient({
            baseUrl: API_URL,
            getToken: () => (id && accountId() !== id ? null : getToken()),
            headers,
            validate: process.env.NODE_ENV !== "production",
          }).call(name, req).catch((e: unknown) => {
            // The session was ended elsewhere (staff, another phone, a cancelled invite code): the refresh is refused
            // too, so this browser signs out now and not when the token runs out. A chosen sign-out clears it itself.
            const token = current.current?.accessToken;
            if (e instanceof ApiCallError && e.code === "session_ended" && token && name !== "signOut") void refused(token);
            throw e;
          });
        },
      };
    },
    [accountId, getToken, refused],
  );

  useEffect(() => {
    // The session lives in localStorage, which only exists in the browser: read it after mount
    // so the server and first client render agree ("loading").
    const s = read();
    adopt(s);
    if (s && msLeft(s) < 60_000) void refresh();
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
      if (s && msLeft(s) < 90_000) void refresh();
    }, 30_000);
    return () => clearInterval(t);
  }, [state.status, refresh]);

  const signedIn = useCallback(
    (s: Session) => {
      keep(toStored(s));
    },
    [keep],
  );

  const signOut = useCallback(async () => {
    leaving.current = true;
    try {
      const id = accountId();
      // A no to Tilly that waits to be saved: once more, while the API still takes this sign-in. Not for ever.
      if (id) await Promise.race([sendUnsavedNo(api, id, () => accountId() === id), new Promise((r) => setTimeout(r, SIGN_OUT_MS))]);
      if (current.current) await api.call("signOut");
    } catch {
      // Signed out here either way; the API ends the session when the token expires.
    }
    endSession(current.current?.user.id);
    put(DEVICE_KEY, null);
    put(HAD_KEY, null);
    over.current = false;
    adopt(null);
    leaving.current = false;
  }, [accountId, adopt, api]);

  const setMe = useCallback(
    (me: Me) => {
      const s = current.current;
      if (s?.user.id === me.id) keep({ ...s, user: me });
    },
    [keep],
  );

  const value = useMemo(() => ({ state, api, getToken, accountId, signedIn, signOut, setMe }), [state, api, getToken, accountId, signedIn, signOut, setMe]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("No SessionProvider");
  return c;
}

/** Plain-English message for an API error, safe to show. */
export function errorText(e: unknown): string {
  const general = "That didn't work on our side. Try again in a moment.";
  if (e instanceof ApiCallError) {
    if (e.code === "network") return "We can't reach Plansy right now. Check your connection and try again.";
    // An answer with no words of its own, as a gateway gives: the client's note is not for people.
    if (!e.message || /^HTTP \d+(: not a JSON answer)?$/.test(e.message)) return general;
    if (e.code === "rate_limited") return e.retryAfterSeconds ? `${e.message} Try again in ${Math.ceil(e.retryAfterSeconds / 60)} min.` : e.message;
    return e.message;
  }
  return general;
}
