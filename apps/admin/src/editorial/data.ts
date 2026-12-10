import "server-only";
import { staffClient } from "../server/supabase.ts";
import type { Staff } from "../server/session.ts";
import type { PickPlace } from "./rules.ts";

/**
 * Reads for the Editorial screen. Like the console's other reads they run as the signed-in staff
 * member, so row-level security decides what comes back (curators and the founder see unpublished
 * picks too), each names its columns, and a failed read throws.
 */
function rows<T>(r: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (r.error) throw new Error(`Could not read ${what}: ${r.error.message}`);
  return (r.data ?? []) as T[];
}

export interface AreaRow {
  id: string;
  name: string;
  slug: string;
  city_id: string;
}

export interface PickRow {
  id: string;
  place_id: string;
  reason: string;
  position: number;
  published: boolean;
  published_at: string | null;
}

export type PlaceRow = PickPlace & { locality: string | null; category: string };

const PLACE_COLS = "id, name, area_id, listing_status, status, last_verified, locality, category";

export async function areaList(staff: Staff): Promise<AreaRow[]> {
  return rows<AreaRow>(await staffClient(staff.accessToken).from("areas").select("id, name, slug, city_id").order("name").limit(500), "the areas");
}

/** The city's time zone, for the month; null when it cannot be read (the page then uses Nairobi's). */
export async function cityTimeZone(staff: Staff, cityId: string): Promise<string | null> {
  const r = await staffClient(staff.accessToken).from("cities").select("time_zone").eq("id", cityId).maybeSingle();
  if (r.error) throw new Error(`Could not read the city: ${r.error.message}`);
  return (r.data as { time_zone: string } | null)?.time_zone ?? null;
}

export async function picksFor(staff: Staff, areaId: string, month: string): Promise<PickRow[]> {
  return rows<PickRow>(
    await staffClient(staff.accessToken)
      .from("editorial_picks")
      .select("id, place_id, reason, position, published, published_at")
      .eq("area_id", areaId)
      .eq("month", month)
      .order("position")
      .limit(40),
    "the picks",
  );
}

export async function placesByIds(staff: Staff, ids: string[]): Promise<PlaceRow[]> {
  if (ids.length === 0) return [];
  return rows<PlaceRow>(await staffClient(staff.accessToken).from("places").select(PLACE_COLS).in("id", ids.slice(0, 80)), "the places");
}

/** Live places in the area to pick from: by name, or the most recently checked first. */
export async function searchPlaces(staff: Staff, opts: { areaId: string; q: string; exclude: string[] }): Promise<PlaceRow[]> {
  let query = staffClient(staff.accessToken).from("places").select(PLACE_COLS).eq("area_id", opts.areaId).eq("listing_status", "live");
  const q = opts.q.replace(/[%_*,()\\]/g, " ").trim().slice(0, 60);
  query = q ? query.ilike("name", `%${q}%`).order("name") : query.not("last_verified", "is", null).order("last_verified", { ascending: false });
  const found = rows<PlaceRow>(await query.limit(60), "places");
  const skip = new Set(opts.exclude);
  return found.filter((p) => !skip.has(p.id)).slice(0, 25);
}
