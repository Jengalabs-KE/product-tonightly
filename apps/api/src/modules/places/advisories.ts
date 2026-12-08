import type { Deps } from "../../deps";
import type { Advisory } from "../../../../../packages/ranking/src/engine/index";

/**
 * Area and date advisories (T30) for a city and the city dates a window touches, for the engine.
 * Dates are Nairobi dates (the launch city). A database without the table yet gives none.
 */
export async function loadAdvisories(deps: Deps, citySlug: string | undefined, from: Date, to: Date): Promise<Advisory[]> {
  try {
    const rows = await deps.db.service(null, (tx) => tx<{ areas: string[]; date: string; action: "warn" | "hide"; note: string }[]>`
      select a.areas, to_char(a.on_date, 'YYYY-MM-DD') as date, a.action, a.note
        from private.area_advisories a
        left join public.cities c on c.id = a.city_id
       where (a.city_id is null or c.slug = ${citySlug ?? "nairobi"})
         and a.on_date between (${from}::timestamptz at time zone 'Africa/Nairobi')::date
                           and (${to}::timestamptz at time zone 'Africa/Nairobi')::date
       order by a.on_date, a.id`);
    return rows.map((r) => ({ areas: r.areas, date: r.date, action: r.action, note: r.note }));
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "42P01") return [];
    throw e;
  }
}
