/**
 * API calls for the guest pages, through the typed client from @tonightly/contracts.
 * Loaded after the first screen (the guest starts typing), so the first load stays light.
 *
 * Refresh tokens work once; every refresh stores the new one. Tabs take turns (Web Locks), so two
 * open tabs never send the same refresh token twice.
 */
import { createClient, type Client, type RequestOf, type ResponseOf, type RouteName } from "@tonightly/contracts";
import { isApiError } from "./errors";
import { clearSession, deviceId, readSession, saveSession, setAccessSink } from "./store";

/** The API's address, set at build time. Locally the API runs on 5185. */
export function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5185";
}

let access: { token: string; expiresAt: number } | null = null;
let inflight: Promise<string | null> | null = null;
setAccessSink((token, expiresAt) => {
  access = token ? { token, expiresAt } : null;
});

/** Every call names this browser's device ID, so the API's per-device limits apply (B09). */
const headers = () => ({ "x-device-id": deviceId() });
const bare = (): Client => createClient({ baseUrl: apiBase(), headers: headers(), validate: process.env.NODE_ENV !== "production" });

function isSignedOutError(e: unknown): boolean {
  return isApiError(e) && (e.status === 401 || e.code === "session_ended" || e.code === "unauthorised");
}

async function refreshOnce(): Promise<string | null> {
  const run = async (): Promise<string | null> => {
    const stored = readSession();
    if (!stored) return null;
    // Another tab may have refreshed while this one waited: the stored token is then the newer one.
    try {
      const s = await bare().call("refresh", { body: { refreshToken: stored.refreshToken } });
      saveSession(s);
      return s.accessToken;
    } catch (e) {
      if (isSignedOutError(e)) {
        clearSession();
        return null;
      }
      throw e;
    }
  };
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request("tn-guest-refresh", run) : run();
}

/** A valid access token, refreshing when it has under 30 seconds left. Null when signed out. */
export async function getToken(now = Date.now()): Promise<string | null> {
  if (access && access.expiresAt - 30_000 > now) return access.token;
  if (!readSession(now)) {
    access = null;
    return null;
  }
  inflight ??= refreshOnce().finally(() => {
    inflight = null;
  });
  return inflight;
}

/**
 * Calls the API as the signed-in guest. A refused token gets one refresh and one retry; if that
 * fails too, the session is cleared and the error is thrown (the page goes back to sign-in).
 */
export async function call<N extends RouteName>(name: N, req?: RequestOf<N>): Promise<ResponseOf<N>> {
  const client = createClient({ baseUrl: apiBase(), headers: headers(), getToken: () => getToken(), validate: process.env.NODE_ENV !== "production" });
  try {
    return await client.call(name, req);
  } catch (e) {
    if (!isSignedOutError(e) || !readSession()) throw e;
    access = null;
    const token = await getToken();
    if (!token) throw e;
    try {
      return await client.call(name, req);
    } catch (e2) {
      if (isSignedOutError(e2)) clearSession();
      throw e2;
    }
  }
}

/** Calls a public route with no token (sign-in, previews). */
export function callPublic<N extends RouteName>(name: N, req?: RequestOf<N>): Promise<ResponseOf<N>> {
  return bare().call(name, req);
}

/** For tests only. */
export function _resetApiForTests(): void {
  access = null;
  inflight = null;
}
