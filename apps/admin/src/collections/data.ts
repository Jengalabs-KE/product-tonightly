import "server-only";
import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { staffClient } from "../server/supabase.ts";
import type { Staff } from "../server/session.ts";
import { collectionDef, parseCollections, type CollectionDef } from "./defs.ts";
import type { EventFacts, VenueFacts } from "./rules.ts";

/**
 * Reads for the collections screen. Like the console's other reads they run as the signed-in staff
 * member, so row-level security decides what comes back, each names its columns, and a failed read
 * throws (the page shows the error, not an empty list that looks like "nothing to do").
 */
type Row = Record<string, unknown>;

function db(staff: Staff) {
  return staffClient(staff.accessToken);
}

function rows<T = Row>(r: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (r.error) throw new Error(`Could not read ${what}: ${r.error.message}`);
  return (r.data ?? []) as T[];
}

const VENUE_COLS = "id, name, locality, listing_status, status, last_verified, city_id, category, subcategory, booking_method, age_limit";

export const DEF_KEY_PREFIX = "collections.def.";

/** The rules the database holds (the authority). A row that does not parse is named, not guessed at. */
export async function loadedDefs(staff: Staff): Promise<{ defs: CollectionDef[]; unreadable: string[] }> {
  const data = rows<{ key: string; value: unknown }>(
    await db(staff).from("app_config").select("key, value").eq("scope", "global").like("key", `${DEF_KEY_PREFIX}%`).limit(100),
    "the collection rules",
  );
  const defs: CollectionDef[] = [];
  const unreadable: string[] = [];
  for (const r of data) {
    const parsed = collectionDef.safeParse(r.value);
    if (parsed.success) defs.push(parsed.data);
    else unreadable.push(r.key.slice(DEF_KEY_PREFIX.length));
  }
  return { defs, unreadable };
}

/** The rules in ops/collections/collections.toml, for the founder's "load the rules" button. */
export async function fileDefs(): Promise<{ ok: true; defs: CollectionDef[] } | { ok: false; reason: string }> {
  const candidates = [
    process.env.COLLECTIONS_TOML,
    join(process.cwd(), "../../ops/collections/collections.toml"),
    join(process.cwd(), "ops/collections/collections.toml"),
  ].filter((p): p is string => Boolean(p) && isAbsolute(p!));
  for (const path of candidates) {
    let text: string;
    try {
      text = await readFile(path, "utf8");
    } catch {
      continue;
    }
    try {
      return { ok: true, defs: parseCollections(text) };
    } catch (err) {
      return { ok: false, reason: (err as Error).message };
    }
  }
  return { ok: false, reason: "ops/collections/collections.toml was not found next to the console (set COLLECTIONS_TOML to its full path)." };
}

export interface CollectionRow {
  id: string;
  slug: string | null;
  title: string;
  occasion: string | null;
  city_id: string | null;
  published: boolean;
  published_at: string | null;
  updated_at: string;
  items: unknown;
}

const COLLECTION_COLS = "id, slug, title, occasion, city_id, published, published_at, updated_at, items";

export function memberIds(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const ids: string[] = [];
  for (const it of items) {
    if (it && typeof it === "object" && typeof (it as Row).place_id === "string") ids.push((it as Row).place_id as string);
  }
  return ids;
}

export function eventMemberIds(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const ids: string[] = [];
  for (const it of items) {
    if (it && typeof it === "object" && typeof (it as Row).event_id === "string") ids.push((it as Row).event_id as string);
  }
  return ids;
}

const EVENT_COLS = "id, title, venue_text, starts_at, ends_at, status, listing_status, city_id";

/** The events behind some IDs, in the order asked for. */
export async function eventsByIds(staff: Staff, ids: string[]): Promise<EventFacts[]> {
  const found = new Map<string, EventFacts>();
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    for (const e of rows<EventFacts>(await db(staff).from("events").select(EVENT_COLS).in("id", chunk), "the events")) found.set(e.id, e);
  }
  return ids.flatMap((id) => (found.has(id) ? [found.get(id)!] : []));
}

/** Live events still to come (or on now) in the collection's city, soonest first. */
export async function searchEvents(staff: Staff, opts: { cityId: string | null; q: string; exclude: string[] }): Promise<EventFacts[]> {
  const now = Date.now();
  const q = opts.q.replace(/[%_*,()\\]/g, " ").trim().slice(0, 60);
  const read = async (column: "starts_at" | "ends_at", from: number) => {
    let query = db(staff).from("events").select(EVENT_COLS).eq("listing_status", "live").neq("status", "cancelled").gte(column, new Date(from).toISOString());
    if (opts.cityId) query = query.eq("city_id", opts.cityId);
    if (q) query = query.ilike("title", `%${q}%`);
    return rows<EventFacts>(await query.order("starts_at").limit(80), "events");
  };
  // Two reads: what starts from three hours ago, and what started earlier but has not ended (a long festival).
  const [soon, running] = await Promise.all([read("starts_at", now - 3 * 3_600_000), read("ends_at", now)]);
  const skip = new Set(opts.exclude);
  const found = new Map([...running, ...soon].map((e) => [e.id, e]));
  return [...found.values()]
    .filter((e) => !skip.has(e.id) && (e.ends_at ? Date.parse(e.ends_at) : Date.parse(e.starts_at) + 3 * 3_600_000) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, 40);
}

export async function collectionRows(staff: Staff): Promise<CollectionRow[]> {
  return rows<CollectionRow>(
    await db(staff).from("curated_collections").select(COLLECTION_COLS).not("slug", "is", null).limit(100),
    "the collections",
  );
}

export async function collectionById(staff: Staff, id: string): Promise<CollectionRow | null> {
  const r = await db(staff).from("curated_collections").select(COLLECTION_COLS).eq("id", id).maybeSingle();
  if (r.error) throw new Error(`Could not read the collection: ${r.error.message}`);
  return (r.data as CollectionRow | null) ?? null;
}

/** The venues behind some IDs, in the order asked for, 80 IDs a request. */
export async function venuesByIds(staff: Staff, ids: string[]): Promise<VenueFacts[]> {
  const found = new Map<string, VenueFacts>();
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    for (const v of rows<VenueFacts>(await db(staff).from("places").select(VENUE_COLS).in("id", chunk), "the venues")) found.set(v.id, v);
  }
  return ids.flatMap((id) => (found.has(id) ? [found.get(id)!] : []));
}

/** Live venues in the collection's city to pick from: by name, or the most recently checked first. */
export async function searchVenues(staff: Staff, opts: { cityId: string | null; q: string; exclude: string[] }): Promise<VenueFacts[]> {
  let query = db(staff).from("places").select(VENUE_COLS).eq("listing_status", "live");
  if (opts.cityId) query = query.eq("city_id", opts.cityId);
  const q = opts.q.replace(/[%_*,()\\]/g, " ").trim().slice(0, 60);
  query = q ? query.ilike("name", `%${q}%`).order("name") : query.not("last_verified", "is", null).order("last_verified", { ascending: false });
  const found = rows<VenueFacts>(await query.limit(60), "venues");
  const skip = new Set(opts.exclude);
  return found.filter((v) => !skip.has(v.id)).slice(0, 25);
}
