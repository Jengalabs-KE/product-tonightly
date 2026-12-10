// ps204: one free photo of a place, fetched on the server from its short-lived signed link, so the
// page's content policy can stay "our own images only" and the browser never sees a Storage link.
// Only a photo the API lists for the place now (consent, credit and removal already applied), only
// an image type the buckets take, and never more than the largest bucket's limit.

export type PlacePhotoLoad =
  | { kind: "ok"; body: ArrayBuffer; contentType: string }
  | { kind: "not_found" }
  | { kind: "error" };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The place photos bucket's limit (6 MB) is the largest of the two photo buckets. */
export const MAX_PLACE_PHOTO_BYTES = 6 * 1024 * 1024;

/** The same-site address of a listed photo. */
export function placePhotoHref(placeId: string, photoId: string): string {
  return `/places/${encodeURIComponent(placeId)}/photos/${encodeURIComponent(photoId)}`;
}

export async function loadPlacePhoto(
  placeId: string,
  photoId: string,
  getPhotos: (placeId: string) => Promise<readonly { id: string; url: string }[] | null>,
  f: Fetch = fetch,
): Promise<PlacePhotoLoad> {
  if (!UUID.test(placeId) || !UUID.test(photoId)) return { kind: "not_found" };
  let photos: readonly { id: string; url: string }[] | null;
  try {
    photos = await getPhotos(placeId);
  } catch {
    return { kind: "error" };
  }
  const p = photos?.find((x) => x.id === photoId);
  if (!p?.url || !/^https?:\/\//.test(p.url)) return { kind: "not_found" };
  let res: Response;
  try {
    res = await f(p.url, { cache: "no-store" });
  } catch {
    return { kind: "error" };
  }
  if (!res.ok) return { kind: "error" };
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!PHOTO_TYPES.includes(type)) return { kind: "error" };
  const length = Number(res.headers.get("content-length") ?? "0");
  if (length > MAX_PLACE_PHOTO_BYTES) return { kind: "error" };
  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_PLACE_PHOTO_BYTES) return { kind: "error" };
  return { kind: "ok", body, contentType: type };
}
