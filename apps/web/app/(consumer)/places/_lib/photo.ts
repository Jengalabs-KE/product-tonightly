// ps204: one free photo of a place, fetched on the server from its short-lived signed link, so the
// page's content policy can stay "our own images only" and the browser never sees a Storage link.
// Only a photo the API lists for the place now (consent, credit and removal already applied), only
// an image type the buckets take, and never more than the largest bucket's limit.

export type PlacePhotoLoad =
  | { kind: "ok"; body: ArrayBuffer; contentType: string }
  | { kind: "not_found" }
  /** Over the size asked for (a card photo over 40 KB): the caller shows the art stand-in. */
  | { kind: "too_big" }
  | { kind: "error" };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The place photos bucket's limit (6 MB) is the largest of the two photo buckets. */
export const MAX_PLACE_PHOTO_BYTES = 6 * 1024 * 1024;

/** A photo in a list or card is held to 40 KB (T50). No resizer is installed, so a bigger source is not shown there. */
export const MAX_CARD_PHOTO_BYTES = 40 * 1024;

/** The same-site address of a listed photo. `card` is the list size: lazy, under 40 KB, else the art stand-in. */
export function placePhotoHref(placeId: string, photoId: string, size?: "card"): string {
  return `/places/${encodeURIComponent(placeId)}/photos/${encodeURIComponent(photoId)}${size === "card" ? "?size=card" : ""}`;
}

export async function loadPlacePhoto(
  placeId: string,
  photoId: string,
  getPhotos: (placeId: string) => Promise<readonly { id: string; url: string }[] | null>,
  f: Fetch = fetch,
  maxBytes: number = MAX_PLACE_PHOTO_BYTES,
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
  if (length > maxBytes) return { kind: "too_big" };
  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_PLACE_PHOTO_BYTES) return { kind: "error" };
  if (body.byteLength > maxBytes) return { kind: "too_big" };
  return { kind: "ok", body, contentType: type };
}
