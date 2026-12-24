/**
 * Request and response shapes for search and feeds.
 *
 * These belong in `packages/contracts` (owned by B09). That package is not on `main` yet, so they
 * live here for now, written to the contract style in plan/01 (typed request and response shapes
 * shared by the API and the apps). B09 copies them into contracts and this file re-exports them.
 */

export type Uuid = string;

/** What the API knows about the caller. `viewerId` is null when signed out. */
export interface Viewer {
  viewerId: Uuid | null;
}

/** Limits a request can add. It can never remove what the person's profile or the Plan already sets. */
export interface ExtraLimits {
  diets?: string[];
  allergies?: string[];
  notTonight?: string[];
  maxPriceMinor?: number;
  groupSize?: number;
  minAge?: number;
}

export interface Where {
  /** City slug. Defaults to the person's city, then the first launched city. */
  city?: string;
  /** Device location, sent only with location consent. */
  lat?: number;
  lng?: number;
  /** Plan context: the hard limits of every member who is in. The API checks membership. */
  planId?: Uuid;
  /** The moment to rank for. Defaults to now. */
  at?: Date | string;
}

export interface SearchFilters {
  categories?: string[];
  /** Cuisine or venue type ("sushi", "rooftop", "nyama choma"). */
  subcategories?: string[];
  /** Must have every one of these tags (B4 tag chips). */
  tagsAll?: string[];
  /** Boost places with these tags. */
  tagsAny?: string[];
  /** Vibe chips (pt26): the place's live Takes carry every one of these tag slugs. Places only. */
  vibes?: string[];
  areaIds?: Uuid[];
  radiusKm?: number;
  maxTravelMin?: number;
  openNow?: boolean;
  /** Leave everyday places (category "other") out. Places only. Not a filter on its own. */
  goingOut?: boolean;
  openAt?: Date | string;
  openForMin?: number;
  /** 0–5: the rating people see (from Takes). A place with no shown rating is left out (pt26). */
  minRating?: number;
  maxPriceMinor?: number;
  maxPriceBand?: 1 | 2 | 3 | 4;
  /** A diet chip: needs a confirmed yes ("Vegetarian"). */
  diets?: string[];
  /** An allergen chip: needs a venue-confirmed safe dish ("Nut-free"). */
  allergenFree?: string[];
  bookable?: boolean;
  /** Events window. Defaults to 3 hours ago until 60 days ahead. */
  from?: Date | string;
  to?: Date | string;
}

export type ItemKind = "place" | "event" | "list" | "take" | "visit" | "deal";

export interface SearchRequest extends Where {
  q?: string;
  kinds?: ("place" | "event")[];
  filters?: SearchFilters;
  limits?: ExtraLimits;
  limit?: number;
  offset?: number;
  /** Parse words like "Westlands", "under 2k", "vegetarian" into filters (default true). */
  parse?: boolean;
}

/** A flag the card must show. `unconfirmed:diet:vegetarian` means "vegetarian options not confirmed". */
export type Flag = string;

export interface PlaceDisplay {
  name: string;
  /** The last check by a person or the venue; left out when there was none. */
  verified_at?: string;
  category: string;
  subcategory?: string;
  area?: string;
  lat: number;
  lng: number;
  distance_km?: number;
  travel_min?: number;
  /** Where the distance is measured from: device, plan_area, home or city. */
  from?: "device" | "plan_area" | "home" | "city";
  price_band?: number;
  price_per_head_minor?: number;
  currency?: string;
  status: string;
  booking_method?: string;
  is_claimed?: boolean;
  /** Tonightly rating, only once enough Takes exist. Otherwise "New on Tonightly". */
  rating?: number;
  take_count: number;
  open_now?: boolean;
  checked_at?: string;
  source?: string;
  is_new?: boolean;
  [extra: string]: unknown;
}

export interface EventDisplay {
  title: string;
  category: string;
  starts_at: string;
  ends_at?: string;
  venue?: string;
  place_id?: Uuid;
  area?: string;
  distance_km?: number;
  travel_min?: number;
  price_from_minor?: number;
  currency?: string;
  ticket_url?: string;
  status: string;
  label: "verified" | "found" | "unconfirmed";
  checked_at?: string;
  age_limit?: number;
  organiser?: string;
  [extra: string]: unknown;
}

export interface ResultRow {
  kind: ItemKind;
  id: Uuid;
  score: number;
  /** The weighted parts behind the score, for tuning and "why this". */
  parts: Record<string, unknown>;
  flags: Flag[];
  display: Record<string, unknown>;
}

export interface SearchResult extends ResultRow {
  kind: "place" | "event";
  relevance: number | null;
}

export interface SearchResponse {
  results: SearchResult[];
  /** What the parser understood, so the app can show the chips it applied. */
  understood: ParsedQuery;
  /** More results after this page (ask again with offset + limit). */
  hasMore: boolean;
  tookMs: number;
}

export const FEEDS = [
  "for_you",
  "friends",
  "nearby",
  "trending",
  "collections",
  "right_now",
  "events_tonight",
  "new_this_week",
  "opening_soon",
  "this_weekend",
  "business_this_month",
  "deals",
] as const;
export type FeedName = (typeof FEEDS)[number];

export interface FeedRequest extends Where {
  limits?: ExtraLimits;
  /** Cards per page (default 10 for mixed feeds, 20 otherwise). */
  pageSize?: number;
  /** Zero-based page. */
  page?: number;
  /** Nearby radius. */
  radiusKm?: number;
  /** Right Now travel limit (default 30). */
  maxTravelMin?: number;
  /** Events tonight: also this weekend. */
  includeWeekend?: boolean;
  /** Collections: one collection, or every place for an occasion tag. */
  collectionId?: Uuid;
  occasion?: string;
  /** True: bars and clubs are wanted. Otherwise the feeds we fill ourselves leave them out (engine/nightlife.ts). */
  nightlife?: boolean;
  /** One area of the city (ps25); an area of another city gives an empty feed. Missing: every area. */
  areaId?: Uuid;
}

export interface FeedItem extends ResultRow {
  reason: Record<string, unknown>;
  mix: MixFacts;
}

export interface MixFacts {
  category?: string;
  new_to_viewer?: boolean;
  new_place?: boolean;
  curated?: boolean;
  outside_top3?: boolean;
  author?: Uuid | null;
  sold_out?: boolean;
}

export interface FeedResponse {
  feed: FeedName;
  items: FeedItem[];
  page: number;
  hasMore: boolean;
  /** Set when the feed is in a cold-start mode (docs/product/05). */
  coldStart?: "new_user" | "no_follows";
  /** A prompt for the app to show with the feed ("start_plan"). */
  prompt?: string;
  tookMs: number;
}

export interface ParsedQuery {
  /** The words left for text search. */
  text: string;
  areaIds: Uuid[];
  areas: string[];
  categories: string[];
  /** Categories the words lean to ("dinner" → food). A lift, not a filter. */
  boostCategories: string[];
  subcategories: string[];
  tags: string[];
  diets: string[];
  maxPriceMinor?: number;
  openNow?: boolean;
  tonight?: boolean;
  kinds?: ("place" | "event")[];
  /** Words corrected to a known word ("resturant" → "restaurant"). */
  corrections: { from: string; to: string }[];
}
