// Where the consumer web finds the API and itself. NEXT_PUBLIC_* values are fixed at build time.

/** The API as the browser reaches it (plan/05: 5185 locally). */
// The guest pages (B19) read NEXT_PUBLIC_API_URL; either name works, so one setting serves both.
export const API_URL = process.env.NEXT_PUBLIC_TONIGHTLY_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5185";

/** The API as this web server reaches it (can be a private address in production). */
export const API_URL_SERVER = process.env.TONIGHTLY_API_URL || process.env.API_URL || API_URL;

/** This site's public address, for canonical links, share cards and structured data. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:5180").replace(/\/$/, "");

/** Launch city. The web app works for any city the API lists; Nairobi is the default. */
export const DEFAULT_CITY = { slug: "nairobi", name: "Nairobi", centre: { lat: -1.2864, lng: 36.8172 } } as const;
