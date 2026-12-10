/**
 * The place page's top photo (ps204): the first free photo the API returns, with its credit.
 * No photo (none listed, an older API, or a link that could not be signed) gives null, and the page
 * keeps the kit's "No photo yet" art. Never a stock picture.
 */
export interface PlacePhotoLike {
  url: string;
  credit: string;
  kind: "venue" | "venue_site" | "take";
}

export interface HeroPhoto {
  uri: string;
  /** "Photo: Mama Oliech", "Photo: Mama Oliech website", "Photo: From a Take". */
  creditLine: string;
}

export function heroPhoto(place: { photos?: readonly PlacePhotoLike[] | null }): HeroPhoto | null {
  const first = (place.photos ?? []).find((p) => typeof p.url === "string" && /^https?:\/\//.test(p.url));
  if (!first) return null;
  return { uri: first.url, creditLine: `Photo: ${first.credit.trim() || "Not credited"}` };
}
