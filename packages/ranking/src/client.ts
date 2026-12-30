import { DEFAULT_FACTORS, timeBand } from "@tonightly/geo";
import { readBuzzLabels, readBuzzSources, type BuzzLabel, type BuzzSource } from "./buzz.js";
import type { Queryable } from "./db.js";
import type { EmbeddingProvider } from "./embeddings/provider.js";
import { isDrinksOffer, isNightlifeRow } from "./engine/nightlife.js";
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
  embedding?: { model?: string; dims?: number } | null;
  mix: {
    page?: number;
    for_you?: Record<string, number>;
    friends?: Record<string, number>;
    nearby?: Record<string, number>;
    this_weekend?: Record<string, number>;
  } | null;
}

const MIXED: Partial<Record<FeedName, true>> = { for_you: true, friends: true, nearby: true, this_weekend: true };
// Ordered in the database: Opening soon (by date), Deals (soonest expiry), Right Now (known-open first).
const ORDERED_IN_DB: Partial<Record<FeedName, true>> = { opening_soon: true, deals: true, right_now: true };

/** The feeds we fill ourselves. Friends, a team's collection and Business show what people chose. */
const OUR_FEEDS = new Set<FeedName>(["for_you", "nearby", "trending", "right_now", "events_tonight", "new_this_week", "opening_soon", "this_weekend"]);

const textOf = (v: unknown): string | null => (typeof v === "string" ? v : null);

/**
 * Filters only places have, by their names in the database call (`place_only` in ranking.search). With
 * one of them on, the database leaves events out and skips the earlier rows itself.
 */
function placesOnly(flt: Record<string, unknown>): boolean {
  const on = (k: string) => (flt[k] as unknown[] | undefined)?.length;
  return Boolean(on("tags_all") || on("vibes") || on("diets") || on("allergen_free") || flt.bookable === true || Number(flt.min_rating) > 0 || Number(flt.max_price_band) > 0);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  async function embedQuery(text: string, city?: string): Promise<number[] | undefined> {
    if (!opts.embedder || text.trim().length < 2) return undefined;
    // Vectors from another model than the stored ones would be meaningless: skip them.
    const model = (await settings(city)).embedding?.model;
    if (model !== opts.embedder.model) return undefined;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.embedTimeoutMs ?? 250);
    try {
      const v = await Promise.race([
        opts.embedder.embed([text], "query").then((x) => x[0]),
        new Promise<undefined>((r) => ctl.signal.addEventListener("abort", () => r(undefined))),
      ]);
      return v && v.length === opts.embedder.dims ? v : undefined;
    } catch {
      return undefined; // search still works on text
    } finally {
      clearTimeout(timer);
    }
  }

  async function search(viewerId: string | null, req: SearchRequest): Promise<SearchResponse> {
    const started = Date.now();
    const clock = now();
    const f = req.filters ?? {};
    let understood: ParsedQuery = { text: req.q ?? "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] };
    if (req.q && req.parse !== false) understood = parseQuery(req.q, await vocabulary(req.city));
    const at = req.at ? new Date(iso(req.at)!) : clock;
    // Each kind once; none named means both.
    const named = [...new Set(req.kinds ?? understood.kinds ?? [])];
    const kinds: ("place" | "event")[] = named.length ? named : ["place", "event"];
    const limit = Math.min(Math.max(Math.floor(req.limit ?? 20), 1), 49);
    const offset = Math.min(Math.max(Math.floor(req.offset ?? 0), 0), 500);
    const filters = strip({
      categories: f.categories ?? understood.categories,
      subcategories: f.subcategories,
      tags_all: f.tagsAll,
      tags_any: [...new Set([...(f.tagsAny ?? []), ...understood.tags])],
      vibes: f.vibes,
      area_ids: f.areaIds ?? understood.areaIds,
      radius_km: f.radiusKm,
      max_travel_min: f.maxTravelMin,
      open_now: f.openNow ?? understood.openNow,
      going_out: f.goingOut || undefined,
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
    const boost = strip({ subcategories: understood.subcategories, categories: understood.boostCategories });
    // One database call for rows [off, off + lim) of the merged list.
    const run = async (flt: Record<string, unknown>, text: string, off: number, lim: number, vec?: number[], exclude?: string[]) => {
      // Ask for one kind when only one can match, so it is known here who skips the earlier rows.
      const asked = kinds.length > 1 && placesOnly(flt) ? kinds.filter((k) => k !== "event") : kinds;
      const body = strip({
        exclude_ids: exclude,
        ...whereJson({ ...req, at }, clock),
        q: text,
        q_embedding: text ? vec : undefined,
        boost: Object.keys(boost).length ? boost : undefined,
        kinds: asked,
        filters: flt,
        limits: limitsJson(req.limits),
        limit: lim,
        offset: off,
      });
      // The whole score: as `real` it is sent with six digits, and near-equal rows would look equal here.
      const rows = (await db.query<SearchResult>(
        "select kind, id, score::float8 as score, relevance, parts, flags, display from ranking.search($1, $2::jsonb)",
        [viewerId, JSON.stringify(body)])).rows;
      // One kind: the page as the database cut and ordered it. Two kinds come as two lists from the
      // start, each in order: merge them by the database's own order (score, then ID), then cut.
      if (asked.length === 1) return rows;
      return rows.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(off, off + lim);
    };
    const text = understood.text;
    // Every decision is taken on the first page, so later pages continue the same list.
    // At least 3 rows, so the "almost nothing in this area" test means the same for a one-pick caller.
    const first = await run(filters, text, 0, Math.max(limit + 1, 3));
    const hasFilters = ["area_ids", "max_price_minor", "categories", "tags_all", "vibes", "open_now", "diets", "allergen_free"].some((k) => k in filters);
    let results: SearchResult[];
    let more: boolean;
    const fallback = async () => {
      // Words that matched nothing, with filters that say enough ("dinner under 2k westlands"):
      // show what fits the filters, and say the words were not matched.
      const rows = (await run(filters, "", offset, limit + 1)).map((r) => ({ ...r, flags: [...r.flags, "words_not_matched"] }));
      return { rows: rows.slice(0, limit), more: rows.length > limit };
    };
    if (first.length < 3 && !f.areaIds && understood.areaIds.length > 0) {
      // An area read from the words (not a chip) is relaxed when it leaves almost nothing; the extra
      // cards say they are outside it. The list is the area's own results, then everything else (the
      // database leaves those out).
      const rest: Record<string, unknown> = { ...filters };
      delete rest.area_ids;
      const wOff = Math.max(0, offset - first.length);
      const wider = (await run(rest, text, wOff, limit + 1, undefined, first.map((r) => r.id)))
        .map((r) => ({ ...r, flags: [...r.flags, "outside_area"] }));
      // Same decision on every page: do the words match anything at all, anywhere?
      const anyWider = wOff === 0 ? wider.length > 0 : (await run(rest, text, 0, 1)).length > 0;
      if (first.length === 0 && !anyWider && text && hasFilters) {
        ({ rows: results, more } = await fallback());
      } else {
        const stream = offset < first.length ? [...first.slice(offset), ...wider] : wider;
        results = stream.slice(0, limit);
        more = stream.length > limit;
      }
    } else if (first.length === 0 && text && hasFilters) {
      ({ rows: results, more } = await fallback());
    } else {
      // Meaning search only when the words found little, so most searches never wait for a vector.
      const thin = first.length < limit;
      const vec = thin ? await embedQuery(text, req.city) : undefined;
      const rows = vec ? await run(filters, text, offset, limit + 1, vec) : offset === 0 ? first : await run(filters, text, offset, limit + 1);
      results = rows.slice(0, limit);
      more = rows.length > limit;
    }
    return { results, understood, hasMore: more, tookMs: Date.now() - started };
  }

  /** Each member's position in a published team collection; null when the id is not one. */
  async function curatedOrder(collectionId: string): Promise<Map<string, number> | null> {
    if (!UUID.test(collectionId)) return null;
    const found = (await db.query<{ items: unknown }>("select items from public.curated_collections where id = $1::uuid and published", [collectionId])).rows[0];
    if (!found || !Array.isArray(found.items)) return null;
    const members = found.items as ({ place_id?: string; event_id?: string } | null)[];
    return new Map(members.map((m, i) => [String(m?.event_id ?? m?.place_id).toLowerCase(), i]));
  }

  async function feed(viewerId: string | null, name: FeedName, req: FeedRequest = {}): Promise<FeedResponse> {
    if (!FEEDS.includes(name)) throw new RangeError(`unknown feed ${name}`);
    const started = Date.now();
    const clock = now();
    const s = await settings(req.city);
    const pageSize = Math.min(Math.max(req.pageSize ?? (MIXED[name] ? (s.mix?.page ?? 10) : 20), 1), 50);
    const page = Math.max(Math.floor(req.page ?? 0), 0);
    // The same pool for every page, so pages never repeat or skip cards.
    const fetch = 300;
    const body = strip({
      ...whereJson(req, clock),
      limits: limitsJson(req.limits),
      limit: fetch,
      radius_km: req.radiusKm,
      max_travel_min: req.maxTravelMin,
      include_weekend: req.includeWeekend,
      collection_id: req.collectionId,
      occasion: req.occasion,
      area_id: req.areaId,
    });
    // Everyday places never show in a feed. The database leaves them out where a feed picks its places;
    // this also covers a feed that reads places another way (Opening soon).
    const rows = (await db.query<FeedItem>(
      "select kind, id, score, parts, flags, reason, display, mix from ranking.feed($1, $2, $3::jsonb) f"
        + " where f.kind <> 'place' or exists (select 1 from public.places p where p.id = f.id and private.is_going_out(p.category, p.subcategory))",
      [viewerId, name, JSON.stringify(body)])).rows
      // A part with no value is left out. The database does this for places and events, but a list sends
      // "taste": null when personalisation is off.
      .map((r) => ({ ...r, parts: Object.fromEntries(Object.entries(r.parts ?? {}).filter(([, v]) => v !== null)) }));
    const curated = name === "collections" && req.collectionId ? await curatedOrder(req.collectionId) : null;
    // Bars and clubs are not a default suggestion, and we show no offers on alcohol (engine/nightlife.ts).
    // Before the pages are cut, so a page is not short.
    const shownRows = rows.filter((r) => (r.kind === "deal"
      ? !isDrinksOffer({ category: textOf(r.display.category), title: textOf(r.display.deal_title), terms: textOf(r.display.terms) })
      : req.nightlife === true || !OUR_FEEDS.has(name) || !isNightlifeRow(r)));
    let items = ORDERED_IN_DB[name] ? shownRows : [...shownRows].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    // A team collection reads in the order the curator built it (the console's preview), not by score.
    if (curated) items.sort((a, b) => (curated.get(a.id) ?? curated.size) - (curated.get(b.id) ?? curated.size));
    const mix = s.mix ?? {};
    const rules = mixRules(name, pageSize, mix);
    if (name === "events_tonight") items = soldOutLast(items);
    // Pages come from the mix rules when the feed has them, so every page keeps the rules.
    let pages: FeedItem[][];
    if (rules) {
      pages = applyMixPages(items, rules, Math.min(page + 2, 1000));
      if (name === "this_weekend") pages = pages.map(soldOutLast);
    } else {
      pages = [];
      for (let i = 0; i < items.length && pages.length < page + 2; i += pageSize) pages.push(items.slice(i, i + pageSize));
    }
    const slice = page < 1000 ? (pages[page] ?? []) : [];
    const out: FeedResponse = { feed: name, items: slice, page, hasMore: (pages[page + 1]?.length ?? 0) > 0, tookMs: 0 };
    if (name === "for_you" && rows.some((r) => r.parts?.cold_start_reason === "new_user")) out.coldStart = "new_user";
    if (name === "friends" && rows.some((r) => r.reason?.cold_start === "no_follows")) {
      out.coldStart = "no_follows";
      out.prompt = "start_plan";
    }
    out.tookMs = Date.now() - started;
    return out;
  }

  /**
   * Buzz labels for a page of cards (docs/product/19), keyed `kind:id`; cards with no label are missing.
   * Shown, never ranked: call it after a search or feed and decorate the cards.
   */
  async function buzz(items: { kind: string; id: string }[]): Promise<Map<string, BuzzLabel>> {
    return readBuzzLabels(db, items.filter((i): i is { kind: "place" | "event"; id: string } => i.kind === "place" || i.kind === "event"));
  }

  /** The buzz sheet for one item: the outside posts and pages counted this week, with links. */
  async function buzzSources(kind: "place" | "event", id: string, max?: number): Promise<BuzzSource[]> {
    return readBuzzSources(db, kind, id, max);
  }

  return { search, feed, vocabulary, settings, buzz, buzzSources };
}

export type Ranking = ReturnType<typeof createRanking>;

export function mixRules(name: FeedName, page: number, mix: NonNullable<RankingSettings["mix"]>): MixRules | null {
  // The rules are written per 10 cards; a bigger page scales them.
  const per10 = page / 10;
  const m = (k: keyof NonNullable<RankingSettings["mix"]>) => {
    const raw = (mix[k] ?? {}) as Record<string, number>;
    return Object.fromEntries(Object.entries(raw).map(([key, v]) => [key, Math.max(key.startsWith("min") ? 0 : 1, Math.round(v * per10))]));
  };
  switch (name) {
    case "for_you":
      return {
        page,
        minNewToYou: m("for_you").min_new_to_you ?? Math.round(2 * per10),
        maxEvents: m("for_you").max_events ?? Math.max(1, Math.round(2 * per10)),
        maxLists: m("for_you").max_lists ?? Math.max(1, Math.round(per10)),
        minNewPlaces: m("for_you").min_new_places ?? 1,
        minOutsideTop3: m("for_you").min_outside_top3 ?? 1,
        proportional: true,
      };
    case "friends":
      return { page, maxPerAuthor: m("friends").max_per_author ?? Math.max(1, Math.round(3 * per10)) };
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
