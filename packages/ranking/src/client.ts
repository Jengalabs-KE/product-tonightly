import { DEFAULT_FACTORS, timeBand } from "@tonightly/geo";
import type { Queryable } from "./db.js";
import type { EmbeddingProvider } from "./embeddings/provider.js";
import { applyMixPages, soldOutLast, type MixRules } from "./mix.js";
import { parseQuery, type Vocabulary } from "./query.js";
import type {
  ExtraLimits,
  FeedItem,
  FeedName,
  FeedRequest,
  FeedResponse,
  ParsedQuery,
  SearchRequest,
  SearchResponse,
  SearchResult,
  Where,
} from "./types.js";
import { FEEDS } from "./types.js";

/**
 * Search and feeds for the API. One client per process; it caches the city's vocabulary and mix
 * settings for a few minutes. Every call needs the caller's ID from a checked session (or null when
 * signed out): the database applies that person's hard limits itself.
 */
export interface RankingOptions {
  db: Queryable;
  /** Embeds the query text for meaning search. Optional; without it search is text and trigram only. */
  embedder?: EmbeddingProvider;
  /** How long to wait for the query embedding before searching without it. */
  embedTimeoutMs?: number;
  cacheMs?: number;
  now?: () => Date;
}

export interface RankingSettings {
  mix: {
    page?: number;
    for_you?: Record<string, number>;
    friends?: Record<string, number>;
    nearby?: Record<string, number>;
    this_weekend?: Record<string, number>;
  } | null;
}

const MIXED: Partial<Record<FeedName, true>> = { for_you: true, friends: true, nearby: true, this_weekend: true };
const ORDERED_IN_DB: Partial<Record<FeedName, true>> = { opening_soon: true, deals: true };

function iso(d: Date | string | undefined): string | undefined {
  if (d === undefined) return undefined;
  const t = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(t.getTime())) throw new RangeError("invalid date");
  return t.toISOString();
}

function limitsJson(l: ExtraLimits | undefined): Record<string, unknown> | undefined {
  if (!l) return undefined;
  return {
    diets: l.diets,
    allergies: l.allergies,
    not_tonight: l.notTonight,
    max_price_minor: l.maxPriceMinor,
    group_size: l.groupSize,
    min_age: l.minAge,
  };
}

/** Travel speed for the moment asked about, from packages/geo's Nairobi time bands. */
export function travelFor(at: Date): { speed_kmh: number; overhead_min: number; detour: number } {
  const f = DEFAULT_FACTORS;
  return { speed_kmh: f.speedKmh[timeBand(at)], overhead_min: f.overheadMinutes, detour: (f.detourShort + f.detourLong) / 2 };
}

function whereJson(w: Where, now: Date): Record<string, unknown> {
  const at = w.at ? new Date(iso(w.at)!) : now;
  return {
    at: at.toISOString(),
    city: w.city,
    lat: w.lat,
    lng: w.lng,
    plan_id: w.planId,
    travel: travelFor(at),
  };
}

function strip<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0))) as T;
}

export function createRanking(opts: RankingOptions) {
  const db = opts.db;
  const cacheMs = opts.cacheMs ?? 5 * 60_000;
  const now = opts.now ?? (() => new Date());
  const vocabCache = new Map<string, { at: number; v: Vocabulary }>();
  const settingsCache = new Map<string, { at: number; s: RankingSettings }>();

  async function vocabulary(city = "nairobi"): Promise<Vocabulary> {
    const hit = vocabCache.get(city);
    if (hit && Date.now() - hit.at < cacheMs) return hit.v;
    const v = (await db.query<{ v: Vocabulary }>("select ranking.vocabulary($1) as v", [city])).rows[0]?.v ?? { areas: [], tags: [], categories: [], subcategories: [] };
    vocabCache.set(city, { at: Date.now(), v });
    return v;
  }

  async function settings(city = "nairobi"): Promise<RankingSettings> {
    const hit = settingsCache.get(city);
    if (hit && Date.now() - hit.at < cacheMs) return hit.s;
    const s = (await db.query<{ s: RankingSettings }>("select ranking.settings($1) as s", [city])).rows[0]?.s ?? { mix: null };
    settingsCache.set(city, { at: Date.now(), s });
    return s;
  }

  async function embedQuery(text: string): Promise<number[] | undefined> {
    if (!opts.embedder || text.trim().length < 2) return undefined;
    const timeout = new Promise<undefined>((r) => setTimeout(() => r(undefined), opts.embedTimeoutMs ?? 250));
    try {
      const v = await Promise.race([opts.embedder.embed([text], "query").then((x) => x[0]), timeout]);
      return v && v.length === opts.embedder.dims ? v : undefined;
    } catch {
      return undefined; // search still works on text
    }
  }

  async function search(viewerId: string | null, req: SearchRequest): Promise<SearchResponse> {
    const started = Date.now();
    const clock = now();
    const f = req.filters ?? {};
    let understood: ParsedQuery = { text: req.q ?? "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] };
    if (req.q && req.parse !== false) understood = parseQuery(req.q, await vocabulary(req.city));
    const at = req.at ? new Date(iso(req.at)!) : clock;
    const kinds = req.kinds ?? understood.kinds ?? ["place", "event"];
    const limit = Math.min(Math.max(req.limit ?? 20, 1), 50);
    const offset = Math.min(Math.max(req.offset ?? 0, 0), 500);
    const filters = strip({
      categories: f.categories ?? understood.categories,
      subcategories: f.subcategories,
      tags_all: f.tagsAll,
      tags_any: [...new Set([...(f.tagsAny ?? []), ...understood.tags])],
      area_ids: f.areaIds ?? understood.areaIds,
      radius_km: f.radiusKm,
      max_travel_min: f.maxTravelMin,
      open_now: f.openNow ?? understood.openNow,
      open_at: iso(f.openAt),
      open_for_min: f.openForMin,
      min_rating: f.minRating,
      max_price_minor: f.maxPriceMinor ?? understood.maxPriceMinor,
      max_price_band: f.maxPriceBand,
      diets: f.diets,
      allergen_free: f.allergenFree,
      bookable: f.bookable,
      from: iso(f.from),
      to: iso(f.to) ?? (understood.tonight ? tonightEnd(at).toISOString() : undefined),
    });
    const qEmbedding = await embedQuery(understood.text);
    const boost = strip({ subcategories: understood.subcategories, categories: understood.boostCategories });
    const run = async (flt: Record<string, unknown>, text = understood.text) => {
      const body = strip({
        ...whereJson({ ...req, at }, clock),
        q: text,
        q_embedding: text ? qEmbedding : undefined,
        boost: Object.keys(boost).length ? boost : undefined,
        kinds,
        filters: flt,
        limits: limitsJson(req.limits),
        limit,
        offset,
      });
      const rows = (await db.query<SearchResult>(
        "select kind, id, score, relevance, parts, flags, display from ranking.search($1, $2::jsonb)",
        [viewerId, JSON.stringify(body)])).rows;
      return rows.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    };
    let rows = await run(filters);
    // An area the parser read from the words (not a chip the person picked) is relaxed when it
    // leaves almost nothing; the cards say they are outside it.
    if (rows.length < 3 && !f.areaIds && understood.areaIds.length > 0) {
      const rest: Record<string, unknown> = { ...filters };
      delete rest.area_ids;
      const wider = (await run(rest)).filter((r) => !rows.some((x) => x.id === r.id));
      rows = [...rows, ...wider.map((r) => ({ ...r, flags: [...r.flags, "outside_area"] }))];
    }
    // Words that matched nothing, with filters that say enough ("dinner under 2k westlands"):
    // show what fits the filters, and say the words were not matched.
    const hasFilters = ["area_ids", "max_price_minor", "categories", "tags_all", "open_now", "diets", "allergen_free"].some((k) => k in filters);
    if (rows.length === 0 && understood.text && hasFilters) {
      rows = (await run(filters, "")).map((r) => ({ ...r, flags: [...r.flags, "words_not_matched"] }));
    }
    const merged = kinds.length > 1 ? rows.slice(offset, offset + limit) : rows.slice(0, limit);
    return { results: merged, understood, tookMs: Date.now() - started };
  }

  async function feed(viewerId: string | null, name: FeedName, req: FeedRequest = {}): Promise<FeedResponse> {
    if (!FEEDS.includes(name)) throw new RangeError(`unknown feed ${name}`);
    const started = Date.now();
    const clock = now();
    const s = await settings(req.city);
    const pageSize = Math.min(Math.max(req.pageSize ?? (MIXED[name] ? (s.mix?.page ?? 10) : 20), 1), 50);
    const page = Math.min(Math.max(req.page ?? 0, 0), 30);
    const fetch = Math.min(300, Math.max(100, (page + 2) * pageSize * 3));
    const body = strip({
      ...whereJson(req, clock),
      limits: limitsJson(req.limits),
      limit: fetch,
      radius_km: req.radiusKm,
      max_travel_min: req.maxTravelMin,
      include_weekend: req.includeWeekend,
      collection_id: req.collectionId,
      occasion: req.occasion,
    });
    const rows = (await db.query<FeedItem>(
      "select kind, id, score, parts, flags, reason, display, mix from ranking.feed($1, $2, $3::jsonb)",
      [viewerId, name, JSON.stringify(body)])).rows;
    // Opening soon (by date) and Deals (soonest expiry) come ordered from the database; the rest by score.
    let items = ORDERED_IN_DB[name] ? rows : [...rows].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    const mix = s.mix ?? {};
    const rules = mixRules(name, pageSize, mix);
    if (name === "events_tonight") items = soldOutLast(items);
    // Pages come from the mix rules when the feed has them, so every page keeps the rules.
    let pages: FeedItem[][];
    if (rules) {
      pages = applyMixPages(items, rules, page + 2);
      if (name === "this_weekend") pages = pages.map(soldOutLast);
    } else {
      pages = [];
      for (let i = 0; i < items.length && pages.length < page + 2; i += pageSize) pages.push(items.slice(i, i + pageSize));
    }
    const slice = pages[page] ?? [];
    const out: FeedResponse = { feed: name, items: slice, page, hasMore: (pages[page + 1]?.length ?? 0) > 0, tookMs: 0 };
    if (name === "for_you" && rows.some((r) => r.parts?.cold_start === true)) out.coldStart = "new_user";
    if (name === "friends" && rows.some((r) => r.reason?.cold_start === "no_follows")) {
      out.coldStart = "no_follows";
      out.prompt = "start_plan";
    }
    out.tookMs = Date.now() - started;
    return out;
  }

  return { search, feed, vocabulary, settings };
}

export type Ranking = ReturnType<typeof createRanking>;

export function mixRules(name: FeedName, page: number, mix: NonNullable<RankingSettings["mix"]>): MixRules | null {
  const m = (k: keyof NonNullable<RankingSettings["mix"]>) => (mix[k] ?? {}) as Record<string, number>;
  switch (name) {
    case "for_you":
      return {
        page,
        minNewToYou: m("for_you").min_new_to_you ?? 2,
        maxEvents: m("for_you").max_events ?? 2,
        maxLists: m("for_you").max_lists ?? 1,
        minNewPlaces: m("for_you").min_new_places ?? 1,
        minOutsideTop3: m("for_you").min_outside_top3 ?? 1,
        proportional: true,
      };
    case "friends":
      return { page, maxPerAuthor: m("friends").max_per_author ?? 3 };
    case "nearby":
      return { page, minNewPlaces: m("nearby").min_new_places ?? 1 };
    case "this_weekend":
      return { page, minOutsideTop3: m("this_weekend").min_outside_top3 ?? 1, proportional: true };
    default:
      return null;
  }
}

/** 05:00 the next morning in Nairobi (UTC+3, no daylight saving). */
export function tonightEnd(at: Date): Date {
  const local = new Date(at.getTime() + 3 * 3600_000);
  const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  const end = new Date(day.getTime() + (local.getUTCHours() < 5 ? 0 : 1) * 86_400_000 + 5 * 3600_000 - 3 * 3600_000);
  return end;
}
