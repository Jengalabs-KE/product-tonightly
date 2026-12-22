-- PF44: opening hours and ratings, by area and kind of place, for one city. Read only.
-- Run by scripts/coverage-hours-ratings.mjs, inside `begin transaction read only`, with psql -v city=<slug>.
-- Returns one JSON object.
--
-- A place the app shows: listing live, going out (private.is_going_out), not closed for good. Demo venues
-- (public.demo_venues, or a name ending "(demo)") are counted apart and left out.
-- Areas: the same rows as the admin Data quality page (private.quality_area_rows, plan/19 row 2.11).
-- Hours: a place has them when places.hours holds at least one time range under a weekday key "0".."6",
-- which is what the web and phone screens read. The source is the value private.recompute_place_fields
-- would pick for the week. The age counts from when that value was read.
-- A rating the app shows: the Plansy number (enough Takes), or the outside tile
-- (private.place_vendor_ratings, which applies every switch itself).
with city as (
  select id, slug, name, time_zone from public.cities where slug = :'city'
), base as (
  select q.place_id, q.city_id, q.area_key, q.category, q.hours,
         (p.status = 'closed_permanently') as closed,
         private.is_going_out(p.category, p.subcategory) as going_out,
         (p.name ~ '\(demo\)$' or exists (select 1 from public.demo_venues d where d.place_id = p.id)) as demo
    from private.quality_place_area q
    join public.places p on p.id = q.place_id
   where q.city_id = (select id from city) and q.listing_status = 'live'
), shown as (
  select * from base where not demo and going_out and not closed
), hours as (
  select s.place_id, s.area_key, s.category,
         coalesce(w.source, 'source not recorded') as source,
         greatest(0, extract(day from now() - w.fetched_at))::int as age_days
    from shown s
    left join lateral (
      select x.source, x.fetched_at
        from (select distinct on (pv.source_id) so.name as source, so.fills_gaps_only, pv.value, pv.licence_class,
                     pv.confidence, pv.fetched_at
                from public.place_field_values pv join public.sources so on so.id = pv.source_id
               where pv.place_id = s.place_id and pv.field = 'hours' and not so.paused and not so.opted_out
               order by pv.source_id, pv.fetched_at desc, pv.created_at desc) x
       where jsonb_typeof(x.value) = 'object'
         and exists (select 1 from jsonb_object_keys(x.value) k
                      where k in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', '0', '1', '2', '3', '4', '5', '6'))
       order by private.licence_rank(x.licence_class), x.fills_gaps_only, x.confidence desc nulls last, x.fetched_at desc
       limit 1
    ) w on true
   where exists (select 1
                   from jsonb_each(case when jsonb_typeof(s.hours) = 'object' then s.hours else '{}'::jsonb end) e
                  where e.key in ('0', '1', '2', '3', '4', '5', '6')
                    and case when jsonb_typeof(e.value) = 'array' then jsonb_array_length(e.value) else 0 end > 0)
), ours as (
  -- The Plansy rating, once a place has enough live Takes. Age: the newest Take.
  select s.place_id, 'Plansy Takes'::text as source,
         (select greatest(0, extract(day from now() - max(t.created_at)))::int
            from public.takes t where t.place_id = s.place_id and t.status = 'live' and t.deleted_at is null) as age_days
    from shown s
    join public.place_stats st on st.place_id = s.place_id
   where st.tonightly_rating is not null
     and st.take_count >= coalesce((private.config_value('ratings.min_takes_for_number', s.city_id) #>> '{}')::int, 5)
), outside as (
  select s.place_id, (v.item ->> 'label') || ' (' || so.name || ')' as source,
         greatest(0, current_date - (v.item ->> 'checkedOn')::date) as age_days
    from shown s
    cross join lateral (select private.place_vendor_ratings(s.place_id, null) -> 0 as item) v
    join public.sources so on so.key = v.item ->> 'source'
   where exists (select 1 from public.place_ratings_external r where r.place_id = s.place_id)
), rating as (
  -- One row per place and source; a place with both counts once as "has a rating".
  select s.place_id, s.area_key, s.category, r.source, r.age_days
    from shown s
    join (select * from ours union all select * from outside) r on r.place_id = s.place_id
), cell as (
  select area_key, category, count(*) as places from shown group by 1, 2
), hours_cell as (
  select area_key, category, sum(n)::int as n, jsonb_object_agg(source, n) as sources,
         min(newest) as newest, max(oldest) as oldest
    from (select area_key, category, source, count(*)::int as n, min(age_days) as newest, max(age_days) as oldest
            from hours group by 1, 2, 3) x
   group by 1, 2
), rating_cell as (
  select area_key, category, count(distinct place_id)::int as n,
         min(age_days) as newest, max(age_days) as oldest
    from rating group by 1, 2
), rating_sources as (
  select area_key, category, jsonb_object_agg(source, n) as sources
    from (select area_key, category, source, count(*)::int as n from rating group by 1, 2, 3) x
   group by 1, 2
)
select jsonb_build_object(
  'city', (select name from city),
  'counted_at', (select to_char(now() at time zone time_zone, 'YYYY-MM-DD HH24:MI') || ' ' || time_zone from city),
  'events_listed', (select count(*) from public.events e where e.listing_status = 'live'),
  'shown', (select count(*) from shown),
  'demo_left_out', (select count(*) from base where demo),
  'closed_left_out', (select count(*) from base where not demo and going_out and closed),
  'everyday_left_out', (select count(*) from base where not demo and not going_out),
  'takes', (select count(*) from public.takes t join shown s on s.place_id = t.place_id
             where t.status = 'live' and t.deleted_at is null),
  -- Ratings in the database that no screen shows (source off, or not one the place page reads).
  'ratings_held_not_shown', (
    select coalesce(jsonb_object_agg(x.name, x.n), '{}'::jsonb)
      from (select so.name, count(distinct r.place_id)::int as n
              from public.place_ratings_external r
              join public.sources so on so.id = r.source_id
              join shown s on s.place_id = r.place_id
             where not exists (select 1 from outside o where o.place_id = r.place_id)
             group by so.name) x),
  'areas', (select jsonb_agg(jsonb_build_object('key', r.area_key, 'name', r.area_name) order by r.area_order, r.area_key)
              from private.quality_area_rows r where r.city_id = (select id from city)),
  'kinds', (select jsonb_agg(jsonb_build_object('key', k.category, 'name', coalesce(c.name, initcap(k.category))) order by k.n desc, k.category)
              from (select category, count(*) as n from shown group by 1) k
              left join public.categories c on c.slug = k.category and c.is_top_level),
  'cells', (select coalesce(jsonb_agg(jsonb_build_object(
              'area', c.area_key, 'kind', c.category, 'places', c.places,
              'hours', coalesce(h.n, 0), 'hours_sources', coalesce(h.sources, '{}'::jsonb),
              'hours_newest_days', h.newest, 'hours_oldest_days', h.oldest,
              'rating', coalesce(r.n, 0), 'rating_sources', coalesce(rs.sources, '{}'::jsonb),
              'rating_newest_days', r.newest, 'rating_oldest_days', r.oldest)
              order by c.area_key, c.category), '[]'::jsonb)
              from cell c
              left join hours_cell h using (area_key, category)
              left join rating_cell r using (area_key, category)
              left join rating_sources rs using (area_key, category))
);
