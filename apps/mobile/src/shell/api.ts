import { ApiCallError, createClient, routes, type Client, type RouteName } from "@tonightly/contracts";
import { API_URL } from "./config";
import { markSaved } from "./savedAt";
import type { SessionStore } from "./session";

export interface ClientDeps {
  baseUrl?: string;
  deviceId: string;
  fetch?: typeof fetch;
  validate?: boolean;
}

/** A typed client for apps/api (packages/contracts). Sends x-device-id with every call. */
export function makeClient(getToken: () => string | null | Promise<string | null>, d: ClientDeps): Client {
  return createClient({
    baseUrl: d.baseUrl ?? API_URL,
    getToken,
    fetch: d.fetch,
    headers: { "x-device-id": d.deviceId },
    // Dev builds check every answer against the contract, so a changed shape shows up at once.
    validate: d.validate ?? (typeof __DEV__ !== "undefined" && __DEV__),
  });
}

/**
 * The client the screens use: the session's access token, refreshed before it runs out, and one
 * retry after a 401 (the token expired between the check and the call).
 */
export function sessionClient(session: SessionStore, d: ClientDeps): Client {
  return {
    async call(name, req) {
      const token = await session.getAccessToken();
      try {
        const res = await makeClient(() => token, d).call(name, req);
        markSaved();
        return res;
      } catch (e) {
        if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.getState().status !== "signedIn") throw e;
        // Only the call whose token failed forgets it, so parallel 401s cause one refresh, not many.
        session.invalidateAccess(token);
        const fresh = await session.getAccessToken();
        if (!fresh || fresh === token) throw e;
        const res = await makeClient(() => fresh, d).call(name, req);
        markSaved();
        return res;
      }
    },
  };
}

/** True when the contract has this route. Lets the app use routes that other workstreams are still adding. */
export function hasRoute(name: string): name is RouteName {
  return Object.prototype.hasOwnProperty.call(routes, name);
}

/** "We can't reach the internet" versus "the API said no". */
export function isNetworkError(e: unknown): boolean {
  return e instanceof ApiCallError && (e.code === "network" || e.status === 0);
}

/** A sentence that is safe to show for any failed call. The API's own messages are plain English. */
export function messageFor(e: unknown): string {
  if (isNetworkError(e)) return "We can't reach Plansy right now. Check your connection and try again.";
  if (e instanceof ApiCallError) {
    if (e.code === "rate_limited") {
      const s = e.retryAfterSeconds;
      return s ? `Too many tries. Try again in ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`}.` : "Too many tries. Try again in a little while.";
    }
    if (e.status >= 500) return "That didn't work on our side. Try again in a moment.";
    return e.message;
  }
  return "Something went wrong. Try again in a moment.";
}
