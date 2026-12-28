/** Error copy for the venue page (brand/BRAND.md "Errors": own it, say what happens next, one action). */
import { ApiCallError } from "@tonightly/contracts";

export const OFFLINE = "We can't reach the internet. Check your connection and try again.";
export const BROKE = "That didn't work on our side. Try again in a moment.";
export const GUEST_ACCOUNT = "This number has a guest account from a plan link. Get the Plansy app and sign in once to make it a full account, then come back.";
export const WORKS_NOW = "You can fix your hours and details, and reply to Takes, now.";
/** Said on the first screen of a claim while the venue terms are a draft: nothing can be sent. */
export const CLAIMS_WAIT = "Claims cannot be sent yet, because our venue terms are not final.";

export const NOT_OPEN = `This part of the venue page comes later. ${WORKS_NOW}`;

/** "The bookings list comes later.", "Menu upload and allergens come later." */
export const opensSoonLine = (what: string) => `${what} ${/(allergens|requests)$/.test(what) ? "come" : "comes"} later.`;

/** A route the API does not serve yet, called with the mock off. */
export class NotOpenYet extends Error {
  constructor(readonly route: string) {
    super(NOT_OPEN);
    this.name = "NotOpenYet";
  }
}

/** A call begun for one account when that account is no longer the one signed in here: it is not sent. */
export class AccountChanged extends ApiCallError {
  constructor() {
    super(401, "unauthorised", "The account signed in here has changed. Sign in again.");
  }
}

export function isApiError(e: unknown): e is ApiCallError {
  return e instanceof ApiCallError || (e instanceof Error && e.name === "ApiCallError" && typeof (e as { status?: unknown }).status === "number");
}

export const isNotOpen = (e: unknown): e is NotOpenYet => e instanceof NotOpenYet;
export const errorCode = (e: unknown): string | null => (isApiError(e) ? e.code : null);
export const errorStatus = (e: unknown): number | null => (isApiError(e) ? e.status : null);

/** A message that is safe to show. API messages are written to be shown as they are. */
export function errorText(e: unknown): string {
  if (isNotOpen(e)) return NOT_OPEN;
  if (isApiError(e)) {
    if (e.code === "network") return OFFLINE;
    if (e.code === "rate_limited") {
      const s = e.retryAfterSeconds;
      if (s && s > 0) return `Too many tries. Try again in ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`}.`;
      return "Too many tries. Wait a little and try again.";
    }
    if (e.code === "guest_not_allowed") return GUEST_ACCOUNT;
    // "gone" is our own "reload this page" (stale-page.ts): its words are shown.
    if (e.code === "internal" || e.code === "unavailable" || (e.status >= 500 && e.code !== "gone")) return BROKE;
    return e.message || BROKE;
  }
  if (e instanceof TypeError) return OFFLINE;
  return BROKE;
}

/** For asking for a sign-in code: the short wait between two codes is not "too many tries". */
export function signInErrorText(e: unknown): string {
  const s = errorCode(e) === "rate_limited" && isApiError(e) ? e.retryAfterSeconds : undefined;
  if (s && s > 0 && s <= 30) return `You can ask for a new code in ${s} ${s === 1 ? "second" : "seconds"}.`;
  return errorText(e);
}

/** 403 or 404 on a venue route: this person is not on the venue's team (or the venue is gone). */
export const isNotStaff = (e: unknown) => isApiError(e) && (e.status === 403 || e.status === 404);
