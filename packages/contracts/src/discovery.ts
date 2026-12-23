import { z } from "zod";
import { AreaAdvisory } from "./advisory";
import { IsoTime, Uuid } from "./common";

/**
 * Search and feeds (B25's ranking, wired by B42). The shapes follow `packages/ranking/src/types.ts`
 * (SearchRequest, FeedRequest, SearchResponse, FeedResponse), flattened into query strings.
 *
 * Lists in a query are comma-separated (`categories=food,drinks`): a query string carries one value
 * per name. Booleans are `true`/`false` (or `1`/`0`).
 */

/** B25's twelve feeds (packages/ranking FEEDS; an API test keeps the two lists equal). */
export const FEED_NAMES = [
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
export const FeedName = z.enum(FEED_NAMES);
export type FeedName = z.infer<typeof FeedName>;

/**
 * The vibe tags (pt26, plan/17 T26): a short list people put on a Take, shown on the place page and
 * used as Explore chips. Each is a shared tag that already existed; `label` is what the apps show.
 */
export const VIBE_TAGS = [
  { slug: "good-for-dates", label: "Date night" },
  { slug: "chill", label: "Chill" },
  { slug: "with-friends", label: "With friends" },
  { slug: "quick-bite", label: "Quick bite" },
] as const;
export type VibeSlug = (typeof VIBE_TAGS)[number]["slug"];
export const VibeSlug = z.enum(VIBE_TAGS.map((v) => v.slug) as [VibeSlug, ...VibeSlug[]]);

const Slug = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, "a lower-case word");
const Word = z.string().trim().min(1).max(40);

/** "a,b,c" → ["a","b","c"], each checked; at most `max` items. */
const csv = <T extends z.ZodType<unknown, string>>(item: T, max = 12) =>
  z
    .string()
    .max(600)
    .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(item).min(1).max(max));

const QBool = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");
const Lat = z.coerce.number().min(-90).max(90);
const Lng = z.coerce.number().min(-180).max(180);

export const POINT_FROM = ["device", "area", "map_pick"] as const;
export const PointFrom = z.enum(POINT_FROM);
export type PointFrom = z.infer<typeof PointFrom>;

/** Where to rank for. `lat`/`lng` only with the person's location consent (the app decides). */
const WhereFields = {
  city: Slug.optional(),
  lat: Lat.optional(),
  lng: Lng.optional(),
  /**
   * Where `lat`/`lng` came from: `device` (the device's own position), `area` (the centre of an area
   * the person picked) or `map_pick` (a pin the person dropped). Missing means `device` (fail closed).
   * Location consent drops only a `device` point. The server reads it and never passes it on.
   */
  pointFrom: PointFrom.optional(),
  /** A Plan: the hard limits of every member who is in. Signed-in members of the Plan only. */
  planId: Uuid.optional(),
  /** The moment to rank for; defaults to now. */
  at: IsoTime.optional(),
};

const bothOrNeither = (q: { lat?: number; lng?: number }) => (q.lat === undefined) === (q.lng === undefined);
const LAT_LNG = { message: "send lat and lng together", path: ["lat"] };

export const SearchQuery = z
  .strictObject({
    ...WhereFields,
    q: z.string().trim().min(1).max(120).optional(),
    kinds: csv(z.enum(["place", "event"]), 2).optional(),
    categories: csv(Slug).optional(),
    subcategories: csv(Word).optional(),
    /** Must have every one of these tags (tag chips). */
    tags: csv(Word).optional(),
    /** Vibe chips: places whose live Takes carry every one of these (places only). */
    vibes: csv(VibeSlug, VIBE_TAGS.length).optional(),
    areaIds: csv(Uuid).optional(),
    radiusKm: z.coerce.number().min(0.1).max(100).optional(),
    maxTravelMin: z.coerce.number().int().min(1).max(240).optional(),
    openNow: QBool.optional(),
    /** Going-out only: leave everyday places (category "other") out. Not a filter on its own; events are not touched. */
    goingOut: QBool.optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    maxPriceMinor: z.coerce.number().int().min(0).max(100_000_000).optional(),
    maxPriceBand: z.coerce.number().int().min(1).max(4).optional(),
    diets: csv(Word).optional(),
    allergenFree: csv(Word).optional(),
    bookable: QBool.optional(),
    from: IsoTime.optional(),
    to: IsoTime.optional(),
    limit: z.coerce.number().int().min(1).max(49).default(20),
    offset: z.coerce.number().int().min(0).max(500).default(0),
  })
  .refine(bothOrNeither, LAT_LNG)
  .refine((q) => !q.from || !q.to || Date.parse(q.to) > Date.parse(q.from), { message: "to must be after from", path: ["to"] });

export const FeedParams = z.strictObject({ feed: FeedName });

export const FeedQuery = z
  .strictObject({
    ...WhereFields,
    page: z.coerce.number().int().min(0).max(50).default(0),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
    radiusKm: z.coerce.number().min(0.1).max(100).optional(),
    maxTravelMin: z.coerce.number().int().min(1).max(240).optional(),
    includeWeekend: QBool.optional(),
    collectionId: Uuid.optional(),
    occasion: Slug.optional(),
    /** One area of the city (ps25). An area of another city gives an empty feed. Missing: every area. */
    areaId: Uuid.optional(),
  })
  .refine(bothOrNeither, LAT_LNG);

const Bag = z.record(z.string(), z.unknown());

/** One card. `display` holds what the app shows; `flags` what it must show ("18+", "unconfirmed:diet:vegetarian"). */
const RankedRow = z.object({
  kind: z.enum(["place", "event", "list", "take", "visit", "deal"]),
  id: Uuid,
  score: z.number(),
  parts: Bag,
  flags: z.array(z.string()),
  display: Bag,
});

/**
 * The one engine's match for a card (plan/19 3b.2, T23): a 0 to 1 score, a one-line reason from
 * facts we hold ("4 friends saved it · near you · open now") and the signals behind it. Optional:
 * cards from feeds the engine does not order have none.
 */
export const EngineSignals = z.object({
  fit: z.number(),
  distance: z.number().nullable(),
  distanceKm: z.number().nullable(),
  open: z.boolean().nullable(),
  taste: z.number().nullable(),
  trending: z.number().nullable(),
  friends: z.number().nullable(),
  budget: z.number().nullable(),
  quality: z.number().nullable(),
});
export const EngineMatch = z.object({ score: z.number(), reason: z.string(), signals: EngineSignals });

export const SearchResult = RankedRow.extend({ kind: z.enum(["place", "event"]), relevance: z.number().nullable() });

export const ParsedQuery = z.object({
  text: z.string(),
  areaIds: z.array(Uuid),
  areas: z.array(z.string()),
  categories: z.array(z.string()),
  boostCategories: z.array(z.string()),
  subcategories: z.array(z.string()),
  tags: z.array(z.string()),
  diets: z.array(z.string()),
  maxPriceMinor: z.number().optional(),
  openNow: z.boolean().optional(),
  tonight: z.boolean().optional(),
  kinds: z.array(z.enum(["place", "event"])).optional(),
  corrections: z.array(z.object({ from: z.string(), to: z.string() })),
});

export const SearchResponse = z.object({
  results: z.array(SearchResult),
  /** What the words were read as, so the app can show the chips it applied. */
  understood: ParsedQuery,
  hasMore: z.boolean(),
  tookMs: z.number(),
  /** Area advisories on at the search's time (`at`, else now); a hidden area's results are left out. */
  advisories: z.array(AreaAdvisory).optional(),
});

/** Facts the mix rules used (B25 MixFacts). */
const MixFacts = z.object({
  category: z.string().optional(),
  new_to_viewer: z.boolean().optional(),
  new_place: z.boolean().optional(),
  curated: z.boolean().optional(),
  outside_top3: z.boolean().optional(),
  author: z.string().nullable().optional(),
  sold_out: z.boolean().optional(),
});

export const FeedItem = RankedRow.extend({ reason: Bag, mix: MixFacts, match: EngineMatch.optional() });

export const FeedResponse = z.object({
  feed: FeedName,
  items: z.array(FeedItem),
  page: z.number().int(),
  hasMore: z.boolean(),
  coldStart: z.enum(["new_user", "no_follows"]).optional(),
  prompt: z.string().optional(),
  tookMs: z.number(),
  /** Area advisories on at the feed's time (`at`, else now); a hidden area's cards are left out. */
  advisories: z.array(AreaAdvisory).optional(),
});

/** "Pitch a spot" ideas for a Plan, from the one engine (plan/19 3b.2). Group-level facts only. */
export const PitchIdea = z.object({
  kind: z.enum(["place", "event"]),
  id: Uuid,
  name: z.string(),
  area: z.string().nullable(),
  category: z.string(),
  pricePerHeadKes: z.number().int().nullable(),
  /** Group-level flags ("hours not confirmed"); never whose need. */
  flags: z.array(z.string()),
  match: EngineMatch,
});
export const PitchIdeas = z.object({ ideas: z.array(PitchIdea), advisories: z.array(z.string()) });

// Today (plan/17 F7, T22, T24; plan/19 step 3) ----------------------------------------------------

export const TODAY_CHIP_KEYS = ["right_now", "tonight", "tomorrow", "weekend", "late"] as const;
export const TODAY_ROW_KEYS = ["right_now", "trending_near", "social", "whats_on", "picks", "new_rising", "reliable", "visited", "want_to_go"] as const;

export const TodayQuery = z
  .strictObject({
    ...WhereFields,
    /** One area of the city (T25 area switcher). Missing: every area. */
    areaId: Uuid.optional(),
    /** The time chip. Missing: the one the city clock suggests. */
    chip: z.enum(TODAY_CHIP_KEYS).optional(),
  })
  .refine(bothOrNeither, LAT_LNG);

/** One card in a Today row. `match` is the one engine's score and reason; `facts` are real counts only. */
export const TodayCard = z.object({
  kind: z.enum(["place", "event"]),
  id: Uuid,
  name: z.string(),
  area: z.string().nullable(),
  category: z.string(),
  startsAt: IsoTime.nullable(),
  priceFromKes: z.number().int().nullable(),
  flags: z.array(z.string()),
  match: EngineMatch.nullable(),
  /** Counts we hold, each with its source ("12 saves on Plansy", "4 public mentions"). Never invented. */
  facts: z.array(z.string()),
  /** The last real check: of a place by a person or the venue, of an event against its source. Null: never. */
  checkedAt: IsoTime.nullable().optional(),
});

export const TodayRow = z.object({
  key: z.enum(TODAY_ROW_KEYS),
  title: z.string(),
  cards: z.array(TodayCard),
  /** Said when the row has no cards (never made-up cards). */
  empty: z.string().nullable(),
  /** The row could not be read this time: the screen shows its own error line and a retry. */
  failed: z.boolean(),
});

/** What the hourly trend run last did: the hour the listed counts are from, and whether it is switched off. */
export const TodayTrends = z.object({ countedAt: IsoTime.nullable(), paused: z.boolean() });
export type TodayTrends = z.infer<typeof TodayTrends>;

export const TodayResponse = z.object({
  at: IsoTime,
  chip: z.enum(TODAY_CHIP_KEYS),
  chips: z.array(z.object({ key: z.enum(TODAY_CHIP_KEYS), label: z.string() })),
  rows: z.array(TodayRow),
  /** Area advisories on at that time; a hidden area's cards are left out. */
  advisories: z.array(AreaAdvisory),
  /** True when a position was used (location consent on); false when the area or the city centre was. */
  usedPosition: z.boolean(),
  /** True when personal rows (friends, for you, visited, want to go) were allowed. */
  personal: z.boolean(),
  /** Missing when the trend run could not be read: the screens then claim nothing about it. */
  trends: TodayTrends.optional(),
});
export type TodayCard = z.infer<typeof TodayCard>;
export type TodayRow = z.infer<typeof TodayRow>;
export type TodayResponse = z.infer<typeof TodayResponse>;
