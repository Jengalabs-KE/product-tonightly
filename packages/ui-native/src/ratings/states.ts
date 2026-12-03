import type { CardRatingLineLike, RatingLinkLike, RatingsBySourceLike } from "./types";

/**
 * The ratings states to design and test. The words are exactly what ranking.ratingsBySource() and
 * ranking.cardRatingLine() return for these inputs (packages/ranking/src/ratings/ratings.test.ts checks the
 * same sentences). Made-up places only.
 */
export type RatingsState = { id: string; title: string; view: RatingsBySourceLike | null; card: CardRatingLineLike | null };

const TITLE = "Ratings by source";
const NOTE = "Each rating comes from its own source. We never mix them into one number.";
const q = encodeURIComponent("Test Grill, Westlands, Nairobi");
const seeLinks: RatingLinkLike[] = [
  { text: "See on Google Maps", source: "Google Maps", href: `https://www.google.com/maps/search/?api=1&query=${q}` },
  { text: "See on TripAdvisor", source: "TripAdvisor", href: `https://www.tripadvisor.com/Search?q=${q}` },
];

const friends = {
  kind: "friends" as const, source: "Friends", value: 4.5, valueText: "4.5", countText: "2 friends", detail: "",
  spoken: "Friends: 4.5 out of 5 from 2 friends.", link: null,
};
const plansy = {
  kind: "plansy" as const, source: "Plansy Takes", value: 4.2, valueText: "4.2", countText: "38 Takes", detail: "62% backed by a visit",
  spoken: "Plansy Takes: 4.2 out of 5 from 38 Takes, 62% backed by a visit.", link: null,
};
const google = {
  kind: "outside" as const, source: "Google", value: 4.4, valueText: "4.4", countText: "1,210 ratings", detail: "via third-party data, checked 12 Nov",
  spoken: "Google: 4.4 out of 5 from 1,210 ratings, via third-party data, checked 12 Nov.",
  link: { text: "See on Google", source: "Google", href: "https://www.google.com/maps/place/?q=place_id:fxv-00001" },
};
const newOnPlansy = {
  kind: "plansy" as const, source: "Plansy Takes", value: null, valueText: null, countText: "3 Takes", detail: "New on Plansy",
  spoken: "Plansy Takes: New on Plansy, 3 Takes so far.", link: null,
};
const none = {
  kind: "plansy" as const, source: "Plansy Takes", value: null, valueText: null, countText: "No Takes yet", detail: "Be the first to post a Take",
  spoken: "Plansy Takes: No Takes yet.", link: null,
};

export const RATINGS_STATES: RatingsState[] = [
  { id: "loading", title: "Loading", view: null, card: null },
  { id: "error", title: "Could not load", view: null, card: null },
  { id: "empty", title: "No ratings from any source yet", view: { title: TITLE, rows: [none], links: seeLinks, empty: true, note: NOTE }, card: null },
  {
    id: "all", title: "Friends, Takes and Google, side by side",
    view: { title: TITLE, rows: [friends, plansy, google], links: [], empty: false, note: NOTE },
    card: { text: "★ 4.2 Plansy (38)", source: "Plansy", value: 4.2, spoken: "4.2 out of 5 on Plansy from 38 Takes." },
  },
  {
    id: "vendor-off", title: "Vendor off: Takes plus the two links",
    view: { title: TITLE, rows: [plansy], links: seeLinks, empty: false, note: NOTE },
    card: { text: "★ 4.2 Plansy (38)", source: "Plansy", value: 4.2, spoken: "4.2 out of 5 on Plansy from 38 Takes." },
  },
  {
    id: "new-with-google", title: "New on Plansy, Google shown beside it",
    view: { title: TITLE, rows: [newOnPlansy, google], links: [], empty: false, note: NOTE },
    card: { text: "★ 4.4 Google (1.2k)", source: "Google", value: 4.4, spoken: "4.4 out of 5 on Google from 1,210 ratings." },
  },
];
