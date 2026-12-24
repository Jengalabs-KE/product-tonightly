// Server only. This site's address for canonical links, share cards and structured data: the one the build
// fixes (NEXT_PUBLIC_SITE_URL), else the one this request was made to. Reading the request makes a page dynamic.
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

const LOCAL = "http://127.0.0.1:5180";
/** A host name, IPv4 or bracketed IPv6 address, with an optional port. Anything else is not put in a link. */
const HOST = /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:]+\])(?::\d{1,5})?$/i;

export async function siteOrigin(): Promise<string> {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL;
  if (fixed) return fixed.replace(/\/$/, "");
  try {
    const h = await headers();
    const host = h.get("host") ?? "";
    // The front door writes this header; a chain of proxies lists the visitor's own first.
    const https = h.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
    if (HOST.test(host)) return new URL(`${https ? "https" : "http"}://${host}`).origin;
  } catch (e) {
    // Next's own signal that this page must be rendered per request.
    unstable_rethrow(e);
  }
  return LOCAL;
}
