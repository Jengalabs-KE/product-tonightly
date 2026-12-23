// The contract client as the web server uses it, for public pages that search engines read.
// Reads are cached for a few minutes so a busy place page does not hit the API on every view.
import { ApiCallError, createClient, type Client } from "@tonightly/contracts";
import { API_URL_SERVER } from "./config";

// serverApi(0) keeps nothing: every read of one listing by its ID asks the API, which says what is listed now.
// (A kept answer is replaced only by another good answer, never by "not listed".)
export function serverApi(revalidate = 300): Client {
  return createClient({
    baseUrl: API_URL_SERVER,
    fetch: (input, init) => fetch(input, { ...init, next: { revalidate } } as RequestInit),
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
