-- B38: candidate list for the top-500 venue checklist.
-- Reads only our own places table, which holds open data (Overture Maps, OpenStreetMap) plus
-- venue claims and our own checks. No vendor data, no Google data, no personal data.
-- Run read-only, as a staff role or on a read replica, and save as CSV:
--
--   psql "$DB_URL" -X -A -F, --csv -f ops/venues/select-candidates.sql > /tmp/candidates.csv
--   python3 ops/tools/opscheck.py checklist ops/venues/top500-checklist.csv --from /tmp/candidates.csv
--
-- The tool picks the 500 by area and category quotas (ops/venues/quotas.toml) and keeps any
-- progress already in the checklist. Keep the CSV export out of git (it is a working file).

with base as (
  select p.id                                   as place_id,
         p.name,
         split_part(p.category, '-', 1)        as category,
         coalesce(p.subcategory, '')            as subcategory,
         coalesce(a.slug, 'unknown')            as area,
         (p.website is not null and btrim(p.website) <> '')::int            as has_website,
         (p.phone is not null and btrim(p.phone) <> '')::int                as has_phone,
         (p.hours is not null and p.hours <> '{}'::jsonb)::int              as has_hours,
         (p.source_ids ? 'overture')::int + (p.source_ids ? 'osm')::int     as open_sources,
         (p.claimed_by is not null)::int                                    as claimed,
         coalesce(p.confidence, 0.5)                                        as confidence
    from public.places p
    left join public.areas a on a.id = p.area_id
    join public.cities c on c.id = p.city_id and c.slug = 'nairobi'
   where p.listing_status = 'live'
     and p.status <> 'closed_permanently'
     and split_part(p.category, '-', 1) in ('food', 'drinks', 'nightlife', 'hospitality', 'culture', 'family', 'wellness')
)
select place_id, name, category, subcategory, area,
       -- Open-data completeness score, 0 to 1. The curator can reorder by hand afterwards.
       round((0.30 * has_website + 0.20 * has_phone + 0.15 * has_hours
              + 0.15 * least(open_sources, 2) / 2.0 + 0.20 * confidence
              + 0.10 * claimed)::numeric, 3) as score
  from base
 order by score desc, name
 limit 5000;
