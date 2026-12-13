/**
 * pt41: the browser side of the guest's album: this site's `/guest-api/<code>/album` routes, which add
 * the guest's token from the cookie. Errors come back as GuestCallError, like the plan's own calls.
 */
import { addAlbumPhoto, type AlbumLink, type AlbumSteps, type FlowOptions } from "./album-flow";
import type { GuestAlbum } from "./album";
import { BROKE, GuestCallError, OFFLINE } from "./client";
import type { GuestErrorCode } from "./contract";

async function call<T>(code: string, method: "GET" | "POST" | "DELETE", path: string, key: "album" | "upload" | "report", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/guest-api/${encodeURIComponent(code)}/album${path}`, {
      method,
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new GuestCallError(0, "network", OFFLINE);
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const err = (json?.error ?? {}) as { code?: string; message?: string };
    throw new GuestCallError(res.status, (err.code as GuestErrorCode | undefined) ?? "unavailable", err.message || BROKE);
  }
  const v = json?.[key];
  if (!v || typeof v !== "object") throw new GuestCallError(502, "unavailable", BROKE);
  return v as T;
}

export const guestAlbumClient = {
  list: (code: string) => call<GuestAlbum>(code, "GET", "", "album"),
  remove: (code: string, photoId: string) => call<GuestAlbum>(code, "DELETE", `/${encodeURIComponent(photoId)}`, "album"),
  report: (code: string, photoId: string, note?: string) =>
    call<{ received: true }>(code, "POST", `/${encodeURIComponent(photoId)}/report`, "report", note ? { note } : {}),
  add: (code: string, file: Blob, consent: boolean, opts: FlowOptions = {}) => {
    const steps: AlbumSteps<GuestAlbum> = {
      start: (body) => call<AlbumLink>(code, "POST", "", "upload", body),
      done: (photoId) => call<GuestAlbum>(code, "POST", `/${encodeURIComponent(photoId)}`, "album"),
    };
    return addAlbumPhoto(file, consent, steps, opts);
  },
};
