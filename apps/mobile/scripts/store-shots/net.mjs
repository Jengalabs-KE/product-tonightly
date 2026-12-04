/**
 * The request filter: the browser may talk only to the preview server this run started.
 * Everything else (the internet, other ports, web sockets) is refused. Pure, so a test checks it
 * without a browser.
 */

/** Schemes that never leave the machine. */
const LOCAL_SCHEMES = new Set(["data:", "blob:", "about:"]);

/**
 * True when a request may go ahead.
 * @param {string} url      what the page asked for
 * @param {string} origin   the preview server, like "http://127.0.0.1:5187"
 */
export function isAllowedUrl(url, origin) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (LOCAL_SCHEMES.has(u.protocol)) return true;
  if (u.protocol !== "http:") return false;
  return u.origin === new URL(origin).origin;
}

/**
 * Sets the filter on a Playwright browser context. Returns the list the filter fills with each
 * refused address, so the run can report (and fail on) anything the app tried to reach.
 */
export async function blockOutsideRequests(context, origin) {
  const blocked = [];
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (isAllowedUrl(url, origin)) return route.continue();
    blocked.push(url);
    return route.abort("blockedbyclient");
  });
  // Web sockets are not seen by route(): refuse them for the whole context.
  await context.routeWebSocket(/.*/, (ws) => {
    blocked.push(ws.url());
    return ws.close({ code: 1008, reason: "blocked" });
  });
  return blocked;
}
