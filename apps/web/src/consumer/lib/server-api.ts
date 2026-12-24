// The contract client as the web server uses it, for public pages that search engines read.
// An answer that names a listing is never kept past the visit, so a hidden or removed one is gone at once.
import { ApiCallError, createClient, type Client } from "@tonightly/contracts";
import { API_URL_SERVER } from "./config";

// serverApi() keeps nothing: every read of a listing, or of a list of them, asks the API, which says what is
// listed now. Give a number of seconds only for answers that show no listing (areas, collection titles): a kept
// answer can be shown to the first visitor long after its time, and "not listed" never replaces it.
export function serverApi(revalidate = 0): Client {
  return createClient({
    baseUrl: API_URL_SERVER,
    fetch: (input, init) => fetch(input, { ...init, next: { revalidate } } as RequestInit),
    validate: process.env.NODE_ENV !== "production",
  });
}

const SHARE_MS = 30_000;
const shared = new Map<string, { until: number; answer: Promise<{ status: number; body: string }> }>();

/**
 * For reads that come in dozens (the sitemap, the venue names under event cards). Askers within half a minute
 * share one answer, so a burst of them cannot use up the API's limit for the whole site. After that it is thrown
 * away and never shown again. Failures are not shared.
 */
export function sharedServerApi(): Client {
  return createClient({
    baseUrl: API_URL_SERVER,
    fetch: async (input, init) => {
      const url = String(input);
      const now = Date.now();
      for (const [k, v] of shared) if (v.until <= now) shared.delete(k);
      let hit = shared.get(url);
      if (!hit) {
        const answer = fetch(input, { ...init, next: { revalidate: 0 } } as RequestInit).then(async (r) => {
          if (!r.ok) shared.delete(url);
          return { status: r.status, body: await r.text() };
        });
        answer.catch(() => shared.delete(url));
        hit = { until: now + SHARE_MS, answer };
        shared.set(url, hit);
      }
      const { status, body } = await hit.answer;
      return new Response(body, { status, headers: { "content-type": "application/json" } });
    },
    validate: process.env.NODE_ENV !== "production",
  });
}

/** The value, or null when the API says it does not exist. Other errors are thrown. */
export async function orNotFound<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiCallError && (e.code === "not_found" || e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

/** The value, or a fallback when the API cannot be reached (the page still renders, with a notice). */
export async function orUnavailable<T>(p: Promise<T>, fallback: T): Promise<{ value: T; failed: boolean }> {
  try {
    return { value: await p, failed: false };
  } catch {
    return { value: fallback, failed: true };
  }
}
