// A page left open while a new version goes out asks for a file that is no longer there; only a reload
// gets the new version. The lazy client fetches this file as soon as it is made: it could not be downloaded
// at the moment it is needed.
import { ApiCallError } from "@tonightly/contracts";

export const UPDATED = "Plansy has been updated. Reload this page to carry on.";
const RELOADED = "plansy.reloaded";

/** True when a reload would throw away something the person typed. */
const typed = () =>
  [...document.querySelectorAll<HTMLInputElement>("textarea,input:not([type=hidden],[type=checkbox],[type=radio],[type=button],[type=submit])")].some((f) => f.value !== "");

/** Reloads, at most once in five minutes (a different file can fail on each load, so the limit is on time).
 * False when it did not, or could not remember that it did. */
function reloadOnce(): boolean {
  try {
    if (typed() || Date.now() - Number(sessionStorage.getItem(RELOADED)) < 300_000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

export async function downloadFailed(e: unknown): Promise<never> {
  const message = e instanceof Error ? e.message : "network error";
  const file = /\/_next\/static\/[^\s"']+\.js/.exec(message)?.[0];
  // Only a clear "not there" from our own server means a new version; offline or a restart does not.
  if (file && typeof window !== "undefined" && (await fetch(file, { method: "HEAD", cache: "no-store" }).then((r) => r.status === 404, () => false))) {
    // Left unanswered on purpose: the page is going, and an error here would sign out only in this browser.
    if (reloadOnce()) return new Promise<never>(() => {});
    // 503, not 410: the sign-in is kept on a server error, and this must never sign anyone out.
    throw new ApiCallError(503, "gone", UPDATED);
  }
  throw new ApiCallError(0, "network", message);
}
