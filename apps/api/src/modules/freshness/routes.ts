import { handler, type Handlers } from "../../lib/http";

/**
 * `GET /areas` (ps25): the areas of one city, for narrowing places, events and feeds, by `priority`
 * (launch areas first; Today shows only the first 12), then by name. Areas are
 * public reference data (B08: anon may read them). An unknown city gives an empty list.
 */
export const areaHandlers: Handlers = {
  listAreas: handler("listAreas", async ({ deps, auth, query }) => {
    const areas = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ id: string; name: string; slug: string }[]>`
      select a.id, a.name, a.slug
        from public.areas a join public.cities c on c.id = a.city_id
       where ${query.cityId ? tx`c.id = ${query.cityId}` : tx`c.slug = ${query.city}`}
       order by a.priority, a.name, a.id`);
    return { areas };
  }),
};
