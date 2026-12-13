/**
 * Area advisories: the database reads. Every read is fresh (no cache in the API), so an advisory
 * staff raise or lift counts from the next request. The table is small: rows that are not lifted
 * and not over yet.
 */
import type { Deps } from "../../deps";
import type { Advisory } from "./rules";

interface Row {
  id: string;
  areaId: string;
  areaName: string;
  cityId: string;
  citySlug: string;
  level: "warn" | "hide";
  message: string;
  firstDay: string;
  lastDay: string;
  liftedAt: Date | null;
}

/** Advisories not lifted whose last day is on or after `fromDay` (and, if given, first day on or before `toDay`). */
export async function readAdvisories(deps: Deps, opts: { fromDay: string; toDay?: string; cityId?: string }): Promise<Advisory[]> {
  const rows = await deps.db.service(null, (tx) => tx<Row[]>`
    select v.id, v.area_id, a.name as area_name, a.city_id, c.slug as city_slug, v.level, v.message,
           to_char(v.first_day, 'YYYY-MM-DD') as first_day, to_char(v.last_day, 'YYYY-MM-DD') as last_day, v.lifted_at
      from public.area_advisories v
      join public.areas a on a.id = v.area_id
      join public.cities c on c.id = a.city_id
     where v.lifted_at is null and v.last_day >= ${opts.fromDay}::date
       ${opts.toDay ? tx`and v.first_day <= ${opts.toDay}::date` : tx``}
       ${opts.cityId ? tx`and a.city_id = ${opts.cityId}::uuid` : tx``}
     order by v.first_day, v.created_at, v.id`);
  return rows.map((r) => ({ ...r, liftedAt: r.liftedAt ? new Date(r.liftedAt).toISOString() : null }));
}

/** The area of each place, and of each event through its place. Keys are `place:<id>` and `event:<id>`. */
export async function areasFor(deps: Deps, placeIds: string[], eventIds: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!placeIds.length && !eventIds.length) return out;
  const rows = await deps.db.service(null, (tx) => tx<{ key: string; areaId: string | null }[]>`
    select 'place:' || p.id as key, private.place_area(p.id) as area_id from public.places p where p.id = any(${placeIds}::uuid[])
    union all
    select 'event:' || e.id as key, private.event_area(e.id) as area_id from public.events e
     where e.id = any(${eventIds}::uuid[])`);
  for (const r of rows) out.set(r.key, r.areaId);
  return out;
}

/** The city's areas (for "try another area"). */
export async function cityAreas(deps: Deps, areaId: string): Promise<{ id: string; name: string; cityId: string }[]> {
  return deps.db.service(null, (tx) => tx<{ id: string; name: string; cityId: string }[]>`
    select a.id, a.name, a.city_id from public.areas a
     where a.city_id = (select city_id from public.areas where id = ${areaId}::uuid)
     order by a.priority, a.name`);
}
