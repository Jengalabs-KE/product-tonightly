import { ApiCallError, createClient, routes, type Client, type RouteName } from "@tonightly/contracts";
import { API_URL } from "./config";
import { asOneAccount } from "./oneAccount";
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

/** The client the screens use: the session's access token, and the one retry in `asOneAccount`. */
export function sessionClient(session: SessionStore, d: ClientDeps): Client {
  return {
    async call(name, req) {
      return asOneAccount(session, (token) => makeClient(() => token, d).call(name, req));
    },
  };
}

/** Throws once someone else is signed in, or nobody: work started by this account stops there. */
export function stillSignedIn(session: Pick<SessionStore, "accountId">, userId: string | null): void {
  if (session.accountId() !== userId) throw new ApiCallError(401, "unauthorised", "You signed out before this was saved.");
}

/**
 * The same client, for one account only: work with several calls (a save that waits its turn, a yes and then the
 * answer) keeps it from start to end. Once someone else is signed in, or nobody, nothing more is sent, and an answer
 * that comes back late counts as a failure, so nothing after it runs for the next person.
 */
export function accountClient(session: Pick<SessionStore, "accountId">, api: Client, userId: string): Client {
  const check = () => stillSignedIn(session, userId);
  return {
    async call(name, req) {
      check();
      const res = await api.call(name, req);
      check();
      return res;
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
    // The client's own note about an answer that is not our API's: not for people.
    if (/^HTTP \d+/.test(e.message)) return "Something went wrong. Try again in a moment.";
    return e.message;
  }
  return "Something went wrong. Try again in a moment.";
}
