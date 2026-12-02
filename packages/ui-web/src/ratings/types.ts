/**
 * What the ratings components draw. These are the shapes `ranking.ratingsBySource()` and
 * `ranking.cardRatingLine()` return (packages/ranking/src/ratings/bySource.ts); they are repeated here because
 * the kit does not depend on the ranking package. The app calls ranking, then passes the result in. The kit
 * decides nothing about ratings: it never computes a number and never mixes two sources.
 */
export type RatingRowKindLike = "friends" | "plansy" | "outside";

export interface RatingLinkLike {
  /** "See on Google Maps" */
  text: string;
  href: string;
  /** "Google Maps" */
  source: string;
}

export interface RatingRowLike {
  kind: RatingRowKindLike;
  /** The source label: "Friends", "Plansy Takes", "Google". Always drawn. */
  source: string;
  value: number | null;
  /** "4.4", or null: then a dash is drawn. */
  valueText: string | null;
  /** "38 Takes", "1,210 ratings". */
  countText: string;
  /** "62% backed by a visit", "via third-party data, checked 12 Nov". */
  detail: string;
  /** The whole row for screen readers. */
  spoken: string;
  link: RatingLinkLike | null;
}

export interface RatingsBySourceLike {
  title: string;
  rows: RatingRowLike[];
  /** "See on Google Maps" and "See on TripAdvisor" when there is no outside rating. */
  links: RatingLinkLike[];
  empty: boolean;
  note: string;
}

export interface CardRatingLineLike {
  /** "★ 4.4 Plansy (38)" */
  text: string;
  source: string;
  value: number | null;
  spoken: string;
}

export type RatingsBlockStateLike = "loading" | "error" | "empty" | "ready";
