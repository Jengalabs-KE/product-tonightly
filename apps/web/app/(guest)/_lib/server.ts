/**
 * Server-side reads for the guest pages: the share link's preview, for the first paint and for the
 * WhatsApp link card. Runs in the Next.js server, never in the browser.
 */
import { cache } from "react";
import { ApiCallError, createClient, type ResponseOf } from "@tonightly/contracts";

export type PlanPreview = ResponseOf<"planPreview">;
export type PreviewResult =
  | { ok: true; preview: PlanPreview }
  | { ok: false; reason: "expired" | "unavailable" };

const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;

export function isLinkCode(code: string): boolean {
  return LINK_CODE.test(code);
}

function serverApiBase(): string {
  return process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5185";
}

/** The public address of this site, for absolute links in the link card. */
export function siteUrl(): URL {
  return new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:5180");
}

const noStore: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(5000) });

/** The Plan behind a share link. Deduplicated per request (the page and its metadata share it). */
export const getPlanPreview = cache(async (code: string): Promise<PreviewResult> => {
  if (!isLinkCode(code)) return { ok: false, reason: "expired" };
  const api = createClient({ baseUrl: serverApiBase(), fetch: noStore });
  try {
    const preview = await api.call("planPreview", { params: { linkCode: code } });
    return { ok: true, preview };
  } catch (e) {
    if (e instanceof ApiCallError && (e.code === "not_found" || e.code === "gone" || e.code === "bad_request"))
      return { ok: false, reason: "expired" };
    return { ok: false, reason: "unavailable" };
  }
});
