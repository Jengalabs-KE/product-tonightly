/**
 * A fake database for the advisory unit tests: a tagged-template `tx` that answers the few reads the
 * suggestion paths make, by the words in the SQL. Every statement is recorded. Ids and names are
 * made up; no real place or person.
 */
import type { Deps } from "../../../deps";
import type { Db, Tx } from "../../../lib/db";

export const CITY = "00000000-0000-4000-8000-0000000c0001";
export const CBD = "00000000-0000-4000-8000-0000000a0001";
export const WESTLANDS = "00000000-0000-4000-8000-0000000a0002";
export const KILIMANI = "00000000-0000-4000-8000-0000000a0003";
export const AREA_NAMES: Record<string, string> = { [CBD]: "CBD", [WESTLANDS]: "Westlands", [KILIMANI]: "Kilimani" };

export const P_CBD = "00000000-0000-4000-8000-0000000b0001";
export const P_WEST = "00000000-0000-4000-8000-0000000b0002";
export const P_KILI = "00000000-0000-4000-8000-0000000b0003";
export const E_CBD = "00000000-0000-4000-8000-0000000e0001";
export const E_WEST = "00000000-0000-4000-8000-0000000e0002";

export const PLACE_AREA: Record<string, string> = { [P_CBD]: CBD, [P_WEST]: WESTLANDS, [P_KILI]: KILIMANI };
export const EVENT_AREA: Record<string, string> = { [E_CBD]: CBD, [E_WEST]: WESTLANDS };
export const PLACE_NAME: Record<string, string> = { [P_CBD]: "Test CBD Grill", [P_WEST]: "Test Westlands Bar", [P_KILI]: "Test Kilimani Cafe" };

export interface AdvRow {
  id: string;
  areaId: string;
  level: "warn" | "hide";
  message: string;
  firstDay: string;
  lastDay: string;
  liftedAt?: Date | null;
}

export function adv(id: string, areaId: string, level: "warn" | "hide", firstDay: string, lastDay = firstDay, message = "Made-up protest march: roads closed in the area."): AdvRow {
  return { id: `00000000-0000-4000-8000-0000000d000${id}`, areaId, level, message, firstDay, lastDay };
}

export interface Call {
  text: string;
  values: unknown[];
}

export interface FakeOpts {
  advisories?: AdvRow[];
  /** Throw on the advisory read (the "read fails" case). */
  failAdvisories?: boolean;
  /** Rows for the plain events list (GET /events). */
  events?: { id: string; startsAt: Date; placeId: string | null; title: string }[];
}

const isFragment = (strings: TemplateStringsArray) => strings.length === 1 && strings[0] === "";

export function fakeDeps(opts: FakeOpts = {}) {
  const calls: Call[] = [];
  const logs: { level: string; msg: string; fields?: Record<string, unknown> }[] = [];
  const tx = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    if (!isFragment(strings)) calls.push({ text, values });
    return Promise.resolve(answer(text, values, opts));
  }) as unknown as Tx;
  const db = {
    service: async (_actor: string | null, fn: (t: Tx) => Promise<unknown>) => fn(tx),
    asCaller: async (_user: string | null, fn: (t: Tx) => Promise<unknown>) => fn(tx),
  } as unknown as Db;
  const log = {
    info: (msg: string, fields?: Record<string, unknown>) => logs.push({ level: "info", msg, fields }),
    warn: (msg: string, fields?: Record<string, unknown>) => logs.push({ level: "warn", msg, fields }),
    error: (msg: string, fields?: Record<string, unknown>) => logs.push({ level: "error", msg, fields }),
  };
  const deps = { db, log, config: { jwtSecret: "test-secret-for-unit-tests-only-000000" }, limiter: { hit: async () => undefined } } as unknown as Deps;
  return { deps, calls, logs };
}

function answer(text: string, values: unknown[], o: FakeOpts): unknown[] {
  if (/from public\.area_advisories v/.test(text)) {
    if (o.failAdvisories) throw new Error("connection refused (test)");
    const fromDay = String(values[0]);
    return (o.advisories ?? [])
      .filter((a) => !a.liftedAt && a.lastDay >= fromDay)
      .map((a) => ({ ...a, liftedAt: a.liftedAt ?? null, areaName: AREA_NAMES[a.areaId], cityId: CITY, citySlug: "nairobi" }));
  }
  if (/'place:' \|\| p\.id/.test(text)) {
    const places = (values[0] as string[]) ?? [];
    const events = (values[1] as string[]) ?? [];
    return [
      ...places.map((id) => ({ key: `place:${id}`, areaId: PLACE_AREA[id] ?? null })),
      ...events.map((id) => ({ key: `event:${id}`, areaId: EVENT_AREA[id] ?? null })),
    ];
  }
  if (/select a\.id, a\.name, a\.city_id from public\.areas a/.test(text)) {
    return Object.entries(AREA_NAMES).map(([id, name]) => ({ id, name, cityId: CITY }));
  }
  if (/from public\.areas a join public\.cities c/.test(text)) {
    return Object.entries(AREA_NAMES).map(([id, name], i) => ({ id, name, aliases: [], lat: -1.28 + i / 100, lng: 36.82 }));
  }
  if (/select c\.time_zone from public\.cities/.test(text)) return [{ timeZone: "Africa/Nairobi" }];
  if (/from public\.places p left join public\.areas a on a\.id = p\.area_id/.test(text)) {
    const ids = (values.find((v) => Array.isArray(v)) as string[]) ?? [];
    return ids.filter((id) => PLACE_NAME[id]).map((id) => placeRow(id));
  }
  if (/from public\.events e left join public\.places p/.test(text) && /e\.subcategories/.test(text)) {
    const ids = (values.find((v) => Array.isArray(v)) as string[]) ?? [];
    return ids.map((id) => tillyEventRow(id));
  }
  if (/from public\.events e where e\.starts_at >=/.test(text)) {
    return (o.events ?? []).map((e) => ({
      id: e.id, title: e.title, category: "music", startsAt: e.startsAt, endsAt: null, placeId: e.placeId, venueText: null,
      priceFromMinor: null, currency: null, status: "scheduled", label: "found", lastChecked: null,
    }));
  }
  if (/from public\.places p where p\.id = \?/.test(text) && /p\.address/.test(text)) {
    const id = String(values[0]);
    return [{ ...placeCard(id), address: null, cityId: CITY, phone: null, whatsapp: null, website: null, instagram: null, hours: null,
      bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null }];
  }
  if (/from public\.place_sources/.test(text)) return [];
  // No staff pause. The real function always returns one row.
  if (/from private\.agent_pauses_on\(/.test(text)) return [{ agent: false, venue: false, city: false }];
  if (/select city_id from public\.users/.test(text)) return [{ cityId: CITY }];
  if (/select slug from public\.cities/.test(text)) return [{ slug: "nairobi" }];
  if (/select id from public\.places where id = any/.test(text)) return ((values[0] as string[]) ?? []).map((id) => ({ id }));
  return [];
}

function placeCard(id: string) {
  return {
    id, name: PLACE_NAME[id] ?? "Test place", category: "food", subcategory: null, lat: -1.28, lng: 36.82, areaId: PLACE_AREA[id] ?? null,
    priceBand: 2, pricePerHeadMinor: 150000, currency: "KES", status: "open", isClaimed: false, distanceM: null,
  };
}

function placeRow(id: string) {
  return {
    id, name: PLACE_NAME[id], category: "food", subcategory: "grill", area: AREA_NAMES[PLACE_AREA[id]!] ?? null, pricePerHeadMinor: 150000,
    ageLimit: null, groupCapacity: 20, hours: null, bookingMethod: "call", optedIn: false, confidence: 0.9, checkedAt: new Date(),
    isClaimed: true, lastVerified: new Date(), website: "https://venue.example.test", whatsapp: null, status: "open",
    sources: ["staff"], tags: ["grill"], dietTags: [],
  };
}

function tillyEventRow(id: string) {
  return {
    id, title: `Test event ${id.slice(-4)}`, category: "events", subcategories: ["live_music"], placeId: null, venue: "Test venue",
    area: AREA_NAMES[EVENT_AREA[id]!] ?? null, startsAt: new Date("2026-12-10T17:00:00Z"), endsAt: null, priceFromMinor: 0,
    ticketUrl: "https://tickets.example.test/e", ageLimit: null, status: "scheduled", label: "verified", confidence: 0.9, checkedAt: new Date(),
  };
}

/** A ranked row as B25's search returns it. */
export function ranked(kind: "place" | "event" | "deal" | "list", id: string, display: Record<string, unknown> = {}) {
  return { kind, id, score: 1, parts: {}, flags: [] as string[], display: { name: id, ...display } as Record<string, unknown>, relevance: 1 };
}
