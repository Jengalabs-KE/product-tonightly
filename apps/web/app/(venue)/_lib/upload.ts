/** Sends one file to a one-time upload link (from startVenueUpload or startClaimUpload). */
import { ApiCallError } from "@tonightly/contracts";
import type { Upload } from "./types";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MENU_TYPES = [...PHOTO_TYPES, "application/pdf"];
export const DOCUMENT_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const MB = 1024 * 1024;

/** Plain words for a file the page will not send, or null when it is fine. */
export function fileProblem(f: File, types: string[], maxMb: number): string | null {
  if (!types.includes(f.type)) return `${f.name}: use ${types.includes("application/pdf") ? "a PDF, JPG or PNG" : "a JPG, PNG or WebP photo"}.`;
  if (f.size === 0) return `${f.name} is empty.`;
  if (f.size > maxMb * MB) return `${f.name} is over ${maxMb} MB. Use a smaller one.`;
  return null;
}

export async function putFile(up: Upload, file: File, f: typeof fetch = fetch): Promise<string> {
  let res: Response;
  try {
    res = await f(up.uploadUrl, { method: up.method, headers: up.headers, body: file });
  } catch (e) {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
  }
  if (!res.ok) throw new ApiCallError(res.status, res.status === 410 ? "gone" : "bad_request", "The upload didn't finish. Try again.");
  return up.path;
}
