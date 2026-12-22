// pu1: a MADE-UP fixture for the full-data screens (U1 board), shared by web and phone until a live route
// serves trend counts, per-fact sources and the source registry. Place names are the prototype's; no real
// venue, person, handle or number. Counts are counts only: the records have no room for who posted.
// Shown only behind the server setting TONIGHTLY_U1=fixtures (phone: EXPO_PUBLIC_U1=fixtures).
// Import from "@tonightly/contracts/u1-fixture", so it stays out of every other bundle.
import { DataSourceList, EventRecord, PlaceRecord, TrendRecord, type DataSource, type DataSourceId } from "./data-rules";

const on = (s: Omit<DataSource, "state" | "lastOkAt">): DataSource => ({ ...s, state: "on", lastOkAt: null });

/** The registry, in the order the sources screen lists it. lastOkAt is filled in by loadU1. */
export const U1_REGISTRY: DataSource[] = DataSourceList.parse([
  on({ id: "overture", label: "Overture", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "openstreetmap", label: "OpenStreetMap", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "foursquare_open", label: "Foursquare open places", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "venue_site", label: "Venue sites", gives: "Hours, menus, prices and photos", group: "Venue sites and claimed pages", cadence: "weekly" }),
  on({ id: "venue_claim", label: "Claimed pages", gives: "Facts a venue fixes itself", group: "Venue sites and claimed pages", cadence: "weekly" }),
  on({ id: "gmaps_public", label: "Google Maps public pages", gives: "Ratings and how many", group: "Google Maps public pages", cadence: "weekly" }),
  on({ id: "ticket_seller", label: "Ticket and event pages", gives: "Events, times and ticket prices", group: "Ticket and event pages", cadence: "daily" }),
  on({ id: "tiktok_cc", label: "TikTok Creative Center", gives: "Public trend counts", group: "TikTok Creative Center", cadence: "hourly" }),
  on({ id: "instagram_public", label: "Instagram public counts", gives: "Public post counts that name a place", group: "Instagram public counts", cadence: "hourly" }),
  on({ id: "takes", label: "Takes on Plansy", gives: "Our own Takes, counted exactly", group: "Takes on Plansy", cadence: "hourly" }),
]);

const week = (n: number, last: number) => {
  // Seven days that add up to n, the last days busiest.
  const base = Math.floor(n / 10);
  const daily = [base, base, base, base, base, base, 0];
  daily[6] = n - base * 6;
  return { week: n, lastWeek: last, daily };
};

export const U1_TRENDS: TrendRecord[] = [
  { placeId: "u1-stage-nine", name: "Stage Nine Bar", kind: "Live music bar", area: "Westlands", counts: { tiktok_cc: week(70, 30), instagram_public: week(55, 30), takes: { week: 6 } }, newOnFeed: false },
  { placeId: "u1-mlima", name: "Mlima Rooftop", kind: "Rooftop bar", area: "Westlands", counts: { tiktok_cc: week(60, 50), instagram_public: week(42, 45), takes: { week: 4 } }, newOnFeed: false },
  { placeId: "u1-sauti", name: "Sauti Lounge", kind: "Lounge", area: "Kilimani", counts: { tiktok_cc: week(45, 40), instagram_public: week(28, 25), takes: { week: 2 } }, newOnFeed: false },
  { placeId: "u1-kona", name: "Kona Late", kind: "Late bar", area: "Westlands", counts: { tiktok_cc: week(31, 0), instagram_public: week(20, 0) }, newOnFeed: true },
  { placeId: "u1-chai", name: "Chai na Chapo", kind: "Cafe", area: "CBD", counts: { tiktok_cc: week(21, 18), instagram_public: week(12, 12), takes: { week: 3 } }, newOnFeed: false },
  { placeId: "u1-leaf", name: "Leaf Garden", kind: "Garden bar", area: "Karen", counts: { tiktok_cc: week(8, 9), instagram_public: week(6, 5), takes: { week: 1 } }, newOnFeed: false },
  { placeId: "u1-moto", name: "Moto Choma Garden", kind: "Nyama choma", area: "Karen", counts: { tiktok_cc: week(10, 10), instagram_public: week(5, 4) }, newOnFeed: false },
].map((t) => TrendRecord.parse(t));

/** The area chips on the trending feed. */
export const U1_AREAS = ["Westlands", "Karen"] as const;

// ---------------------------------------------------------------------------------------------------
// pu1b: places and events. Times are built from `now` so the fixture never goes stale by itself;
// the stale scenarios age it on purpose. Photo addresses are example.com: nothing real loads.

const DAY = 24 * 60 * 60_000;
/** A Nairobi wall-clock time `days` after today (Nairobi is UTC+3 all year). */
export function nairobiAt(now: Date, days: number, hh: number, mm = 0): string {
  const n = new Date(now.getTime() + 3 * 60 * 60_000); // Nairobi wall clock as UTC fields
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + days, hh - 3, mm)).toISOString();
}
const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY).toISOString();
const photo = (name: string, source: "venue_site" | "venue_claim", alt: string) => ({ url: `https://example.com/u1/${name}.jpg`, source, alt });
const WEEK = (open: string, close: string) => (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).map((day) => ({ day, range: `${open} to ${close}` }));

export function u1Places(now: Date): PlaceRecord[] {
  const checked = ago(now, 3);
  return [
    {
      id: "u1-mlima", name: "Mlima Rooftop", kind: "Rooftop bar", area: "Westlands", distanceM: 1200,
      openStatus: { state: "open", time: "1am" },
      hours: { days: WEEK("4pm", "1am"), source: "venue_site", checkedAt: checked },
      rating: { value: 4.4, count: 1234, source: "gmaps_public", checkedAt: checked },
      photos: [
        photo("mlima-terrace", "venue_site", "The roof terrace at dusk"), photo("mlima-bar", "venue_site", "The bar"), photo("mlima-view", "venue_site", "The view over Westlands"),
        photo("mlima-table", "venue_claim", "A table for six"), photo("mlima-grill", "venue_site", "The grill"), photo("mlima-stairs", "venue_site", "The stairs up"),
      ],
      menu: { items: [{ item: "Masala fries", priceMinor: 65_000 }, { item: "Beef skewers", priceMinor: 120_000 }, { item: "Dawa cocktail", priceMinor: 90_000 }], avgPerPersonMinor: 180_000, currency: "KES", source: "venue_site", checkedAt: checked },
      eventIds: ["u1-sundowner"],
      facts: [
        { field: "name", sources: ["overture", "openstreetmap"], checkedAt: checked },
        { field: "kind", sources: ["overture"], checkedAt: checked },
        { field: "address", sources: ["overture", "openstreetmap"], checkedAt: checked },
        { field: "hours", sources: ["venue_site"], checkedAt: checked },
        { field: "photos", sources: ["venue_site"], checkedAt: checked },
        { field: "rating", sources: ["gmaps_public"], checkedAt: checked },
        { field: "menu", sources: ["venue_site"], checkedAt: checked },
        { field: "events", sources: ["ticket_seller"], checkedAt: checked },
        { field: "phone", sources: [], checkedAt: null },
      ],
      lastCheckedAt: checked,
      takesPlansyBookings: true,
    },
    {
      id: "u1-leaf", name: "Leaf Garden", kind: "Garden bar", area: "Karen", distanceM: null,
      openStatus: null, hours: null, rating: null, photos: [], menu: null, eventIds: [],
      facts: [{ field: "address", sources: ["openstreetmap"], checkedAt: checked }],
      lastCheckedAt: checked,
      takesPlansyBookings: false,
    },
    {
      id: "u1-kona", name: "Kona Late", kind: "Late bar", area: "Westlands", distanceM: 800,
      openStatus: { state: "open", time: "midnight" },
      hours: { days: WEEK("6pm", "midnight"), source: "venue_site", checkedAt: ago(now, 22) },
      rating: { value: 4.1, count: 380, source: "gmaps_public", checkedAt: ago(now, 22) },
      photos: [photo("kona-front", "venue_site", "The front door")],
      menu: null, eventIds: [],
      facts: [{ field: "address", sources: ["overture"], checkedAt: ago(now, 22) }, { field: "hours", sources: ["venue_site"], checkedAt: ago(now, 22) }],
      lastCheckedAt: ago(now, 22),
      takesPlansyBookings: false,
    },
  ].map((p) => PlaceRecord.parse(p));
}

export function u1Events(now: Date): EventRecord[] {
  const checked = nairobiAt(now, 0, 6);
  const ev = (e: Omit<EventRecord, "currency" | "checkedAt" | "endsAt"> & Partial<EventRecord>) => EventRecord.parse({ currency: "KES", checkedAt: checked, endsAt: null, ...e });
  return [
    ev({ id: "u1-benga", name: "Benga Thursday", placeId: "u1-sauti", venueName: "Sauti Lounge", startsAt: nairobiAt(now, 0, 21), priceMinor: 150_000, ticketState: "few_left", source: "ticket_seller", ticketUrl: "https://tickets.example.com/benga-thursday", tags: ["live_music"] }),
    ev({ id: "u1-jazz", name: "Garden jazz", placeId: "u1-leaf", venueName: "Leaf Garden", startsAt: nairobiAt(now, 1, 19), priceMinor: null, ticketState: null, source: "venue_site", tags: ["live_music"] }),
    ev({ id: "u1-market", name: "Night market", placeId: "u1-chai", venueName: "Chai na Chapo", startsAt: nairobiAt(now, 2, 17), priceMinor: null, ticketState: null, source: "venue_site", tags: [] }),
    ev({ id: "u1-sundowner", name: "Sundowner set", placeId: "u1-mlima", venueName: "Mlima Rooftop", startsAt: nairobiAt(now, 2, 18), priceMinor: 100_000, ticketState: "on_sale", source: "ticket_seller", tags: [] }),
    ev({ id: "u1-gengetone", name: "Gengetone night", placeId: "u1-stage-nine", venueName: "Stage Nine Bar", startsAt: nairobiAt(now, 6, 22), priceMinor: 80_000, ticketState: "on_sale", source: "ticket_seller", tags: ["live_music"] }),
  ];
}

// ---------------------------------------------------------------------------------------------------
// Where the screens get their data. Today: the fixture, with a scenario so each board state can be
// reviewed. Later: the live route, same shape.

export const U1_SCENARIOS = ["ok", "stale", "error", "tiktok-paused", "trends-paused", "instagram-waiting", "ticket-paused", "quiet-tonight", "offline"] as const;
export type U1Scenario = (typeof U1_SCENARIOS)[number];

export function scenarioOf(v: unknown): U1Scenario {
  return typeof v === "string" && (U1_SCENARIOS as readonly string[]).includes(v) ? (v as U1Scenario) : "ok";
}

export type U1Data =
  | {
      status: "ready";
      registry: DataSource[];
      trends: TrendRecord[];
      lastRunAt: string | null;
      places: PlaceRecord[];
      events: EventRecord[];
      /** When the daily event run last finished. */
      runFinishedAt: string | null;
      /** Offline: when the lists were saved on this device. */
      savedAt?: string;
    }
  | { status: "error" };

const PAUSED: Record<U1Scenario, DataSourceId[]> = {
  ok: [],
  stale: [],
  error: [],
  "tiktok-paused": ["tiktok_cc"],
  "trends-paused": ["tiktok_cc", "instagram_public"],
  // Instagram waits for the owner's own login on the server (decisions 46, 51, 52): paused, not zero.
  "instagram-waiting": ["instagram_public"],
  "ticket-paused": ["ticket_seller"],
  "quiet-tonight": [],
  offline: [],
};

const MINUTE = 60_000;
const CADENCE_MS = { hourly: 60 * MINUTE, daily: 24 * 60 * MINUTE, weekly: 7 * 24 * 60 * MINUTE } as const;

export async function loadU1(scenario: U1Scenario, now: Date = new Date()): Promise<U1Data> {
  if (scenario === "error") return { status: "error" };
  const lastRunAt = new Date(now.getTime() - (scenario === "stale" ? 240 : 20) * MINUTE).toISOString();
  const registry = U1_REGISTRY.map((s) => {
    const paused = PAUSED[scenario].includes(s.id);
    return { ...s, state: paused ? ("paused" as const) : ("on" as const), lastOkAt: paused ? null : new Date(now.getTime() - Math.min(CADENCE_MS[s.cadence], 20 * MINUTE)).toISOString() };
  });
  const today = new Date(nairobiAt(now, 0, 0)).getTime();
  const events = u1Events(now).filter((e) => scenario !== "quiet-tonight" || Date.parse(e.startsAt) >= today + 29 * 60 * MINUTE);
  return {
    status: "ready",
    registry,
    trends: U1_TRENDS,
    lastRunAt,
    places: u1Places(now),
    events,
    runFinishedAt: scenario === "stale" ? nairobiAt(now, -1, 6) : nairobiAt(now, 0, 6),
    ...(scenario === "offline" ? { savedAt: new Date(now.getTime() - 48 * MINUTE).toISOString() } : {}),
  };
}
