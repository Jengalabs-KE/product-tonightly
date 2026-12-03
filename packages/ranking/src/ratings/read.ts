import type { Queryable } from "../db.js";
import type { OutsideRatingInput } from "./bySource.js";

/**
 * Reads the outside ratings for one place through `private.place_vendor_ratings` (supabase b27_01), which
 * applies every switch itself: vendor sources off, a paused or opted-out source, a market with vendor data
 * off, a place that is not live. While the vendor stays paused (plan/10, 30 Nov) this returns an empty list.
 * Runs as the service key, like the rest of this package.
 */
export async function readOutsideRatings(db: Queryable, placeId: string, market?: string | null): Promise<OutsideRatingInput[]> {
  const { rows } = await db.query<{ items: unknown }>(
    "select private.place_vendor_ratings($1::uuid, $2::char(2)) as items",
    [placeId, market ?? null],
  );
  return parseOutsideRatings(rows[0]?.items);
}

/** Keeps only well-formed items; anything else is dropped rather than shown wrong. */
export function parseOutsideRatings(raw: unknown): OutsideRatingInput[] {
  const list = typeof raw === "string" ? safeJson(raw) : raw;
  if (!Array.isArray(list)) return [];
  const out: OutsideRatingInput[] = [];
  for (const it of list) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    if (typeof o.source !== "string" || typeof o.label !== "string") continue;
    if (typeof o.rating !== "number" && typeof o.rating !== "string") continue;
    out.push({
      source: o.source,
      label: o.label,
      via: typeof o.via === "string" ? o.via : null,
      rating: o.rating,
      count: typeof o.count === "number" ? o.count : typeof o.count === "string" && o.count !== "" ? Number(o.count) : null,
      checkedOn: typeof o.checkedOn === "string" ? o.checkedOn : null,
      moreUrl: typeof o.moreUrl === "string" ? o.moreUrl : null,
    });
  }
  return out;
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
