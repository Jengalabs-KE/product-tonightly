/**
 * Server-side reads for the guest pages: the share link's preview, for the first paint and for the
 * WhatsApp link card. Runs in the Next.js server, never in the browser.
 */
import { cache } from "react";
import { ApiCallError, createClient, type ResponseOf } from "@tonightly/contracts";
import { fullAddress } from "../../../src/public-address";
import { siteOrigin } from "../../../src/site-origin";
import { siteHeaders } from "./guest/backend";

export type PlanPreview = ResponseOf<"planPreview">;
export type PreviewResult =
  | { ok: true; preview: PlanPreview }
  | { ok: false; reason: "expired" | "unavailable" };

const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;

export function isLinkCode(code: string): boolean {
  return LINK_CODE.test(code);
}

function serverApiBase(): string {
  return process.env.API_URL || fullAddress(process.env.NEXT_PUBLIC_API_URL) || "http://127.0.0.1:5185";
}

/** The public address of this site, for absolute links in the link card. */
export async function siteUrl(): Promise<URL> {
  return new URL(await siteOrigin());
}

/** With whose browser this is for, as on guest calls: the API counts wrong codes per address. */
const noStore: typeof fetch = async (input, init) =>
  fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), ...(await siteHeaders()) }, cache: "no-store", signal: AbortSignal.timeout(5000) });

/**
 * Answers kept for 30 s per link. With GUEST_GATEWAY_SECRET set, the API counts each preview against the
 * visitor's own address (`siteHeaders`). Without it, all previews count against this server's one address,
 * and WhatsApp's crawler and a busy Friday would use that allowance up.
 * Outages are not kept, so the next open tries again.
 */
const TTL_MS = 30_000;
/** An ended or switched-off link is kept only briefly: the organiser may switch it back on. */
const EXPIRED_TTL_MS = 5_000;
const MAX_KEPT = 500;
const kept = new Map<string, { at: number; result: PreviewResult }>();

export function _clearPreviewCache(): void {
  kept.clear();
}

async function fetchPreview(code: string): Promise<PreviewResult> {
  const api = createClient({ baseUrl: serverApiBase(), fetch: noStore });
  try {
    const preview = await api.call("planPreview", { params: { linkCode: code } });
    return { ok: true, preview };
  } catch (e) {
    if (e instanceof ApiCallError && (e.code === "not_found" || e.code === "gone" || e.code === "bad_request"))
      return { ok: false, reason: "expired" };
    return { ok: false, reason: "unavailable" };
  }
}

/** The Plan behind a share link. Deduplicated per request (the page and its metadata share it). */
export const getPlanPreview = cache(async (code: string, now = Date.now()): Promise<PreviewResult> => {
  if (!isLinkCode(code)) return { ok: false, reason: "expired" };
  const hit = kept.get(code);
  if (hit && now - hit.at < (hit.result.ok ? TTL_MS : EXPIRED_TTL_MS)) return hit.result;
  const result = await fetchPreview(code);
  if (result.ok || result.reason === "expired") {
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!);
    kept.set(code, { at: now, result });
  }
  return result;
});
