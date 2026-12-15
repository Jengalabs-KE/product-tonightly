/**
 * Routes the hub screens call that are not in `packages/contracts` yet. Every other call goes
 * through the contracts client (`useApi().call(...)`).
 *
 * - B30 (Takes, merged): ratings and Takes lists. Their contract is
 *   `apps/api/src/modules/takes/contract.ts`; B30 asked B09 to move it into packages/contracts. A test
 *   (`__tests__/routes.test.ts`) checks these lines still match it.
 * - B25 (search and feeds, merged as a package): `GET /feeds/:feed` is in packages/contracts now (the
 *   feeds go through `useApi().call("getFeed")`); `GET /search` is still here. The shapes are
 *   `packages/ranking/src/types.ts`. Query names below are the app's
 *   proposal (STATUS.md, B13 requests).
 * - Proposed by B13: `GET /places/:placeId/menu` (screen 17) and place or event targets on
 *   `POST /reports` (C11 "Report a problem").
 *
 * When a route is not mounted the API answers 404 `not_found`; the hub then falls back to the
 * contracts routes (feeds.ts) or shows an honest empty state. Swap each line for the contracts
 * route once B09 adds it.
 */
import type { FeedName, FeedResponse, SearchResponse } from "../../../../../../packages/ranking/src/types";
import type { PlaceRatings as RatingsSchema, PopularDishes as DishesSchema, Take as TakeT } from "../../../../../../apps/api/src/modules/takes/contract";

export type { FeedName, FeedResponse, SearchResponse };

/** B25's twelve feeds (packages/ranking FEEDS), kept in step by a test. */
export const FEED_NAMES = [
  "for_you", "friends", "nearby", "trending", "collections", "right_now", "events_tonight", "new_this_week", "opening_soon",
  "this_weekend", "business_this_month", "deals",
] as const satisfies readonly FeedName[];
export type { FeedItem, SearchResult } from "../../../../../../packages/ranking/src/types";
export type Take = TakeT;
export type PlaceRatings = (typeof RatingsSchema)["_output"];
export type TakeList = { takes: Take[]; nextBefore: string | null };
/** T31 "Popular here": a place's dishes ranked by Takes that tag them. */
export type PopularDishes = (typeof DishesSchema)["_output"];

export type MenuItem = {
  id: string;
  name: string;
  section: string | null;
  priceMinor: number | null;
  currency: string | null;
  dietLabels: string[];
  /** Only filled when the venue confirmed the allergens (allergensConfirmed). */
  allergens: string[];
  mayContain: string[];
  allergensConfirmed: boolean;
};
export type Menu = {
  source: "venue_upload" | "venue_site";
  fetchedAt: string;
  confirmedByVenueAt: string | null;
  items: MenuItem[];
};
export type MenuResponse = { menu: Menu | null };

export type ListingReportReason = "wrong_info" | "closed" | "duplicate" | "unsafe" | "offensive" | "other";

export interface HubRoute {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  /** Who asked for it to be added to packages/contracts. */
  owner: "B09" | "B25" | "B30";
}

export const hubRoutes = {
  // B25 (proposed query names: see searchQuery in feeds.ts). `GET /feeds/:feed` is in packages/contracts now.
  search: { method: "GET", path: "/search", owner: "B25" },
  // B30
  getPlaceRatings: { method: "GET", path: "/places/:placeId/ratings", owner: "B30" },
  listPlaceTakes: { method: "GET", path: "/places/:placeId/takes", owner: "B30" },
  getPopularDishes: { method: "GET", path: "/places/:placeId/dishes", owner: "B30" },
  listEventTakes: { method: "GET", path: "/events/:eventId/takes", owner: "B30" },
  createReport: { method: "POST", path: "/reports", owner: "B30" },
  // B09 (proposed)
  getPlaceMenu: { method: "GET", path: "/places/:placeId/menu", owner: "B09" },
} as const satisfies Record<string, HubRoute>;

export type HubRouteName = keyof typeof hubRoutes;

export interface HubResponses {
  search: SearchResponse;
  getPlaceRatings: PlaceRatings;
  listPlaceTakes: TakeList;
  getPopularDishes: PopularDishes;
  listEventTakes: TakeList;
  createReport: { report: { id: string; status: string; createdAt: string } };
  getPlaceMenu: MenuResponse;
}
