/**
 * Tilly's level 1 on our own data: B25's search (`ranking.search`, packages/ranking) for places and
 * events, mapped to the finder's shapes, plus the write-backs (verification queue, demand signals)
 * and directions links.
 *
 * Rules kept here:
 * - Hard limits go into the search itself (`limits`), so the database drops what clearly fails and
 *   flags what it cannot confirm; the finder then checks every record again (G3).
 * - A diet counts as served only when the record confirms it (no `unconfirmed:diet:*` flag); an
 *   allergen is never "safe" here: the finder always adds the "not confirmed" caution (G4).
 * - Only live listings come back (B25 filters `listing_status`); takedowns stay down.
 * - Nothing personal is written: demand signals keep the parsed intent, never the words.
 */
import type { Deps } from "../../deps";
import { toE164 } from "../../lib/phone";
import { rankingDb } from "../places/discovery";
import { advisoryVersion, adviseTilly, adviseTillyEvents, hiddenAreas, optionAdvice, type OptionTarget } from "../advisory/apply";
import type { When } from "../advisory/rules";
import { isEventCurrent, suggestFrom } from "../freshness/rules";
import { orderThings, thingEventItem, thingPlaceItem } from "./engine";
import { isRefused, wantsNightlife } from "../../../../../services/agents/src/finder/rules";
import { NON_PUBLIC_SOURCE } from "../places/public-sources";
import { checkEvent, checkPlace } from "../../../../../services/agents/src/guardrails/hard-limits";
import { createRanking, FIRST_CATEGORIES, isNightlife, planAsksNightlife, type EngineItem, type Ranking, type SearchResult } from "../../../../../packages/ranking/src/index";
import type { EmbeddingProvider } from "../../../../../packages/ranking/src/index";
import {
  NAIROBI,
  THING_KINDS,
  redactPII,
  type Category,
  type CityTime,
  type Costed,
  type Diet,
  type EventQuery,
  type EventsSearch,
  type FindThingsOptions,
  type HardLimits,
  type MapsTravel,
  type OpeningHours,
  type Place,
  type PlaceQuery,
  type PlacesSearch,
  type QueueItem,
  type ThingsSearch,
  type TonightEvent,
  type VerificationQueue,
} from "./agents";
// The Explore request, its windows and its cards. Imported by path until the agents entry point
// (services/agents/src/index.ts) exports them.
import {
  ExploreRequestSchema,
  eventCard,
  exploreWindow,
  hoursKnown,
  limitOf,
  openIn,
  placeCard,
  replyWindow,
  slugOf,
  withSources,
  type DayPart,
  type ExploreCard,
  type ExploreReply,
  type ExploreRequest,
} from "../../../../../services/agents/src/finder/explore";
import type { CatalogPlace } from "../../../../../services/agents/src/finder/everyday";
import { SOFT_TAGS } from "../../../../../services/agents/src/finder/rules";
import { yearFirst } from "../../../../../services/agents/src/finder/extract";
import { cityTime } from "../../../../../services/agents/src/util/clock";

const DIETS: Diet[] = ["vegetarian", "vegan", "halal", "gluten_free", "kosher"];
const CATEGORY_SET = new Set(["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways"]);
const SOURCE_LABELS: Record<string, string> = {
  overture: "Overture Maps",
  osm: "OpenStreetMap",
  fsq: "Foursquare",
  venue: "Venue",
  partner: "Partner",
  user: "Plansy members",
  staff: "Checked by Plansy",
  vendor: "Data partner",
};

/** "nyama_choma" (finder) <-> "nyama-choma" (tags table). */
/** The label on a place's own web address. Only an address that may be shown gets one (private.place_website_shown). */
export const THEIR_WEBSITE = "Their website";
const toSlug = (t: string) => t.replace(/_/g, "-");
const fromSlug = (t: string) => t.replace(/-/g, "_");
const words = (t: string) => t.replace(/[_-]/g, " ");
const citySlug = (city: string) => city.trim().toLowerCase().replace(/\s+/g, "-");

interface AreaRow {
  id: string;
  name: string;
  aliases: string[];
  lat: number | null;
  lng: number | null;
}

interface PlaceRow {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  area: string | null;
  areaId: string | null;
  pricePerHeadMinor: number | null;
  ageLimit: number | null;
  groupCapacity: number | null;
  hours: unknown;
  bookingMethod: string | null;
  optedIn: boolean;
  confidence: number | null;
  checkedAt: Date;
  isClaimed: boolean;
  lastVerified: Date | null;
  website: string | null;
  whatsapp: string | null;
  status: string;
  goingOut: boolean;
  sources: string[];
  tags: string[];
  dietTags: string[];
}

/** Opening hours from the places table ({"0": ["09:00-17:00"]}, 0 = Monday) to the finder's (0 = Sunday). */
/**
 * A venue's listed WhatsApp number in the international form wa.me needs ("+254 712 345 678" or
 * "0712 345 678" both become 254712345678). Null when it is not a number wa.me can open.
 */
export function waNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    return toE164(raw).slice(1);
  } catch {
    return null;
  }
}

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** "HH:MM-HH:MM" or ["HH:MM", "HH:MM"]. */
function rangeOf(raw: unknown): { open: string; close: string } | null {
  const [a, b] = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split("-") : [];
  const ok = (x: unknown): x is string => typeof x === "string" && /^\d{2}:\d{2}$/.test(x);
  return ok(a) && ok(b) ? { open: a, close: b } : null;
}

export function hoursFrom(raw: unknown): OpeningHours[] {
  if (!raw || typeof raw !== "object") return [];
  const h = raw as Record<string, unknown>;
  const out: OpeningHours[] = [];
  for (let d = 0; d < 7; d++) {
    const list = h[String(d)] ?? h[DAY_KEYS[d]!];
    if (!Array.isArray(list)) continue;
    for (const r of list.map(rangeOf)) if (r) out.push({ days: [(d + 1) % 7], ...r });
  }
  // A special day (a holiday, a closure) replaces the weekly hours on its date.
  for (const s of Array.isArray(h.special) ? (h.special as { date?: unknown; ranges?: unknown }[]) : []) {
    if (typeof s?.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) continue;
    const ranges = (Array.isArray(s.ranges) ? s.ranges : []).map(rangeOf).filter((r) => r !== null);
    if (!ranges.length) out.push({ days: [], open: "00:00", close: "00:00", date: s.date, closed: true });
    for (const r of ranges) out.push({ days: [], ...r, date: s.date });
  }
  return out;
}

function dietKey(slug: string): Diet | undefined {
  const s = fromSlug(slug).replace(/_friendly$|_options$/, "");
  return (DIETS as string[]).includes(s) ? (s as Diet) : undefined;
}

const KID_TAGS = ["kids", "family", "kid_friendly", "family_friendly", "playground"];
const OUTDOOR_TAGS = ["outdoor", "outdoors", "garden", "rooftop", "terrace", "open_air", "picnic"];
const NO_LIMITS: HardLimits = { diet: [], allergies: [], noAlcohol: false };
const least = (...n: (number | undefined)[]) => {
  const set = n.filter((x): x is number => x !== undefined);
  return set.length ? Math.min(...set) : undefined;
};

/** What one pass of `find_things` looks at: the hours, the areas, and whether opening hours count. */
interface ThingsPass {
  from: Date;
  to: Date;
  parts: readonly DayPart[];
  areas?: string[];
  checkHours: boolean;
  tonight: boolean;
  /** The outing time area advisories are checked at (ps30); `from` when left out. */
  at?: Date;
}

export class DbCatalog implements PlacesSearch, ThingsSearch, VerificationQueue {
  private readonly ranking: Ranking;
  private readonly now: () => Date;
  private areas: { at: number; city: string; rows: AreaRow[] } | null = null;
  private zones = new Map<string, CityTime>();
  private sourceId: string | null = null;

  constructor(
    private readonly deps: Deps,
    opts: { embedder?: EmbeddingProvider; clock?: { now(): Date } } = {},
  ) {
    // rankingDb rewrites `$n::jsonb` for postgres.js; without it the SQL gets a JSON string and reads none of the request.
    this.ranking = createRanking({ db: rankingDb(deps), embedder: opts.embedder });
    this.now = () => opts.clock?.now() ?? new Date();
  }

  /** B25's search as it is, for callers that need more than the finder's shapes (Tilly picks). */
  rankingSearch(viewerId: string | null, req: Parameters<Ranking["search"]>[1]) {
    return this.ranking.search(viewerId, req);
  }

  // ---------- areas ----------

  async areaRows(city = "nairobi"): Promise<AreaRow[]> {
    if (this.areas && this.areas.city === city && Date.now() - this.areas.at < 10 * 60_000) return this.areas.rows;
    const rows = await this.deps.db.service(null, (tx) => tx<AreaRow[]>`
      select a.id, a.name, a.aliases,
             extensions.st_y(extensions.st_pointonsurface(a.polygon::extensions.geometry)) as lat,
             extensions.st_x(extensions.st_pointonsurface(a.polygon::extensions.geometry)) as lng
        from public.areas a join public.cities c on c.id = a.city_id where c.slug = ${city}`);
    this.areas = { at: Date.now(), city, rows };
    return rows;
  }

  private matchArea(rows: AreaRow[], name: string): AreaRow | undefined {
    const n = name.trim().toLowerCase();
    return rows.find((a) => a.name.toLowerCase() === n || a.aliases.some((x) => x.toLowerCase() === n));
  }

  /** The area and the areas whose centre is within 4 km of it, for "near X". */
  async nearAreas(name: string, city = "nairobi"): Promise<string[]> {
    const rows = await this.areaRows(city);
    const a = this.matchArea(rows, name);
    if (!a) return [name];
    if (a.lat === null || a.lng === null) return [a.name];
    const km = (b: AreaRow) => {
      if (b.lat === null || b.lng === null) return Infinity;
      const dLat = ((b.lat - a.lat!) * Math.PI) / 180;
      const dLng = ((b.lng - a.lng!) * Math.PI) / 180;
      const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat! * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.asin(Math.sqrt(h));
    };
    return [a.name, ...rows.filter((b) => b.id !== a.id && km(b) <= 4).map((b) => b.name)];
  }

  private async areaIds(names: string[] | undefined, city: string): Promise<string[] | undefined> {
    if (!names?.length) return undefined;
    const rows = await this.areaRows(city);
    const ids = names.map((n) => this.matchArea(rows, n)?.id).filter((x): x is string => !!x);
    // An area we do not know: search nothing rather than the whole city.
    return ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];
  }

  // ---------- places ----------

  private extra(l: HardLimits | undefined) {
    if (!l) return undefined;
    return {
      diets: l.diet.length ? l.diet : undefined,
      allergies: l.allergies.length ? l.allergies : undefined,
      maxPriceMinor: l.budgetMaxKes !== undefined ? l.budgetMaxKes * 100 : undefined,
      minAge: l.ageYears,
    };
  }

  /** `at`: the outing time for area advisories (ps30); now when left out. */
  async search(q: PlaceQuery & { window?: { from: string; to: string } }, at?: When): Promise<Costed<Place[]>> {
    // The older Ask path sends its window with the query (ps30 fix 1): every day of it counts.
    const when: When | undefined = at ?? (q.window ? { from: new Date(q.window.from), to: new Date(q.window.to) } : undefined);
    const city = citySlug(q.city);
    const tags = q.tags ?? [];
    const res = await this.ranking.search(null, {
      city,
      kinds: ["place"],
      q: q.nameContains ?? tags.map(words).join(" "),
      parse: false,
      filters: { categories: q.categories ?? (q.nightlife === false ? [...FIRST_CATEGORIES] : undefined), tagsAny: tags.map(toSlug), areaIds: await this.areaIds(q.areas, city) },
      limits: this.extra(q.limits),
      limit: Math.min(q.limit ?? 30, 40),
    });
    const places = await this.placesByIds(res.results.map((r) => r.id), res.results, when ?? this.now());
    // Our search ranks by meaning and words; the finder needs the asked-for kind, so keep only real matches.
    const want = tags.map((t) => words(t).toLowerCase());
    const kept = places.filter((p) => {
      // Also a wine bar that is filed under stays.
      if (q.nightlife === false && isNightlife({ kind: "place", category: p.category, subcategory: p.subcategory })) return false;
      if (q.nameContains) return p.name.toLowerCase().includes(q.nameContains.toLowerCase());
      if (!want.length) return true;
      const hay = [p.name, p.subcategory ?? "", ...p.tags.map(words)].join(" ").toLowerCase();
      return want.some((w) => hay.includes(w));
    });
    return { data: kept, costUsd: 0 };
  }

  async get(id: string): Promise<Place | undefined> {
    return (await this.placesByIds([id]))[0];
  }

  async findByName(city: string, name: string): Promise<Place | undefined> {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ id: string }[]>`
      select p.id from public.places p join public.cities c on c.id = p.city_id
       where c.slug = ${citySlug(city)} and p.listing_status = 'live' and p.status not in ('closed_permanently', 'closed_temporarily')
         and lower(p.name) = lower(${name.slice(0, 120)})
       -- Two places with one name: the one for going out. An everyday match is still returned, marked,
       -- so a web find of it is not taken for a new place (the finder does not offer it).
       order by private.is_going_out(p.category, p.subcategory) desc, p.last_verified desc nulls last limit 1`);
    return row ? this.get(row.id) : undefined;
  }

  /** With `at`, a suggestion: area advisories hide or note (ps30). Without, a named record: noted only. */
  private async placesByIds(ids: string[], results: SearchResult[] = [], at?: When): Promise<Place[]> {
    if (!ids.length) return [];
    const rows = await this.deps.db.service(null, (tx) => tx<PlaceRow[]>`
      select p.id, p.name, p.category, p.subcategory, a.name as area, p.area_id, p.price_per_head_minor, p.age_limit, p.group_capacity, p.hours,
             p.booking_method, p.confidence, coalesce(p.last_verified, p.last_seen) as checked_at, p.is_claimed, p.last_verified, private.place_website_shown(p.id) as website, p.whatsapp, p.status,
             private.is_going_out(p.category, p.subcategory) as going_out,
             exists (select 1 from public.venue_messaging_optins o where o.place_id = p.id and o.opted_out_at is null and not o.paused) as opted_in,
             coalesce((select array_agg(distinct s.source) from public.place_sources s where s.place_id = p.id and s.source <> ${NON_PUBLIC_SOURCE}), '{}') as sources,
             coalesce((select array_agg(t.slug order by pt.weight desc) from public.place_tags pt join public.tags t on t.id = pt.tag_id
                        where pt.place_id = p.id and t.status <> 'rejected' and t.tag_group <> 'diet'), '{}') as tags,
             coalesce((select array_agg(t.slug) from public.place_tags pt join public.tags t on t.id = pt.tag_id
                        where pt.place_id = p.id and t.tag_group = 'diet'), '{}') as diet_tags
        from public.places p left join public.areas a on a.id = p.area_id
       where p.id = any(${ids}::uuid[]) and p.listing_status = 'live'
         -- Closed places are never offered (closed for now included). One opening soon is read, with its
         -- status and a notice, for someone who names it; the finder and the engine never suggest it.
         and p.status not in ('closed_permanently', 'closed_temporarily')`);
    const flags = new Map(results.map((r) => [r.id, r.flags]));
    const order = new Map(ids.map((id, i) => [id, i]));
    const places = rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map((r) => this.toPlace(r, flags.get(r.id) ?? []));
    return adviseTilly(this.deps, "ask:places", "place", places, at, this.now());
  }

  private toPlace(r: PlaceRow, flags: string[]): CatalogPlace {
    const unconfirmed = new Set(flags.filter((f) => f.startsWith("unconfirmed:diet:")).map((f) => f.slice("unconfirmed:diet:".length)));
    const confirmedDiets = r.dietTags.map(dietKey).filter((d): d is Diet => !!d && !unconfirmed.has(d));
    const checkedAt = new Date(r.checkedAt).toISOString();
    const verified = r.isClaimed || (r.lastVerified !== null && Date.now() - new Date(r.lastVerified).getTime() < 180 * 86_400_000);
    const label = r.sources.map((s) => SOURCE_LABELS[s] ?? "Listing")[0] ?? "Plansy listing";
    const category = (CATEGORY_SET.has(r.category) ? r.category : "food") as Category;
    const method = r.bookingMethod;
    return {
      id: r.id,
      name: r.name,
      city: "Nairobi",
      area: r.area ?? "",
      ...(r.areaId ? { areaId: r.areaId } : {}),
      category,
      subcategory: r.subcategory ?? undefined,
      ...(r.goingOut ? {} : { everyday: true }),
      tags: r.tags.map(fromSlug),
      diet: [...new Set(confirmedDiets)],
      allergenNotes: [],
      alcoholFocus: category === "drinks" || category === "nightlife",
      avgSpendKes: r.pricePerHeadMinor !== null ? Math.round(r.pricePerHeadMinor / 100) : undefined,
      ageMin: r.ageLimit ?? undefined,
      capacity: r.groupCapacity ?? undefined,
      hours: hoursFrom(r.hours),
      booking:
        // Not opted in: "Message the venue" opens a wa.me link to its own listed business number,
        // so that is the reference; with no number, the person calls or walks in.
        method === "whatsapp" && r.optedIn ? { kind: "whatsapp", venueRef: r.id, optedIn: true }
        : method === "whatsapp" && waNumber(r.whatsapp) ? { kind: "whatsapp", venueRef: waNumber(r.whatsapp)!, optedIn: false }
        : method === "whatsapp" ? { kind: "walk_in" }
        : method === "partner" ? { kind: "partner", partner: "partner", venueRef: r.id }
        : method === "call" ? { kind: "phone", venueRef: r.id }
        : { kind: "walk_in" },
      status: r.status,
      notices: r.status === "opening_soon" ? ["Opening soon: check the date before you go."] : undefined,
      trust: verified ? "verified" : "found",
      confidence: r.confidence ?? 0.6,
      checkedAt,
      verifiedAt: r.lastVerified ? new Date(r.lastVerified).toISOString() : null,
      // U45: the data source is credited on our own listing; the venue's site is named as its site.
      sources: [
        { url: `/places/${r.id}`, label, seenAt: checkedAt },
        ...(r.website && /^https?:\/\//.test(r.website) ? [{ url: r.website, label: "Their website" satisfies typeof THEIR_WEBSITE, seenAt: "" }] : []),
      ],
    };
  }

  // ---------- events ----------

  async findByTitle(city: string, title: string, onDay: string): Promise<TonightEvent | undefined> {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ id: string }[]>`
      select e.id from public.events e join public.cities c on c.id = e.city_id
       where c.slug = ${citySlug(city)} and private.event_is_live(e.id) and lower(e.title) = lower(${title.slice(0, 200)})
         and (e.starts_at at time zone coalesce(e.time_zone, c.time_zone))::date = ${onDay}::date
       limit 1`);
    return row ? (await this.eventsByIds([row.id]))[0] : undefined;
  }

  async searchEvents(q: EventQuery): Promise<Costed<TonightEvent[]>> {
    // ps25: Tilly never suggests an event that has started (docs/product/23).
    const now = new Date();
    const from = suggestFrom(q.from, now);
    if (q.venueId) {
      const venueId = q.venueId;
      const rows = await this.deps.db.service(null, async (tx) => tx<{ id: string }[]>`
        select e.id from public.events e where e.place_id = ${venueId} and private.event_is_live(e.id)
           and e.starts_at < ${q.to}::timestamptz and e.starts_at >= ${from}::timestamptz
         order by e.starts_at limit 20`);
      return { data: await this.eventsByIds(rows.map((r) => r.id), true), costUsd: 0 };
    }
    const city = citySlug(q.city);
    const tags = q.tags ?? [];
    const res = await this.ranking.search(null, {
      city,
      kinds: ["event"],
      q: tags.map(words).join(" "),
      parse: false,
      filters: { categories: q.categories, areaIds: await this.areaIds(q.areas, city), from, to: q.to },
      limit: Math.min(q.limit ?? 30, 40),
    });
    // An explicit `from` keeps events still on at it; a suggestion must not have started.
    const events = (await this.eventsByIds(res.results.map((r) => r.id), true)).filter(
      (e) => isEventCurrent({ startsAt: e.start }, now) && !(q.nightlife === false && isNightlife({ kind: "event", category: e.category, tags: e.tags })),
    );
    const want = tags.map((t) => words(t).toLowerCase());
    const kept = want.length ? events.filter((e) => want.some((w) => [e.title, ...e.tags.map(words)].join(" ").toLowerCase().includes(w))) : events;
    return { data: kept, costUsd: 0 };
  }

  /** `suggest`: hidden areas' events are left out, each on its own day (ps30). */
  private async eventsByIds(ids: string[], suggest = false): Promise<TonightEvent[]> {
    if (!ids.length) return [];
    const rows = await this.deps.db.service(null, (tx) => tx<{
      id: string; title: string; category: string; subcategories: string[] | null; placeId: string | null; venue: string | null; area: string | null;
      startsAt: Date; endsAt: Date | null; priceFromMinor: number | null; ticketUrl: string | null; ageLimit: number | null; status: string | null;
      label: string | null; confidence: number | null; checkedAt: Date; lastChecked: Date | null;
    }[]>`
      select e.id, e.title, e.category, e.subcategories, e.place_id, coalesce(p.name, e.venue_text) as venue, a.name as area,
             e.starts_at, e.ends_at, e.price_from_minor, private.event_ticket_shown(e.id) as ticket_url, greatest(e.age_limit, p.age_limit) as age_limit, e.status, e.label,
             e.confidence, coalesce(e.last_checked, e.last_seen) as checked_at, e.last_checked
        from public.events e left join public.places p on p.id = e.place_id left join public.areas a on a.id = p.area_id
       where e.id = any(${ids}::uuid[]) and private.event_is_live(e.id)
         -- An event at a venue that was taken down is not shown with that venue's name.
         and (e.place_id is null or p.listing_status = 'live')`);
    const order = new Map(ids.map((id, i) => [id, i]));
    const events: TonightEvent[] = rows
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .map((r) => {
        const checkedAt = new Date(r.checkedAt).toISOString();
        const status = (["scheduled", "sold_out", "cancelled", "postponed", "moved", "expected"].includes(r.status ?? "") ? r.status : "scheduled") as TonightEvent["status"];
        const trust = (r.label === "verified" || r.label === "found" ? r.label : "unconfirmed") as TonightEvent["trust"];
        return {
          id: r.id,
          title: r.title,
          city: "Nairobi",
          category: (CATEGORY_SET.has(r.category) ? r.category : "events") as Category,
          tags: (r.subcategories ?? []).map(fromSlug),
          venueId: r.placeId ?? undefined,
          venueName: r.venue ?? "",
          area: r.area ?? "",
          start: new Date(r.startsAt).toISOString(),
          end: r.endsAt ? new Date(r.endsAt).toISOString() : undefined,
          priceMinKes: r.priceFromMinor !== null ? Math.round(r.priceFromMinor / 100) : undefined,
          ticketUrl: r.ticketUrl && /^https:\/\//.test(r.ticketUrl) ? r.ticketUrl : undefined,
          ageMin: r.ageLimit ?? undefined,
          status,
          trust,
          confidence: r.confidence ?? (trust === "verified" ? 0.9 : trust === "found" ? 0.8 : 0.5),
          checkedAt,
          verifiedAt: r.lastChecked ? new Date(r.lastChecked).toISOString() : null,
          // U45: each name goes with its own link. The check date is our listing's, not the ticket page's.
          sources: [
            { url: `/events/${r.id}`, label: "Plansy listing", seenAt: checkedAt },
            ...(r.ticketUrl && /^https:\/\//.test(r.ticketUrl) ? [{ url: r.ticketUrl, label: "Ticket page", seenAt: "" }] : []),
          ],
        };
      });
    return suggest ? adviseTillyEvents(this.deps, "ask:events", events) : events;
  }

  // ---------- area advisories for the finder (ps30 fix 1) ----------
  // The finder reads these three through its tools (router.ts `hooks`), so no other wiring is needed.

  /** Is this option left out over the outing's days, and which notice does it carry? */
  async optionAllowed(t: OptionTarget, when: { from: Date; to: Date }): Promise<{ allowed: boolean; notices: string[] }> {
    return optionAdvice(this.deps, "ask:option", t, when, async (name) => (await this.areaIds([name], "nairobi"))?.[0]);
  }

  /** The areas the person named, all left out over the window: why, and other areas. */
  async hiddenArea(areas: string[], when: { from: Date; to: Date }): Promise<{ sentence: string; reason: string } | undefined> {
    const ids = (await this.areaIds(areas, "nairobi")) ?? [];
    const h = await hiddenAreas(this.deps, "ask:older", ids, when);
    return h ? { sentence: h.sentence, reason: h.reason } : undefined;
  }

  /** Changes when an advisory is raised or lifted, or a new Nairobi day begins (the finder's answer cache key). */
  async advisoryVersion(): Promise<string> {
    return advisoryVersion(this.deps, "ask:cache", this.now());
  }

  /** The full record behind an event card. */
  async getEvent(id: string): Promise<TonightEvent | undefined> {
    return (await this.eventsByIds([id]))[0];
  }

  // ---------- find_things ----------

  /** The city's own time zone, from the cities table. Nairobi time when the city or its zone is not known. */
  private async cityZone(city: string): Promise<CityTime> {
    const hit = this.zones.get(city);
    if (hit) return hit;
    let tz: CityTime = NAIROBI;
    try {
      const [row] = await this.deps.db.service(null, (tx) => tx<{ timeZone: string | null }[]>`select c.time_zone from public.cities c where c.slug = ${city}`);
      if (row?.timeZone) tz = cityTime(city, row.timeZone);
    } catch {
      tz = NAIROBI;
    }
    this.zones.set(city, tz);
    return tz;
  }

  /** The request's area slugs ("upper_hill") as the names our areas carry. An unknown slug stays as it is, and finds nothing. */
  private async areaNames(slugs: string[], city: string): Promise<string[]> {
    const rows = await this.areaRows(city);
    return slugs.map((s) => rows.find((a) => slugOf(a.name) === s || a.aliases.some((x) => slugOf(x) === s))?.name ?? s);
  }

  /**
   * `find_things` on our own data: the one Explore request in, cards with their sources out.
   *
   * SEAM: `ranking.explore()` replaces the body of this method (plan rows pex30 and pex35).
   * Until it is built, the answer comes from the two searches above with the shared Explore window,
   * so it holds places and events only: no things to do, no personal order and no personal reason.
   */
  async findThings(request: ExploreRequest, opts: FindThingsOptions = {}): Promise<ExploreReply> {
    const req = ExploreRequestSchema.parse(request);
    const city = req.city.replace(/_/g, "-");
    const tz = await this.cityZone(city);
    const now = this.now();
    const w = exploreWindow(req, now, tz);
    const areas = typeof req.where === "object" && "areas" in req.where ? await this.areaNames(req.where.areas, city) : undefined;
    const leftOut: Record<string, number> = {};
    // ps30: every named area hidden that day: say why, and offer the closest things elsewhere.
    const hidden = areas ? await hiddenAreas(this.deps, "ask:find_things", (await this.areaIds(areas, city)) ?? [], { from: w.start, to: w.end }) : undefined;
    const found = hidden ? [] : await this.things(req, city, tz, { from: w.start, to: w.end, parts: req.dayParts ?? [], areas, checkHours: true, tonight: w.window === "tonight" }, opts, leftOut);
    const cards = found.slice(0, limitOf(req));
    const reply: ExploreReply = { window: replyWindow(w, tz), personalised: false, where: req.where, cards, leftOut };
    if (!cards.length) {
      // The closest things: the same kinds and categories, any area, the next two weeks.
      const wide = { from: new Date(now.getTime() - 12 * 3600_000), to: new Date(now.getTime() + 14 * 86_400_000), parts: [], checkHours: false, tonight: false, at: w.start };
      const closest = req.categories.length || hidden ? (await this.things(req, city, tz, wide, opts, {})).slice(0, limitOf(req)) : [];
      reply.empty = { closest, sentence: closest.length ? "I couldn't find that. These are the closest things." : "I couldn't find that. Try another area or day." };
      if (hidden) reply.empty = { closest: closest.map((c) => ({ ...c, reasons: [{ code: "area_advisory", sentence: hidden.reason }, ...c.reasons] })), sentence: hidden.sentence, reason: "area_advisory" };
    }
    return reply;
  }

  /**
   * Bars and clubs come only when asked for (packages/ranking engine/nightlife.ts): by the request's
   * own words, or by what the Plan it is for is about.
   */
  private async wantsNightlife(req: ExploreRequest, avoid?: readonly string[]): Promise<boolean> {
    if (wantsNightlife(req.categories, avoid)) return true;
    const plan = typeof req.for === "object" && "plan" in req.for ? req.for.plan : null;
    return plan ? wantsNightlife(req.categories, avoid, await this.planAsksNightlife(plan)) : false;
  }

  /** Is this plan for drinks or a night out? */
  async planAsksNightlife(plan: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(plan)) return false;
    const [row] = await this.deps.db.service(null, (tx) => tx<{ occasion: string | null }[]>`select occasion from public.plans where id = ${plan}`);
    return planAsksNightlife(row?.occasion);
  }

  /** Places and events for one pass, as cards. A card with no source is counted and left out. */
  private async things(req: ExploreRequest, city: string, tz: CityTime, w: ThingsPass, opts: FindThingsOptions, leftOut: Record<string, number>): Promise<ExploreCard[]> {
    const f = req.filters;
    const top = req.categories.filter((c) => CATEGORY_SET.has(c)) as Category[];
    const tags = req.categories.filter((c) => !CATEGORY_SET.has(c) && !(THING_KINDS as readonly string[]).includes(c) && !SOFT_TAGS.includes(c));
    // The request's price and age count as limits too, so the search drops what clearly fails.
    const limits: HardLimits = {
      ...(opts.limits ?? NO_LIMITS),
      budgetMaxKes: least(opts.limits?.budgetMaxKes, f.pricePerHeadMax),
      ageYears: least(opts.limits?.ageYears, f.minAge),
    };
    const priced = (price: number | undefined) => !(f.free && price !== 0) && !(f.pricePerHeadMax !== undefined && price !== undefined && price > f.pricePerHeadMax);
    const set = (outdoor: boolean) => !f.setting || (f.setting === "outdoor") === outdoor;
    const inParts = (c: ExploreCard) => !w.parts.length || !c.dayParts.length || c.dayParts.some((p) => w.parts.includes(p));
    const sourced = (c: ExploreCard) => {
      if (withSources([c]).kept.length) return true;
      leftOut.no_source = (leftOut.no_source ?? 0) + 1;
      return false;
    };

    const count = (why: string) => {
      leftOut[why] = (leftOut[why] ?? 0) + 1;
    };
    // "With kids" and "outdoors" are search filters, not only checks on the first 40 places of a wide search:
    // the request strips kids and family from the categories, so they are put back here.
    const passes = (): { categories?: Category[]; tags?: string[] }[] => {
      const baseCats = top.length ? top : undefined;
      const outdoor = f.setting === "outdoor";
      const out: { categories?: Category[]; tags?: string[] }[] = [];
      // The asked-for words are always searched on their own: kids and outdoors only add passes.
      if (tags.length || (!f.kids && !outdoor)) out.push({ categories: baseCats, tags: tags.length ? tags : undefined });
      if (f.kids) {
        if (!top.length || top.includes("family")) out.push({ categories: ["family"], tags: outdoor ? [...OUTDOOR_TAGS] : tags.length ? tags : undefined });
        out.push({ categories: baseCats, tags: [...KID_TAGS] });
      }
      if (outdoor) out.push({ categories: baseCats, tags: [...OUTDOOR_TAGS] });
      return out;
    };
    // The asked-for words still have to match when a pass searched on the kid or outdoor tags instead.
    const wanted = tags.map((t) => words(t).toLowerCase());
    const hasWords = (hay: string[]) => !wanted.length || wanted.some((x) => hay.join(" ").toLowerCase().includes(x));

    const nightlife = await this.wantsNightlife(req, opts.avoid);
    const engineItems: EngineItem[] = [];
    const places: ExploreCard[] = [];
    if (req.kinds.includes("place")) {
      const seen = new Set<string>();
      const found: Place[] = [];
      for (const pass of passes()) {
        for (const p of (await this.search({ city, ...pass, nightlife, areas: w.areas, limits, limit: 40 }, w.at ?? { from: w.from, to: w.to })).data) {
          if (!seen.has(p.id) && hasWords([p.name, p.subcategory ?? "", ...p.tags.map(words)])) {
            seen.add(p.id);
            found.push(p);
          }
        }
      }
      for (const p of found) {
        // "No bars": a kind the person refused was never an option, so it is not counted.
        if (isRefused({ ...p, kind: "place", title: p.name }, opts.avoid)) continue;
        // The finder drops these too, so they go before the cut to 8 cards, and are counted.
        if (!checkPlace(p, limits).ok) {
          count("hard_limit");
          continue;
        }
        if (f.groupSize && f.groupSize >= 10 && (p.capacity === undefined || p.capacity < f.groupSize)) continue;
        // Unknown hours are not "closed": the place stays, and the finder adds the caution.
        if (w.checkHours && hoursKnown(p.hours, w.from, w.to, tz) && !openIn(p.hours, w.from, w.to, tz)) continue;
        if (!priced(p.avgSpendKes) || (f.minAge !== undefined && p.ageMin !== undefined && f.minAge < p.ageMin)) continue;
        if (f.kids && (p.alcoholFocus || !(p.category === "family" || p.tags.some((t) => KID_TAGS.includes(t))))) continue;
        if (!set(p.tags.some((t) => OUTDOOR_TAGS.includes(t))) || (f.bookable && p.booking.kind === "walk_in")) continue;
        const card = placeCard(p, w.from, w.to, tz, "KES", this.now());
        if (inParts(card) && sourced(card)) {
          places.push(card);
          engineItems.push(thingPlaceItem(p, w.checkHours && hoursKnown(p.hours, w.from, w.to, tz)));
        }
      }
    }

    const events: ExploreCard[] = [];
    if (req.kinds.includes("event")) {
      const seen = new Set<string>();
      const found: TonightEvent[] = [];
      for (const pass of passes()) {
        const res = await this.searchEvents({ city, from: w.from.toISOString(), to: w.to.toISOString(), ...pass, nightlife, areas: w.areas, limit: 40 });
        for (const e of res.data) {
          if (!seen.has(e.id) && hasWords([e.title, ...e.tags.map(words)])) {
            seen.add(e.id);
            found.push(e);
          }
        }
      }
      // An event's venue decides the drinks and under-18 limits.
      const venueIds = [...new Set(found.map((e) => e.venueId).filter((v): v is string => !!v))];
      const venues = new Map((await this.placesByIds(venueIds)).map((p) => [p.id, p]));
      for (const e of found) {
        const at = e.venueId ? venues.get(e.venueId) : undefined;
        if (isRefused({ ...e, kind: "event" }, opts.avoid) || (at && isRefused({ ...at, kind: "place", title: at.name }, opts.avoid))) continue;
        if (!checkEvent(e, limits, at).ok) {
          // Cancelled, postponed and sold-out events are not "left out for your needs".
          if (e.status === "scheduled") count("hard_limit");
          continue;
        }
        if (!priced(e.priceMinKes) || (limits.ageYears !== undefined && e.ageMin !== undefined && limits.ageYears < e.ageMin)) continue;
        if (limits.budgetMaxKes !== undefined && e.priceMinKes !== undefined && e.priceMinKes > limits.budgetMaxKes) continue;
        if (f.kids && !(e.category === "family" || e.tags.some((t) => KID_TAGS.includes(t)))) continue;
        if (!set(e.tags.some((t) => OUTDOOR_TAGS.includes(t))) || (f.bookable && !e.ticketUrl)) continue;
        const card = eventCard(e, tz);
        if (inParts(card) && sourced(card)) {
          events.push(card);
          engineItems.push(thingEventItem(e));
        }
      }
    }

    // The one engine orders the cards (plan/19 3b.2): an event that has started is dropped (T25) and
    // the rest go by score. Area advisories (ps30) were applied by the searches above. "Tonight":
    // events first, and none is left out for a place.
    const byKey = new Map([...places, ...events].map((c) => [`${c.kind}:${c.id}`, c]));
    const result = orderThings(
      {
        surface: "explore",
        at: this.now(),
        window: { start: w.from, end: w.to },
        nightlife,
        ...(w.areas?.length ? { areas: w.areas } : {}),
      },
      engineItems,
      { timeZone: tz.timeZone },
      { eventsFirst: w.tonight },
    );
    for (const [why, n] of Object.entries(result.leftOut)) {
      // Hours and area are the finder's own checks; only what the engine adds is counted here.
      if (why === "started") leftOut[why] = (leftOut[why] ?? 0) + n;
    }
    const out: ExploreCard[] = [];
    for (const p of result.picks) {
      const card = byKey.get(`${p.kind}:${p.id}`);
      if (card) out.push(card);
    }
    return out;
  }

  // ---------- write-backs ----------

  private async tillySource(): Promise<string> {
    if (this.sourceId) return this.sourceId;
    const [row] = await this.deps.db.service(null, (tx) => tx<{ id: string }[]>`select id from public.sources where key = 'tilly_finder'`);
    if (!row) throw new Error("source tilly_finder is missing (migration b28_01)");
    this.sourceId = row.id;
    return row.id;
  }

  async insert(item: QueueItem): Promise<{ queueId: string }> {
    if (item.kind === "demand") return this.demand(item);
    const sourceId = await this.tillySource();
    if (item.kind === "correction") {
      const id = await this.deps.db.service(null, async (tx) => {
        const [c] = await tx<{ id: string }[]>`
          insert into public.candidates (kind, fields, evidence, source_id, confidence, decision)
          values ('venue_change', ${tx.json({ subject_id: item.subjectId, note: redactPII(item.note).slice(0, 300) })},
                  ${tx.json({ reported_in_run: item.foundBy })}, ${sourceId}, 0.3, 'queued')
          returning id`;
        const [q] = await tx<{ id: string }[]>`
          insert into public.verification_queue (candidate_id, reason_codes, urgent, due_by)
          values (${c!.id}, array['user_report'], false, now() + interval '48 hours') returning id`;
        return q!.id;
      });
      return { queueId: id };
    }
    const f = item.fields as Record<string, unknown>;
    // Only a start that begins with the year is stored as one; any other is shown to the curator as it was written.
    const startText = typeof f.start === "string" && yearFirst(f.start) ? f.start : undefined;
    const written = startText ? undefined : [f.start, f.startAsWritten].find((x): x is string => typeof x === "string" && x.trim() !== "");
    const start = startText ? new Date(startText) : null;
    const urgent = !!start && !Number.isNaN(start.getTime()) && start.getTime() - Date.now() < 48 * 3600_000;
    const fields =
      item.kind === "event"
        ? strip({ title: item.name, starts_at: startText, venue_text: f.venueName, place_id: f.venueId, locality: f.area,
                  price_from_minor: typeof f.priceMinKes === "number" ? f.priceMinKes * 100 : undefined, currency: typeof f.priceMinKes === "number" ? "KES" : undefined })
        : strip({ name: item.name, locality: f.area, price_per_head_minor: typeof f.avgSpendKes === "number" ? f.avgSpendKes * 100 : undefined, currency: typeof f.avgSpendKes === "number" ? "KES" : undefined });
    const id = await this.deps.db.service(null, async (tx) => {
      // The same find from many Asks becomes one queue item a week.
      const [dupe] = await tx<{ id: string }[]>`
        select q.id from public.candidates c join public.verification_queue q on q.candidate_id = c.id
         where c.source_id = ${sourceId} and c.kind = ${item.kind} and c.created_at > now() - interval '7 days'
           and lower(coalesce(c.fields ->> 'title', c.fields ->> 'name')) = lower(${item.name}) limit 1`;
      if (dupe) return dupe.id;
      const [c] = await tx<{ id: string }[]>`
        insert into public.candidates (kind, fields, evidence, source_id, confidence, decision)
        values (${item.kind}, ${tx.json(fields as never)}, ${tx.json({ sources: item.sources, found_by_run: item.foundBy,
                  ...(written ? { notes: [`start as written: ${written.slice(0, 40)}. Check the day and the month`] } : {}) })}, ${sourceId},
                ${Math.min(0.79, item.confidence)}, 'queued')
        returning id`;
      const codes = item.kind === "place" ? ["finder_write_back", "new_venue"] : ["finder_write_back"];
      const [q] = await tx<{ id: string }[]>`
        insert into public.verification_queue (candidate_id, reason_codes, urgent, due_by)
        values (${c!.id}, ${codes}, ${urgent}, now() + ${urgent ? "4 hours" : "48 hours"}::interval) returning id`;
      return q!.id;
    });
    return { queueId: id };
  }

  /** A miss becomes a demand signal for its area and category, with the parsed intent only (never the words). */
  private async demand(item: Extract<QueueItem, { kind: "demand" }>): Promise<{ queueId: string }> {
    const s = item.structured as { area?: string; categories?: string[]; intent?: string; tags?: string[]; when?: unknown };
    const category = s.categories?.find((c) => CATEGORY_SET.has(c)) ?? "food";
    const area = s.area ? this.matchArea(await this.areaRows(), s.area) : undefined;
    if (!area) return { queueId: "" };
    const example = strip({ intent: s.intent, tags: s.tags?.slice(0, 6), when: s.when });
    await this.deps.db.service(null, (tx) => tx`
      insert into public.demand_signals as d (area_id, category, week, unanswered_asks, example_intents)
      values (${area.id}, ${category}, date_trunc('week', now())::date, 1, ${tx.json([example] as never)})
      on conflict (area_id, category, week) do update
        set unanswered_asks = d.unanswered_asks + 1,
            example_intents = case when jsonb_array_length(d.example_intents) >= 20 then d.example_intents
                                   else d.example_intents || excluded.example_intents end,
            updated_at = now()`);
    return { queueId: "" };
  }
}

function strip<T extends Record<string, unknown>>(o: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

/** Events search as its own object (the finder's tool belt has `places` and `events`). */
export function eventsOf(c: DbCatalog): EventsSearch {
  return { search: (q) => c.searchEvents(q), get: (id) => c.getEvent(id), findByTitle: (city, t, d) => c.findByTitle(city, t, d) };
}

/** Directions are a plain map link the person opens; no maps key and nothing stored. */
export const linkMaps: MapsTravel = {
  async travelMinutes() {
    return { data: NaN, costUsd: 0 };
  },
  directionsUrl(placeName: string, area: string): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([placeName, area, "Nairobi"].filter(Boolean).join(", "))}`;
  },
  rideLink(toArea: string): string {
    return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(`${toArea}, Nairobi`)}`;
  },
};
