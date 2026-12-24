// The contract client as the web server uses it, for public pages that search engines read.
// Reads are cached for a few minutes so a busy place page does not hit the API on every view.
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

/**
 * `forViewer: false` is for answers that are the same for everyone (the sitemap, share pictures). Every page a
 * person looks at leaves it on. The two answers are cached apart, because the header is part of the cache key.
 * `tags`: names a venue's save can drop from the cache (place-tag.ts).
 */
export function serverApi(revalidate = 300, { forViewer = true, tags }: { forViewer?: boolean; tags?: string[] } = {}): Client {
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
