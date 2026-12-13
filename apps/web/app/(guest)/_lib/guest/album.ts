/**
 * pt41: the guest's album calls to the API (`/guest/plans/<code>/album...`), with the guest's own token.
 * Server only: callers pass the token from the cookie. Never throws: every case is an Outcome.
 * With the local mock on there is no API, so the album says photos are not switched on.
 */
import { apiBase, planMockOn, siteHeaders } from "./backend";
import { isLinkCode } from "./contract";
import { json } from "./http";
import { CODE_OF, fail, ok, REASON_OF, STATUS_OF, type Outcome } from "./outcome";

/** This site's answer for an album call: `{ album }` or `{ upload }`, or the error in the guest routes' shape. */
export function albumResponse<T>(o: Outcome<T>, key: "album" | "upload" | "report"): Response {
  return o.ok ? json({ [key]: o.value }) : json({ error: { code: CODE_OF[o.reason], message: o.message } }, STATUS_OF[o.reason]);
}

/** The album as the API sends it (packages/contracts AlbumView), checked by shape here. */
export interface GuestAlbumPhoto {
  photoId: string;
  url: string | null;
  addedBy: { kind: "member" | "guest"; firstName: string | null };
  mine: boolean;
  canRemove: boolean;
  addedAt: string;
}
export interface GuestAlbum {
  planId: string;
  switchedOn: boolean;
  canAdd: boolean;
  photos: GuestAlbumPhoto[];
  limits: { perPerson: number; perPlan: number; maxBytes: number };
}
export interface GuestAlbumUpload {
  photoId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
  maxBytes: number;
}

export { ALBUM_TYPES, type AlbumType } from "./album-flow";
import type { AlbumType } from "./album-flow";

const isStr = (v: unknown): v is string => typeof v === "string";
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function isGuestAlbum(v: unknown): v is GuestAlbum {
  if (!isObj(v) || !isStr(v.planId) || typeof v.switchedOn !== "boolean" || typeof v.canAdd !== "boolean" || !Array.isArray(v.photos) || !isObj(v.limits)) return false;
  return v.photos.every((p) => isObj(p) && isStr(p.photoId) && (p.url === null || isStr(p.url)) && isObj(p.addedBy) && typeof p.mine === "boolean" && typeof p.canRemove === "boolean" && isStr(p.addedAt));
}

export function isGuestAlbumUpload(v: unknown): v is GuestAlbumUpload {
  return isObj(v) && isStr(v.photoId) && isStr(v.uploadUrl) && v.method === "PUT" && isObj(v.headers) && typeof v.maxBytes === "number";
}

/** What the album shows when this site cannot add photos (no API in the local mock). */
export const albumSwitchedOff = (): GuestAlbum => ({ planId: "", switchedOn: false, canAdd: false, photos: [], limits: { perPerson: 0, perPlan: 0, maxBytes: 0 } });

type Fetch = typeof fetch;

async function send<T>(
  f: Fetch, code: string, token: string, path: string, method: "GET" | "POST" | "DELETE", check: (v: unknown) => v is T, body?: unknown,
): Promise<Outcome<T>> {
  if (!isLinkCode(code)) return fail("gone");
  const base = apiBase();
  if (base === null) return fail("unavailable");
  let res: Response;
  try {
    res = await f(`${base}/guest/plans/${encodeURIComponent(code)}/album${path}`, {
      method,
      headers: {
        accept: "application/json",
        ...(await siteHeaders()),
        "x-guest-token": token,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return fail("unavailable");
  }
  const json = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = isObj(json) && isObj(json.error) ? json.error : {};
    const reason = REASON_OF[err.code as keyof typeof REASON_OF] ?? (res.status === 409 ? "closed" : res.status === 429 ? "bad_request" : "unavailable");
    // The API's own words are plain English and safe to show (a limit, a refused file, "not switched on").
    return fail(reason, isStr(err.message) ? err.message : undefined);
  }
  return check(json) ? ok(json) : fail("unavailable");
}

const uuid = /^[0-9a-f-]{36}$/i;
export const isReportAck = (v: unknown): v is { received: true } => isObj(v) && v.received === true;


export const guestAlbumApi = {
  list: (code: string, token: string, f: Fetch = fetch): Promise<Outcome<GuestAlbum>> =>
    planMockOn() ? Promise.resolve(ok(albumSwitchedOff())) : send(f, code, token, "", "GET", isGuestAlbum),
  start: (code: string, token: string, body: { contentType: AlbumType; bytes: number; consent: true }, f: Fetch = fetch): Promise<Outcome<GuestAlbumUpload>> =>
    planMockOn() ? Promise.resolve(fail("unavailable", "Photos are not switched on here yet.")) : send(f, code, token, "/uploads", "POST", isGuestAlbumUpload, body),
  done: (code: string, token: string, photoId: string, f: Fetch = fetch): Promise<Outcome<GuestAlbum>> =>
    !uuid.test(photoId) ? Promise.resolve(fail("bad_request")) : send(f, code, token, `/photos/${photoId}/done`, "POST", isGuestAlbum),
  remove: (code: string, token: string, photoId: string, f: Fetch = fetch): Promise<Outcome<GuestAlbum>> =>
    !uuid.test(photoId) ? Promise.resolve(fail("bad_request")) : send(f, code, token, `/photos/${photoId}`, "DELETE", isGuestAlbum),
  /** "Report this photo": the API files it in the takedown queue. Only a joined guest of the plan can. */
  report: (code: string, token: string, photoId: string, note?: string, f: Fetch = fetch): Promise<Outcome<{ received: true }>> =>
    planMockOn() ? Promise.resolve(fail("unavailable")) : !uuid.test(photoId) ? Promise.resolve(fail("bad_request"))
      : send(f, code, token, `/photos/${photoId}/report`, "POST", isReportAck, note ? { note } : {}),
};
