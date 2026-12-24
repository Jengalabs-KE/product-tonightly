// Where the consumer web finds the API and itself. NEXT_PUBLIC_* values are fixed at build time.
import { fullAddress } from "../../public-address";

/** The API as the browser reaches it: a full address, or a path on this site (plan/05: 5185 locally). */
// The guest pages (B19) read NEXT_PUBLIC_API_URL; either name works, so one setting serves both.
export const API_URL = process.env.NEXT_PUBLIC_TONIGHTLY_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5185";

/** The API as this web server reaches it (can be a private address in production). */
export const API_URL_SERVER = process.env.TONIGHTLY_API_URL || process.env.API_URL || fullAddress(API_URL) || "http://127.0.0.1:5185";

/**
 * This site's public address when the build fixes one, else the local one. Links people are given must not use
 * this: they follow the address in use (`siteOrigin` on the server, `useSiteUrl` in the browser).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:5180").replace(/\/$/, "");

/**
 * May this server show made-up places, prices or trends at all? Only where the server says plainly that it is
 * local, a test or staging. Production, an unset name and anything else: never, whatever the switches below say.
 */
export function madeUpAllowed(): boolean {
  return ["local", "test", "staging"].includes(process.env.TONIGHTLY_ENV ?? "");
}

/**
 * Where /explore reads from. A server setting, unset by default: /explore is then the place search it has
 * always been. TONIGHTLY_EXPLORE=v3 turns on the v3 Explore screens (pb3b) on made-up data. TONIGHTLY_EXPLORE=fixtures turns on the new Explore (time switch, kinds, why lines) on a
 * fixture reply, until the real Explore route exists. Read on each request, so no rebuild is needed.
 * Both are made up: refused outside local, test and staging (madeUpAllowed), and drawn under an "Example data" line.
 */
export function exploreSource(): "fixtures" | "v3" | null {
  if (!madeUpAllowed()) return null;
  const v = process.env.TONIGHTLY_EXPLORE;
  return v === "fixtures" || v === "v3" ? v : null;
}

/**
 * pu1: where the full-data screens (/trending, /sources) read from. Unset by default: they are then
 * not shown, because the live route for trend counts and the source registry does not exist yet.
 * TONIGHTLY_U1=fixtures shows them on a made-up fixture for review. Read on each request.
 */
export function u1Source(): "fixtures" | null {
  return madeUpAllowed() && process.env.TONIGHTLY_U1 === "fixtures" ? "fixtures" : null;
}

/** Launch city. The web app works for any city the API lists; Nairobi is the default. */
export const DEFAULT_CITY = { slug: "nairobi", name: "Nairobi", centre: { lat: -1.2864, lng: 36.8172 } } as const;
