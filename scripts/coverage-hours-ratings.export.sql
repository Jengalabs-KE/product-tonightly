-- PF44: the places of one city, for the OpenStreetMap what-if (scripts/coverage-hours-ratings.osm.py). Read only.
-- Run by scripts/coverage-hours-ratings.mjs --export-places, inside `begin transaction read only`, psql -v city=<slug>.
-- Returns one JSON object. `target`, `blocked` and the merge rule are PLACES_SQL of
-- services/ingest/tonightly_ingest/osm.py, so the what-if matches as the OSM loader would.
-- Venue facts only: no people. The output is a working file and is never committed.
with city as (
  select id from public.cities where slug = :'city'
)
select jsonb_build_object(
  'areas', (select jsonb_agg(jsonb_build_object('key', r.area_key, 'name', r.area_name,
                     'polygon', extensions.st_asgeojson(a.polygon)::jsonb) order by r.area_order, r.area_key)
              from private.quality_area_rows r
              left join public.areas a on a.id = r.area_id
             where r.city_id = (select id from city)),
  'places', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'name', p.name,
                'lng', extensions.st_x(p.location::extensions.geometry), 'lat', extensions.st_y(p.location::extensions.geometry),
                'category', p.category, 'status', p.status, 'phone', p.phone, 'website', p.website,
                'area', q.area_key, 'blocked', b.blocked,
                'target', (b.blocked or (p.source_ids ?| array['overture', 'fsq'] and not exists (
                             select 1 from public.place_sources s where s.place_id = p.id and s.source = 'osm'))),
                'shown', (p.listing_status = 'live' and p.status <> 'closed_permanently'
                          and private.is_going_out(p.category, p.subcategory)
                          and p.name !~ '\(demo\)$'
                          and not exists (select 1 from public.demo_venues d where d.place_id = p.id)),
                'has_hours', exists (select 1
                   from jsonb_each(case when jsonb_typeof(p.hours) = 'object' then p.hours else '{}'::jsonb end) e
                  where e.key in ('0', '1', '2', '3', '4', '5', '6')
                    and case when jsonb_typeof(e.value) = 'array' then jsonb_array_length(e.value) else 0 end > 0),
                'osm_ids', (select coalesce(jsonb_agg(x.external_id), '[]'::jsonb)
                              from public.place_external_ids x where x.place_id = p.id and x.system = 'osm')
              )), '[]'::jsonb)
               from private.quality_place_area q
               join public.places p on p.id = q.place_id
               cross join lateral (select (p.listing_status = 'removed'
                                           or private.admin_takedown_hold('places', p.id) is not null) as blocked) b
              where q.city_id = (select id from city)
                and not exists (select 1 from public.merges m
                                 where m.kind = 'place' and m.merged_id = p.id and m.undone_at is null))
);
