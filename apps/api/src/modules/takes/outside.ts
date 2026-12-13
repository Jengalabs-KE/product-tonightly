/**
 * The outside rating on the place page (plan/19 row 2.7, N4): what `private.place_vendor_ratings` returns,
 * turned into the `outside` part of `GET /places/:placeId/ratings`, and the "Read reviews on Google Maps" link.
 *
 * The database function applies every switch (vendor sources off, source paused or opted out, market off,
 * place not live, review text off). This file is the second guard: it keeps only well-formed items, one
 * outside source at most, five excerpts at most, and https links only. An excerpt keeps its text, star
 * rating and date and nothing else; its author is always the fixed line, never a reviewer's name (repo rule 2).
 * Rules and wording follow `packages/ranking/src/ratings/bySource.ts`; this file does not import it.
 * Pure: no database, no network.
 */

export interface OutsideExcerpt {
  /** Always the fixed line, e.g. "A Google Maps reviewer". Never a name. */
  author: string;
  text: string;
  /** 1 to 5, or null. */
  rating: number | null;
  /** YYYY-MM-DD, or null. */
  date: string | null;
}

export interface OutsideRating {
  /** The source's key, e.g. "fixture-vendor". */
  source: string;
  /** The name people know: "Google". */
  label: string;
  /** "third-party data" for the vendor, null for a direct licence. */
  via: string | null;
  /** That source's own number, one decimal place. Never mixed with ours. */
  rating: number;
  count: number | null;
  /** YYYY-MM-DD the rating was read, or null. */
  checkedOn: string | null;
  /** The source's own page for this place (https only), or null. */
  moreUrl: string | null;
  /** At most 5. Empty while the review-text switch is off. */
  excerpts: OutsideExcerpt[];
}

export interface ReviewsLink {
  text: string;
  url: string;
  /** "Google Maps" */
  source: string;
}

export const MAX_EXCERPTS = 5;
export const MAX_EXCERPT_CHARS = 1000;
export const REVIEWS_LINK_TEXT = "Read reviews on Google Maps";

const DAY = /^(\d{4})-(\d{2})-(\d{2})/;

/** Keeps only https links. */
export function safeHttps(href: unknown): string | null {
  if (typeof href !== "string" || !href) return null;
  try {
    const u = new URL(href);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function isGoogleHost(href: string): boolean {
  const h = new URL(href).hostname.toLowerCase();
  return h === "google.com" || h.endsWith(".google.com") || h === "goo.gl" || h.endsWith(".goo.gl");
}

/** A rating between 0 and 5 (numeric columns can arrive as strings), or null. */
function readRating(v: unknown, min = 0): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > 5) return null;
  return n;
}

function readCount(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

/** "2026-11-12" from a date or a timestamp; null when it cannot be read. */
function readDay(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = DAY.exec(v);
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

/** The fixed credit line for an excerpt. */
export function excerptAuthor(label: string): string {
  return label.toLowerCase() === "google" ? "A Google Maps reviewer" : `A ${label} reviewer`;
}

function readExcerpts(raw: unknown, label: string): OutsideExcerpt[] {
  if (!Array.isArray(raw)) return [];
  const out: OutsideExcerpt[] = [];
  for (const it of raw) {
    if (out.length >= MAX_EXCERPTS) break;
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const body = text(o.text);
    if (!body || body.length > MAX_EXCERPT_CHARS) continue;
    // Only these four fields leave: never the author the row carries, a profile link or a photo.
    out.push({ author: excerptAuthor(label), text: body, rating: readRating(o.rating, 1), date: readDay(o.date) });
  }
  return out;
}

function readItem(it: unknown): OutsideRating | null {
  if (!it || typeof it !== "object" || Array.isArray(it)) return null;
  const o = it as Record<string, unknown>;
  const source = text(o.source);
  const label = text(o.label);
  const r = readRating(o.rating);
  if (!source || !label || r === null) return null;
  return {
    source,
    label,
    via: text(o.via),
    rating: Math.round(r * 10) / 10,
    count: readCount(o.count),
    checkedOn: readDay(o.checkedOn),
    moreUrl: safeHttps(o.moreUrl),
    excerpts: readExcerpts(o.excerpts, label),
  };
}

/**
 * The one outside rating to show from the function's JSON (a list, or its text). Malformed items are
 * dropped; of the rest, the newest (by `checkedOn`) wins. Null when nothing is left.
 */
export function parseOutside(raw: unknown): OutsideRating | null {
  let list = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;
  const ok = list.map(readItem).filter((x): x is OutsideRating => x !== null);
  if (!ok.length) return null;
  // Stable: items with the same day keep the function's own order (newest first).
  return [...ok].sort((a, b) => (b.checkedOn ?? "").localeCompare(a.checkedOn ?? ""))[0] ?? null;
}

/**
 * A Google place ID as Google issues them: letters, digits, "-" and "_" only. Anything else is not sent
 * to Google.
 */
export function isGooglePlaceId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_-]{16,512}$/.test(id);
}

/**
 * "Read reviews on Google Maps": the public Maps URL with the place ID (no key). Null when the ID is not
 * a Google place ID.
 */
export function googleReviewsLink(placeId: unknown, name: string | null | undefined): ReviewsLink | null {
  if (!isGooglePlaceId(placeId)) return null;
  const query = encodeURIComponent((name ?? "").trim() || "place");
  return {
    text: REVIEWS_LINK_TEXT,
    source: "Google Maps",
    url: `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(placeId)}`,
  };
}

/**
 * The outside row's own link. A Google link is only kept when it is built from the place's stored Google
 * place ID (`reviewsLink`): the function builds its link from the vendor's ID, which may not be a Google
 * one. Other https links pass.
 */
export function outsideLink(outside: Pick<OutsideRating, "label" | "moreUrl">, reviewsLink: ReviewsLink | null): string | null {
  if (outside.moreUrl && !isGoogleHost(outside.moreUrl)) return outside.moreUrl;
  return outside.label.toLowerCase() === "google" ? (reviewsLink?.url ?? null) : null;
}
