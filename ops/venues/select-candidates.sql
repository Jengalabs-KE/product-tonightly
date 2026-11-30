-- B38: candidate list for the top-500 venue checklist.
-- Reads only open data (Overture Maps, OpenStreetMap), venue claims and our own checks.
-- No vendor data, no Google data, no public-page or partner data, no personal data:
--   * website, phone and hours count only when place_field_values holds a value for that field from a
--     source of licence class open, venue or ours. The places row itself is not read for these fields,
--     because its winning value can come from any source (a vendor too, if B27 is ever switched on).
--   * confidence counts only for places with an Overture ID (the Overture loader writes it).
--   * a place with none of Overture, OSM, a claim or one of our checks is left out.
-- The whole run is a read-only transaction, so it cannot change anything even by mistake.
-- Run it as a staff role or on a read replica and save as CSV:
--
--   psql "$DB_URL" -X -q --csv -f ops/venues/select-candidates.sql > /tmp/candidates.csv
--   python3 ops/tools/opscheck.py checklist ops/venues/top500-checklist.csv --from /tmp/candidates.csv
--
-- The tool picks the 500 by area and category quotas (ops/venues/quotas.toml) and keeps any
-- progress already in the checklist. Keep the CSV export out of git (it is a working file).

\set QUIET on
begin transaction read only;

with lawful as (
  -- Fields we may use for ranking: values from open data, the venue itself or our own checks.
  select v.place_id,
         bool_or(v.field = 'website') as has_website,
         bool_or(v.field = 'phone')   as has_phone,
         bool_or(v.field = 'hours')   as has_hours,
         bool_or(v.licence_class in ('venue', 'ours')) as venue_or_ours
    from public.place_field_values v
   where v.licence_class in ('open', 'venue', 'ours')
     and v.field in ('website', 'phone', 'hours')
     and v.value is not null and v.value <> 'null'::jsonb
     and v.value <> '""'::jsonb and v.value <> '{}'::jsonb
   group by v.place_id
),
base as (
  select p.id                                   as place_id,
         p.name,
         split_part(p.category, '-', 1)        as category,
         coalesce(p.subcategory, '')            as subcategory,
         coalesce(a.slug, 'unknown')            as area,
         coalesce(l.has_website, false)::int    as has_website,
         coalesce(l.has_phone, false)::int      as has_phone,
         coalesce(l.has_hours, false)::int      as has_hours,
         (p.source_ids ? 'overture')::int + (p.source_ids ? 'osm')::int     as open_sources,
         (p.claimed_by is not null)::int                                    as claimed,
         case when p.source_ids ? 'overture' then coalesce(p.confidence, 0.5) else 0.5 end as confidence,
         coalesce(l.venue_or_ours, false)                                   as venue_or_ours
    from public.places p
    left join lawful l on l.place_id = p.id
    left join public.areas a on a.id = p.area_id
    join public.cities c on c.id = p.city_id and c.slug = 'nairobi'
   where p.listing_status = 'live'
     and p.status <> 'closed_permanently'
     and split_part(p.category, '-', 1) in ('food', 'drinks', 'nightlife', 'hospitality', 'culture', 'family', 'wellness')
)
select place_id, name, category, subcategory, area,
       -- Open-data completeness score, 0 to 1.1 (a claim adds 0.1). The curator can reorder by hand afterwards.
       round((0.30 * has_website + 0.20 * has_phone + 0.15 * has_hours
              + 0.15 * least(open_sources, 2) / 2.0 + 0.20 * confidence
              + 0.10 * claimed)::numeric, 3) as score
  from base
 where open_sources > 0 or claimed = 1 or venue_or_ours
 order by score desc, name
 limit 5000;

commit;
