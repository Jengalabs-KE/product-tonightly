import { isGoingOut, isPlaceCategory, type Category, type PlaceCategory } from "./categories";
import type { PlacePin } from "./types";

/**
 * Small API client over the Supabase REST endpoint (PostgREST).
 * Kept free of SDK imports so web, mobile and tests share it as is.
 */
export interface ApiConfig {
  /** e.g. http://127.0.0.1:54321 for the local Supabase stack. */
  url: string;
  /** Public anon key. Never a service key in an app. */
  anonKey: string;
  fetch?: typeof fetch;
}

export interface BBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

/** Nairobi, as used for the first import. */
export const NAIROBI_BBOX: BBox = { minLng: 36.65, minLat: -1.45, maxLng: 37.1, maxLat: -1.16 };

export interface CategoryCount {
  category: PlaceCategory;
  count: number;
}

/** Compact row from the places_pins() database function (short keys keep the payload small). */
export interface PinRow {
  id: string;
  n: string;
  c: string;
  s: string | null;
  x: number;
  y: number;
  a: string | null;
}

export function pinFromRow(row: PinRow): PlacePin | null {
  if (!isPlaceCategory(row.c)) return null;
  return {
    id: row.id,
    name: row.n,
    category: row.c,
    subcategory: row.s,
    location: { lng: row.x, lat: row.y },
    address: row.a,
  };
}

export function pinsFromRows(rows: PinRow[]): PlacePin[] {
  return rows.map(pinFromRow).filter((p): p is PlacePin => p !== null);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function createApi(config: ApiConfig) {
  const doFetch = config.fetch ?? fetch;
  const base = config.url.replace(/\/$/, "");

  async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const res = await doFetch(`${base}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new ApiError(`${fn} failed: ${res.status} ${await res.text()}`, res.status);
    return (await res.json()) as T;
  }

  return {
    /** Compact rows for every going-out place inside a box (what a server passes on to a browser). */
    async placePinRows(bbox: BBox, categories?: Category[]): Promise<PinRow[]> {
      const rows = await rpc<PinRow[] | null>("places_pins", {
        min_lng: bbox.minLng,
        min_lat: bbox.minLat,
        max_lng: bbox.maxLng,
        max_lat: bbox.maxLat,
        cats: categories && categories.length ? categories : null,
      });
      return (rows ?? []).filter((r) => isGoingOut(r.c, r.s));
    },

    /** Every going-out place pin inside a box, optionally for some categories only. */
    async placePins(bbox: BBox, categories?: Category[]): Promise<PlacePin[]> {
      return pinsFromRows(await this.placePinRows(bbox, categories));
    },

    /** Place count per category inside a box. */
    async categoryCounts(bbox: BBox): Promise<CategoryCount[]> {
      const rows = await rpc<{ category: string; count: number }[]>("place_category_counts", {
        min_lng: bbox.minLng,
        min_lat: bbox.minLat,
        max_lng: bbox.maxLng,
        max_lat: bbox.maxLat,
      });
      return rows
        .filter((r) => isPlaceCategory(r.category))
        .map((r) => ({ category: r.category as PlaceCategory, count: Number(r.count) }));
    },
  };
}

export type Api = ReturnType<typeof createApi>;
