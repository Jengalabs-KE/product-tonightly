/**
 * The Data quality page per source (plan/19 row U2): which sources there are, what state each is in,
 * whether its data is fresh, and what it covers in each area. Pure functions: the page and the tests
 * use them. The views behind it are in supabase/migrations/20261224020500_pu2_01_source_quality.sql.
 *
 * The by-area page (ps2011) is lib/handcheck.ts and quality/page.tsx. Nothing here repeats it: the area
 * rows come from the same view, and places per source come from the same view.
 */
type Row = Record<string, unknown>;

/** What a source gives us, which sets how soon it counts as stale (plan/19 row 2.12). */
export type SourceKind = "places" | "events" | "trends";

/** Stale after: places sources 8 days (a weekly job and a day to spare), events 36 hours, trends 3 hours. */
export const FRESH_LIMIT_HOURS: Record<SourceKind, number> = { places: 8 * 24, events: 36, trends: 3 };

export const KIND_LABEL: Record<SourceKind, string> = { places: "places", events: "events", trends: "trend counts" };

/** The four groups of plan/19 row 2.14. */
export type SourceGroup = "sites" | "maps" | "tiktok" | "instagram";

export const GROUP_LABEL: Record<SourceGroup, string> = {
  sites: "Venue and event sites (Crawlee, Crawl4AI)",
  maps: "Google Maps public pages",
  tiktok: "TikTok Creative Center trend pages",
  instagram: "Instagram (Nilay's own account)",
};

export interface KnownSource {
  key: string;
  label: string;
  group: SourceGroup;
  kind: SourceKind;
}

/**
 * Every source plan/19 row 2.14 names. A source with no row in the database yet still shows, as "not
 * set up yet". The keys come from the scraper jobs (task pdgmp: google_maps_web; pdttc:
 * tiktok_creative_center; pdig: ig:trends; ps205 and ps206: the venue-page and event sources of
 * services/discovery). This page never inserts or renames a source row.
 */
export const KNOWN_SOURCES: readonly KnownSource[] = [
  { key: "jsonld:seeds", label: "Venue and event pages (JSON-LD)", group: "sites", kind: "events" },
  { key: "luma:nairobi", label: "Luma events", group: "sites", kind: "events" },
  { key: "ticketing:ticketsasa", label: "Ticketsasa", group: "sites", kind: "events" },
  { key: "ticketing:mookh", label: "Mookh", group: "sites", kind: "events" },
  { key: "ticketing:quicket", label: "Quicket", group: "sites", kind: "events" },
  { key: "ical:venues", label: "Venue calendar feeds", group: "sites", kind: "events" },
  { key: "rss:organisers", label: "Organiser feeds", group: "sites", kind: "events" },
  { key: "google_maps_web", label: "Google Maps public place pages", group: "maps", kind: "places" },
  { key: "tiktok_creative_center", label: "TikTok Creative Center trends", group: "tiktok", kind: "trends" },
  { key: "ig:trends", label: "Instagram trends", group: "instagram", kind: "trends" },
];

/** The state of a source row, strongest first: opted out, then paused, then the breaker, then on. */
export type SourceState = "opted out" | "paused" | "human-only" | "on" | "not set up yet";

export function sourceState(s: Record<string, unknown> | null | undefined): SourceState {
  if (!s) return "not set up yet";
  if (s.opted_out === true) return "opted out";
  if (s.paused === true) return "paused";
  if (s.human_only === true) return "human-only";
  return "on";
}

/**
 * Freshness, told apart:
 * - "not set up yet": no source row, so nothing to judge;
 * - "opted out" and "paused": the source is switched off, so it is not called stale;
 * - "never": it is on and nothing was ever stored;
 * - "no time recorded": rows are stored but none carries a fetch time, so it cannot be judged;
 * - "fresh" / "stale": its newest stored row against the limit for its kind (stale is strictly past it);
 * - "no limit": a source the plan sets no job schedule for (open datasets, our own checks).
 */
export type FreshnessStatus = "not set up yet" | "opted out" | "paused" | "never" | "no time recorded" | "fresh" | "stale" | "no limit";

export interface Freshness {
  status: FreshnessStatus;
  /** Hours since the newest stored row; null when nothing was stored (or the time is unreadable). */
  ageHours: number | null;
  /** The limit in hours that applied; null when none. */
  limitHours: number | null;
}

export function freshnessOf(
  kind: SourceKind | null,
  newestStoredAt: unknown,
  state: SourceState,
  now: Date = new Date(),
  storedRows = 0,
): Freshness {
  const t = newestStoredAt === null || newestStoredAt === undefined || newestStoredAt === "" ? NaN : new Date(String(newestStoredAt)).getTime();
  const ageHours = Number.isNaN(t) ? null : Math.max(0, (now.getTime() - t) / 3_600_000);
  const limitHours = kind ? FRESH_LIMIT_HOURS[kind] : null;
  if (state === "not set up yet") return { status: "not set up yet", ageHours: null, limitHours };
  if (state === "opted out") return { status: "opted out", ageHours, limitHours };
  if (state === "paused") return { status: "paused", ageHours, limitHours };
  if (ageHours === null) return { status: storedRows > 0 ? "no time recorded" : "never", ageHours: null, limitHours };
  if (limitHours === null) return { status: "no limit", ageHours, limitHours };
  return { status: ageHours > limitHours ? "stale" : "fresh", ageHours, limitHours };
}

/** "3 min", "5 h 10 min", "4 days": how long ago, for a table cell. */
export function ageText(hours: number | null): string {
  if (hours === null) return "—";
  const mins = Math.round(hours * 60);
  if (mins < 60) return `${mins} min`;
  if (mins < 48 * 60) return `${Math.floor(mins / 60)} h ${mins % 60} min`;
  return `${Math.round(mins / 1440)} days`;
}

/** The limit as a person says it: "3 hours", "36 hours", "8 days". */
export function limitText(hours: number | null): string {
  if (hours === null) return "none set";
  return hours % 24 === 0 && hours >= 48 ? `${hours / 24} days` : `${hours} hours`;
}

const n = (v: unknown) => Number(v ?? 0) || 0;

/** One count for a table cell: a number with thousands separators, or "none" for zero or missing. */
export function coverageCell(v: unknown): string {
  const c = n(v);
  return c > 0 ? c.toLocaleString("en-KE") : "none";
}

export interface AreaCoverage {
  areaKey: string;
  areaName: string;
  /** Items of the source's kind in this area: live places, live events, or items with trend counts in 7 days. */
  count: number;
}

export interface SourceQualityRow {
  key: string;
  label: string;
  group: SourceGroup | null;
  /** Null for sources that are not one of the 2.14 jobs. */
  kind: SourceKind | null;
  /** The database row, or null when the source has no row yet. */
  sourceId: string | null;
  state: SourceState;
  paused: boolean;
  optedOut: boolean;
  humanOnly: boolean;
  /** The switch is offered (a source row exists, and it is not our own checks). */
  hasSwitch: boolean;
  storedRows: number;
  /** The newest row the source stored, in any table that records its source ("last data received"). */
  lastDataAt: string | null;
  /** The newest run public.discovery_runs recorded for it, where a job writes one. */
  lastRunStartedAt: string | null;
  lastRunFinishedAt: string | null;
  freshness: Freshness;
  /** One entry per area row of the city, in order; zero when the source has nothing there. */
  areas: AreaCoverage[];
  areaTotal: number;
}

export interface BuildInput {
  /** public.admin_source_quality rows. */
  sources: readonly Row[];
  /** The city's area rows (admin_quality_coverage: area_key, area_name, area_order), in order. */
  areaRows: readonly Row[];
  /** public.admin_quality_area_sources rows (places per area and source key). */
  placesBySource: readonly Row[];
  /** public.admin_source_quality_areas rows (events and trend items per area and source key). */
  activityBySource: readonly Row[];
  /** The city these area rows belong to (rows of other cities are ignored). */
  cityId: string | null;
  now?: Date;
}

/** The staff source is our own checks: it has no job and no switch on this page. */
const OWN_CHECKS_KEY = "staff";

/**
 * One row per 2.14 source (even with no database row), then one per other source in the database.
 * Every row has every area row of the city: an area with nothing gives zero, never a missing cell.
 */
export function buildSourceQuality(input: BuildInput): { known: SourceQualityRow[]; other: SourceQualityRow[] } {
  const now = input.now ?? new Date();
  const byKey = new Map(input.sources.map((s) => [String(s.key), s]));
  const inCity = (r: Row) => input.cityId === null || String(r.city_id) === input.cityId;
  const areaRows = input.areaRows.filter(inCity).sort((a, b) => n(a.area_order) - n(b.area_order));

  const countFor = (key: string, areaKey: string, kind: SourceKind | null): number => {
    const places = input.placesBySource.find((r) => inCity(r) && r.source === key && r.area_key === areaKey);
    const act = input.activityBySource.find((r) => inCity(r) && r.source === key && r.area_key === areaKey);
    if (kind === "events") return n(act?.events);
    if (kind === "trends") return n(act?.trend_items);
    return n(places?.live_places);
  };

  const make = (key: string, label: string, group: SourceGroup | null, kind: SourceKind | null): SourceQualityRow => {
    const s = byKey.get(key) ?? null;
    const state = sourceState(s);
    const areas = areaRows.map((a) => ({ areaKey: String(a.area_key), areaName: String(a.area_name), count: countFor(key, String(a.area_key), kind) }));
    return {
      key,
      label,
      group,
      kind,
      sourceId: s ? String(s.source_id) : null,
      state,
      paused: s?.paused === true,
      optedOut: s?.opted_out === true,
      humanOnly: s?.human_only === true,
      hasSwitch: s !== null && key !== OWN_CHECKS_KEY,
      storedRows: n(s?.stored_rows),
      lastDataAt: s?.newest_stored_at ? String(s.newest_stored_at) : null,
      lastRunStartedAt: s?.last_run_started_at ? String(s.last_run_started_at) : null,
      lastRunFinishedAt: s?.last_run_finished_at ? String(s.last_run_finished_at) : null,
      freshness: freshnessOf(group ? kind : null, s?.newest_stored_at, state, now, n(s?.stored_rows)),
      areas,
      areaTotal: areas.reduce((sum, a) => sum + a.count, 0),
    };
  };

  const known = KNOWN_SOURCES.map((k) => make(k.key, byKey.has(k.key) ? String(byKey.get(k.key)!.name ?? k.label) : k.label, k.group, k.kind));
  const knownKeys = new Set(KNOWN_SOURCES.map((k) => k.key));
  const other = input.sources
    .filter((s) => !knownKeys.has(String(s.key)))
    .map((s) => make(String(s.key), String(s.name ?? s.key), null, null))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { known, other };
}

/** The area columns to show: the city's area rows in their order (the rest of the box has the last order). */
export function areaColumns(areaRows: readonly Row[], cityId: string | null): { areaKey: string; areaName: string }[] {
  return areaRows
    .filter((r) => cityId === null || String(r.city_id) === cityId)
    .map((r) => ({ areaKey: String(r.area_key), areaName: String(r.area_name), order: n(r.area_order) }))
    .sort((a, b) => a.order - b.order)
    .map(({ areaKey, areaName }) => ({ areaKey, areaName }));
}

/**
 * One city at a time: ?city=<slug>, else Nairobi, else the first city that has area rows. Shared by
 * the by-area page and the by-source page so both choose the same way.
 */
export function pickCity(cities: readonly Row[], coverage: readonly Row[], slug?: string): Row | null {
  const withRows = new Set(coverage.map((r) => String(r.city_id)));
  const has = (c: Row) => withRows.has(String(c.id));
  return cities.find((c) => c.slug === slug && has(c)) ?? cities.find((c) => c.slug === "nairobi" && has(c)) ?? cities.find(has) ?? null;
}

/** What the page says a count column means for a kind of source. */
export function coverageUnit(kind: SourceKind | null): string {
  if (kind === "events") return "live events";
  if (kind === "trends") return "items with trend counts in 7 days";
  return "live places";
}
