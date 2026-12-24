import { EDITORIAL_TIME_ZONE, editorialMonth } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { leaveOut18 } from "../../lib/age";
import { iso, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

/**
 * The editorial lane (ps29, docs/product/24-editorial-lane.md). GET /editorial gives the current
 * month's published picks for an area, in the curator's order, with the place card and the reason.
 *
 * - "This month" is the calendar month in the area's city time zone (Africa/Nairobi at launch), so
 *   it turns at local midnight, not at midnight UTC.
 * - A pick shows only while its place is live, open, still in the area, has no takedown request and
 *   the venue has not opted out or paused (private.editorial_showable). That needs the takedown and
 *   opt-out tables, which no app role reads, so the read runs with the service key and returns only
 *   public card fields.
 * - No published month: an empty list. Never filler and never last month's picks.
 */

interface PickRow {
  position: number;
  reason: string;
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  lat: number;
  lng: number;
  areaId: string | null;
  priceBand: number | null;
  pricePerHeadMinor: number | null;
  currency: string | null;
  status: string;
  isClaimed: boolean;
  lastVerified: Date | null;
}

export async function readEditorial(tx: Tx, areaId: string, now: Date = new Date(), young = false) {
  const [area] = await tx<{ id: string; timeZone: string | null }[]>`
    select a.id, c.time_zone from public.areas a join public.cities c on c.id = a.city_id where a.id = ${areaId}`;
  if (!area) throw notFound("We don't know that area.");
  const month = editorialMonth(now, area.timeZone ?? EDITORIAL_TIME_ZONE);
  const rows = await tx<PickRow[]>`
    select e.position, e.reason, p.id, p.name, p.category, p.subcategory,
           extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng,
           p.area_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.is_claimed, p.last_verified
      from public.editorial_picks e join public.places p on p.id = e.place_id
     where e.area_id = ${areaId} and e.month = ${month}::date and e.published
       and private.editorial_showable(e.place_id, e.area_id)
       and (not ${young}::boolean or coalesce(p.age_limit, 0) < 18)
     order by e.position`;
  return {
    areaId,
    month,
    // Left-out picks leave no gaps: the app sees 1, 2, 3… in the curator's order.
    items: rows.map((r, i) => ({
      position: i + 1,
      reason: r.reason,
      place: {
        id: r.id, name: r.name, category: r.category, subcategory: r.subcategory, location: { lat: r.lat, lng: r.lng },
        areaId: r.areaId, priceBand: r.priceBand, pricePerHeadMinor: r.pricePerHeadMinor, currency: r.currency,
        status: r.status, isClaimed: r.isClaimed, distanceM: null, lastVerified: iso(r.lastVerified),
      },
    })),
  };
}

export function editorialFor(deps: Pick<Deps, "db">, areaId: string, now: Date = new Date(), young = false) {
  return deps.db.service(null, (tx) => readEditorial(tx, areaId, now, young));
}

export const editorialHandlers: Handlers = {
  getEditorial: handler("getEditorial", async ({ deps, auth, query, c }) => editorialFor(deps, query.areaId, new Date(), await leaveOut18(deps, auth?.userId, c))),
};
