/** Settings for the venue page. Everything here is safe to ship to the browser. */

/** The API as browsers reach it (same variables the consumer and guest pages read). */
export function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_TONIGHTLY_API_URL || "http://127.0.0.1:5185";
}

/** Same-origin path of the local mock of the routes B09 has not built yet (`venues/mock-api`). */
export const MOCK_BASE = "/venues/mock-api";

/** The venue terms the claim screen shows (docs/legal/03-venue-terms.md), shared with "Claim this page". */
export { VENUE_TERMS_VERSION } from "@tonightly/contracts";

/** The opt-in wording version (docs/legal/07-consent-wording.md, V-OPT v1). */
export const OPTIN_WORDING_VERSION = "V-OPT-1";

/** The landing site: privacy notice and the public takedown form (B05). */
export function landingUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_LANDING_URL || "http://127.0.0.1:5184"}${path}`;
}

/** Where a claimant goes back to the consumer web (the public place page, B18). */
export const placePageHref = (placeId: string) => `/places/${placeId}`;
