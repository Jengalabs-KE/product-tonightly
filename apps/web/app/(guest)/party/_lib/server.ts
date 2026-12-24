/**
 * Server-side read of a party link (B31 `partyPreview`): for the first paint, the WhatsApp link card
 * and its picture. Runs in the Next.js server, never in the browser. Never the address or the venue:
 * the route itself leaves them out.
 */
import { fullAddress } from "../../../../src/public-address";
import { cache } from "react";
import { ApiCallError, createClient, type ResponseOf } from "@tonightly/contracts";
import { siteHeaders } from "../../_lib/guest/backend";

export type PartyPreview = ResponseOf<"partyPreview">;
export type PartyPreviewResult = { ok: true; preview: PartyPreview } | { ok: false; reason: "expired" | "unavailable" };

const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;
export const isPartyCode = (code: string): boolean => LINK_CODE.test(code);

const serverApiBase = () => process.env.API_URL || fullAddress(process.env.NEXT_PUBLIC_API_URL) || "http://127.0.0.1:5185";
const noStore: typeof fetch = async (input, init) =>
  fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), ...(await siteHeaders()) }, cache: "no-store", signal: AbortSignal.timeout(5000) });

/**
 * Answers kept for 30 s per link, as for Plan links: the API counts each preview against the visitor's own
 * address, or, without GUEST_GATEWAY_SECRET, all of them against this server's one address. An ended link
 * is kept only 5 s (the host may switch it back on). Outages are never kept.
 */
const TTL_MS = 30_000;
const EXPIRED_TTL_MS = 5_000;
const MAX_KEPT = 500;
const kept = new Map<string, { at: number; result: PartyPreviewResult }>();

export function _clearPartyPreviewCache(): void {
  kept.clear();
}

async function fetchPreview(code: string): Promise<PartyPreviewResult> {
  const api = createClient({ baseUrl: serverApiBase(), fetch: noStore });
  try {
    return { ok: true, preview: await api.call("partyPreview", { params: { linkCode: code } }) };
  } catch (e) {
    if (e instanceof ApiCallError && (e.code === "not_found" || e.code === "gone" || e.code === "bad_request")) return { ok: false, reason: "expired" };
    return { ok: false, reason: "unavailable" };
  }
}

/** The party behind a share link. Deduplicated per request (the page, its metadata and picture share it). */
export const getPartyPreview = cache(async (code: string, now = Date.now()): Promise<PartyPreviewResult> => {
  if (!isPartyCode(code)) return { ok: false, reason: "expired" };
  const hit = kept.get(code);
  if (hit && now - hit.at < (hit.result.ok ? TTL_MS : EXPIRED_TTL_MS)) return hit.result;
  const result = await fetchPreview(code);
  if (result.ok || result.reason === "expired") {
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!);
    kept.set(code, { at: now, result });
  }
  return result;
});
