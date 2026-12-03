/**
 * Ratings by source (RS, plan/13 V19; docs/product/06 "Display rules"; docs/product/08 "Clear label" and
 * "Never blended"). This file decides what the place page and the cards say about ratings, so web and phone
 * say the same thing. The UI kits only draw it.
 *
 * The rules, in one place:
 *   1. Every rating carries its source label: Friends, Plansy Takes, or the outside source (Google).
 *   2. Ratings are never averaged or mixed. Each row's number is that source's own number, rounded to one place.
 *   3. At most one outside rating is shown (the one Nilay chooses on 10 Jan: vendor or Google key, never both).
 *   4. If there is no outside rating, the page offers "See on Google Maps" and "See on TripAdvisor" links
 *      instead. No key is needed for either.
 *   5. Link-outs are https only. Anything else is dropped (a bad row cannot put a script link on the page).
 */

/** What the API's getPlaceRatings route returns (apps/api takes contract `PlaceRatings`); only the parts we read. */
export interface TakesRatingsInput {
  tonightly: {
    /** `new`: fewer than 5 Takes. No number is shown. */
    state: "new" | "rated";
    rating: number | null;
    count: number;
    /** Share of Takes backed by a visit, a booking or a receipt (0 to 1). */
    verifiedShare: number;
  };
  /** People you follow. Null when signed out or none of them has a Take here. */
  friends: { rating: number; count: number } | null;
}

/**
 * One item of `private.place_vendor_ratings(place, market)` (supabase b27_01): the outside rating with every
 * switch already applied (vendor off, paused, opted out, market off: the list is empty).
 */
export interface OutsideRatingInput {
  /** The source's key, e.g. "fixture-vendor" or "google_places". */
  source: string;
  /** The name people know: "Google". */
  label: string;
  /** "third-party data" for the vendor, null for a direct licence. */
  via?: string | null;
  /** numeric(3,2) from Postgres arrives as a string through some drivers. */
  rating: number | string | null;
  count: number | null;
  /** The date the rating was read, YYYY-MM-DD. */
  checkedOn: string | null;
  /** The source's own page for this place. */
  moreUrl?: string | null;
}

/** Enough of the place to build the "See on" search links. */
export interface PlaceRef {
  name: string;
  area?: string | null;
  city?: string | null;
}

export type RatingRowKind = "friends" | "plansy" | "outside";

export interface RatingLink {
  /** "See on Google Maps" */
  text: string;
  href: string;
  /** "Google Maps": what the link is called for screen readers and tracking. */
  source: string;
}

export interface RatingRow {
  kind: RatingRowKind;
  /** The source label shown on every row: "Friends", "Plansy Takes", "Google". Never empty. */
  source: string;
  /** This source's own number, one decimal place. Null when the source has no number to show. */
  value: number | null;
  /** "4.4", or null. */
  valueText: string | null;
  /** "38 Takes", "2 friends", "1,210 ratings". */
  countText: string;
  /** "62% backed by a visit", "via third-party data, checked 12 Nov". Empty when there is nothing to add. */
  detail: string;
  /** The whole row as one sentence for screen readers. */
  spoken: string;
  /** The link out to the source's own page (outside rows), or null. */
  link: RatingLink | null;
}

export interface RatingsBySource {
  title: string;
  rows: RatingRow[];
  /** Extra link-outs shown under the rows: the two "See on" links when there is no outside rating. */
  links: RatingLink[];
  /** True when no source has anything to show yet (no friends, no Takes, no outside rating). */
  empty: boolean;
  /** The line under the block. */
  note: string;
}

export const RATINGS_TITLE = "Ratings by source";
export const RATINGS_NOTE = "Each rating comes from its own source. We never mix them into one number.";
export const PLANSY_SOURCE = "Plansy Takes";
export const FRIENDS_SOURCE = "Friends";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One decimal place, half up. Never used across sources. */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** "1.2k" style count for cards: 950, 1.2k, 12k. */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.floor(n / 1000)}k`;
}

/** "12 Nov" from "2026-11-12"; empty when the date cannot be read. */
export function checkedText(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return "";
  const month = MONTHS[Number(m[2]) - 1];
  const day = Number(m[3]);
  if (!month || day < 1 || day > 31) return "";
  return `${day} ${month}`;
}

/** A finite rating between 0 and 5, or null. */
function readRating(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 5) return null;
  return n;
}

/** Keeps only https links. */
export function safeHref(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const u = new URL(href);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function searchText(place: PlaceRef): string {
  return [place.name, place.area, place.city].map((s) => s?.trim()).filter(Boolean).join(", ");
}

/** Google Maps search by name and area (the public Maps URL, no key). */
export function googleMapsLink(place: PlaceRef): RatingLink {
  return {
    text: "See on Google Maps",
    source: "Google Maps",
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchText(place))}`,
  };
}

/** TripAdvisor search by name and area (no key). */
export function tripadvisorLink(place: PlaceRef): RatingLink {
  return {
    text: "See on TripAdvisor",
    source: "TripAdvisor",
    href: `https://www.tripadvisor.com/Search?q=${encodeURIComponent(searchText(place))}`,
  };
}

function friendsRow(f: { rating: number; count: number }): RatingRow | null {
  const r = readRating(f.rating);
  if (r === null || !(f.count > 0)) return null;
  const value = round1(r);
  const countText = plural(f.count, "friend", "friends");
  return {
    kind: "friends",
    source: FRIENDS_SOURCE,
    value,
    valueText: value.toFixed(1),
    countText,
    detail: "",
    spoken: `${FRIENDS_SOURCE}: ${value.toFixed(1)} out of 5 from ${countText}.`,
    link: null,
  };
}

function plansyRow(t: TakesRatingsInput["tonightly"]): RatingRow {
  const count = Math.max(0, Math.floor(t.count || 0));
  const r = t.state === "rated" ? readRating(t.rating) : null;
  const countText = plural(count, "Take", "Takes");
  if (r === null) {
    const words = count === 0 ? "No Takes yet" : `New on Plansy, ${countText} so far`;
    return {
      kind: "plansy",
      source: PLANSY_SOURCE,
      value: null,
      valueText: null,
      countText: count === 0 ? "No Takes yet" : countText,
      detail: count === 0 ? "Be the first to post a Take" : "New on Plansy",
      spoken: `${PLANSY_SOURCE}: ${words}.`,
      link: null,
    };
  }
  const value = round1(r);
  const share = Math.round(Math.min(1, Math.max(0, t.verifiedShare || 0)) * 100);
  const detail = share > 0 ? `${share}% backed by a visit` : "";
  return {
    kind: "plansy",
    source: PLANSY_SOURCE,
    value,
    valueText: value.toFixed(1),
    countText,
    detail,
    spoken: `${PLANSY_SOURCE}: ${value.toFixed(1)} out of 5 from ${countText}${detail ? `, ${detail}` : ""}.`,
    link: null,
  };
}

function outsideRow(o: OutsideRatingInput, place: PlaceRef): RatingRow | null {
  const r = readRating(o.rating);
  const label = (o.label ?? "").trim();
  if (r === null || !label) return null;
  const value = round1(r);
  const count = typeof o.count === "number" && Number.isFinite(o.count) && o.count >= 0 ? Math.floor(o.count) : null;
  const countText = count === null ? "" : plural(count, "rating", "ratings");
  const checked = checkedText(o.checkedOn);
  const detail = [o.via ? `via ${o.via}` : "", checked ? `checked ${checked}` : ""].filter(Boolean).join(", ");
  const own = safeHref(o.moreUrl);
  const name = label.toLowerCase();
  const link: RatingLink | null = own
    ? { text: `See on ${label}`, source: label, href: own }
    : name === "google"
      ? googleMapsLink(place)
      : name === "tripadvisor"
        ? tripadvisorLink(place)
        : null;
  return {
    kind: "outside",
    source: label,
    value,
    valueText: value.toFixed(1),
    countText,
    detail,
    spoken: `${label}: ${value.toFixed(1)} out of 5${countText ? ` from ${countText}` : ""}${detail ? `, ${detail}` : ""}.`,
    link,
  };
}

/**
 * Picks the one outside rating to show: the preferred source if given and present, else the newest.
 * Rows with no readable number or no label are skipped.
 */
export function pickOutside(items: readonly OutsideRatingInput[] | null | undefined, prefer?: string | null): OutsideRatingInput | null {
  const ok = (items ?? []).filter((o) => readRating(o.rating) !== null && (o.label ?? "").trim() !== "");
  if (!ok.length) return null;
  if (prefer) {
    const p = ok.find((o) => o.source === prefer);
    if (p) return p;
  }
  return [...ok].sort((a, b) => (b.checkedOn ?? "").localeCompare(a.checkedOn ?? ""))[0] ?? null;
}

export interface RatingsBySourceInput {
  place: PlaceRef;
  /** getPlaceRatings, or null while it has not loaded. */
  takes: TakesRatingsInput | null;
  /** place_vendor_ratings items. Empty while the vendor source stays off. */
  outside?: readonly OutsideRatingInput[] | null;
  /** The outside source chosen on 10 Jan, by key. Optional. */
  preferOutside?: string | null;
}

/** The place page block. Rows in a fixed order: Friends (if any), Plansy Takes, then one outside rating. */
export function ratingsBySource(input: RatingsBySourceInput): RatingsBySource {
  const rows: RatingRow[] = [];
  const f = input.takes?.friends ? friendsRow(input.takes.friends) : null;
  if (f) rows.push(f);
  rows.push(plansyRow(input.takes?.tonightly ?? { state: "new", rating: null, count: 0, verifiedShare: 0 }));
  const picked = pickOutside(input.outside, input.preferOutside);
  const o = picked ? outsideRow(picked, input.place) : null;
  if (o) rows.push(o);
  const links = o ? [] : [googleMapsLink(input.place), tripadvisorLink(input.place)];
  const empty = rows.every((r) => r.value === null) && (input.takes?.tonightly.count ?? 0) === 0;
  return { title: RATINGS_TITLE, rows, links, empty, note: RATINGS_NOTE };
}

export interface CardRatingLine {
  /** Display: "★ 4.4 Plansy (38)", "★ 4.6 Google (1.2k)", "New on Plansy". */
  text: string;
  /** The source label, always present. */
  source: string;
  value: number | null;
  spoken: string;
}

/**
 * The one rating line on a card (design/prototype-v2/KIT.md `srcRating`): our own Takes when they have a
 * number, else the outside rating, else "New on Plansy" when there are Takes. Null when there is nothing.
 * One source per line, always named.
 */
export function cardRatingLine(input: Omit<RatingsBySourceInput, "place"> & { place?: PlaceRef }): CardRatingLine | null {
  const t = input.takes?.tonightly;
  const own = t && t.state === "rated" ? readRating(t.rating) : null;
  if (t && own !== null) {
    const v = round1(own);
    return {
      text: `★ ${v.toFixed(1)} Plansy (${compactCount(t.count)})`,
      source: "Plansy",
      value: v,
      spoken: `${v.toFixed(1)} out of 5 on Plansy from ${plural(t.count, "Take", "Takes")}.`,
    };
  }
  const o = pickOutside(input.outside, input.preferOutside);
  const or = o ? readRating(o.rating) : null;
  if (o && or !== null) {
    const v = round1(or);
    const label = o.label.trim();
    const n = typeof o.count === "number" && o.count >= 0 ? Math.floor(o.count) : null;
    return {
      text: `★ ${v.toFixed(1)} ${label}${n === null ? "" : ` (${compactCount(n)})`}`,
      source: label,
      value: v,
      spoken: `${v.toFixed(1)} out of 5 on ${label}${n === null ? "" : ` from ${plural(n, "rating", "ratings")}`}.`,
    };
  }
  if (t && t.count > 0) {
    return { text: "New on Plansy", source: "Plansy", value: null, spoken: `New on Plansy, ${plural(t.count, "Take", "Takes")} so far.` };
  }
  return null;
}

export type RatingsBlockState = "loading" | "error" | "empty" | "ready";

/** Which state the block is in: loading, error (the Takes call failed), empty (nothing from any source) or ready. */
export function ratingsBlockState(s: { loading: boolean; error: boolean; view: RatingsBySource | null }): RatingsBlockState {
  if (s.loading) return "loading";
  if (s.error || !s.view) return "error";
  return s.view.empty ? "empty" : "ready";
}
