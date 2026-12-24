// The contract client as the web server uses it, for public pages that search engines read.
// An answer that names a listing is never kept past the visit, so a hidden or removed one is gone at once.
import { ApiCallError, createClient, type Client } from "@tonightly/contracts";
import { cookies } from "next/headers";
import { API_URL_SERVER } from "./config";
import { UNDER_18_COOKIE } from "./under18";

/** Does this browser's signed-in person say they are under 18? Then the API leaves 18+ and 21+ places out. */
export async function leaveOut18(): Promise<boolean> {
  try {
    return (await cookies()).get(UNDER_18_COOKIE)?.value === "1";
  } catch (e) {
    // No visitor at all (a build, a test). Anything else is Next's own and must go through.
    if (e instanceof Error && /outside a request scope/.test(e.message)) return false;
    throw e;
  }
}

/** What a page's own `fetch` to the API must send, when it does not go through `serverApi`. */
export async function viewerHeaders(): Promise<Record<string, string>> {
  return (await leaveOut18()) ? { "x-leave-out-18": "1" } : {};
}

// serverApi() keeps nothing: every read of a listing, or of a list of them, asks the API, which says what is
// listed now. Give a number of seconds only for answers that show no listing (areas, collection titles): a kept
// answer can be shown to the first visitor long after its time, and "not listed" never replaces it.
/**
 * `forViewer: false` is for answers that are the same for everyone (the sitemap, share pictures). Every page a
 * person looks at leaves it on. The two answers are cached apart, because the header is part of the cache key.
 * `tags`: names a venue's save can drop from the cache (place-tag.ts).
 */
export function serverApi(revalidate = 0, { forViewer = true, tags }: { forViewer?: boolean; tags?: string[] } = {}): Client {
  return createClient({
    baseUrl: API_URL_SERVER,
    fetch: async (input, init) => {
      const young = forViewer && (await leaveOut18());
      const headers = young ? { ...(init?.headers as Record<string, string>), "x-leave-out-18": "1" } : init?.headers;
      return fetch(input, { ...init, ...(headers ? { headers } : {}), next: { revalidate, ...(tags ? { tags } : {}) } } as RequestInit);
    },
    validate: process.env.NODE_ENV !== "production",
  });
}

const SHARE_MS = 30_000;
const shared = new Map<string, { until: number; answer: Promise<{ status: number; body: string }> }>();

/**
 * For reads that come in dozens (the sitemap, the venue names under event cards). Askers within half a minute
 * share one answer, so a burst of them cannot use up the API's limit for the whole site. After that it is thrown
 * away and never shown again. Failures are not shared. People under 18 share theirs apart (the 18+ places are left out).
 */
export function sharedServerApi({ forViewer = true }: { forViewer?: boolean } = {}): Client {
  return createClient({
    baseUrl: API_URL_SERVER,
    fetch: async (input, init) => {
      const url = String(input);
      const young = forViewer && (await leaveOut18());
      const headers = young ? { ...(init?.headers as Record<string, string>), "x-leave-out-18": "1" } : init?.headers;
      const key = `${young ? "u18 " : ""}${url}`;
      const now = Date.now();
      for (const [k, v] of shared) if (v.until <= now) shared.delete(k);
      let hit = shared.get(key);
      if (!hit) {
        const answer = fetch(input, { ...init, ...(headers ? { headers } : {}), next: { revalidate: 0 } } as RequestInit).then(async (r) => {
          if (!r.ok) shared.delete(key);
          return { status: r.status, body: await r.text() };
        });
        answer.catch(() => shared.delete(key));
        hit = { until: now + SHARE_MS, answer };
        shared.set(key, hit);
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
