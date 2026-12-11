-- ps209 part 4: the market switch, ratings read, review text and hiding rule for own sources
-- (plan/20 S5, S6, S7, S8). Functions are replaced whole from their latest definitions; only the
-- lines marked "ps209" change.

-- S5. Market switch ----------------------------------------------------------------------------------
-- True for any source not of type `own`. For an own source: the city key `city:<slug>` if present,
-- else the country key, else false (a missing key means off). Read at query time, so a switch hides
-- at once.
create or replace function private.own_market_on(p_source uuid, p_city uuid, p_country text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when s.type <> 'own' then true
                else coalesce(
                  (select case when jsonb_typeof(s.market_switches -> ('city:' || c.slug)) = 'boolean'
                               then (s.market_switches ->> ('city:' || c.slug))::boolean end
                     from public.cities c where c.id = p_city and s.market_switches ? ('city:' || c.slug)),
                  case when jsonb_typeof(s.market_switches -> coalesce(nullif(btrim(p_country), ''),
                         (select c.country::text from public.cities c where c.id = p_city))) = 'boolean'
                       then (s.market_switches ->> coalesce(nullif(btrim(p_country), ''),
                         (select c.country::text from public.cities c where c.id = p_city)))::boolean end,
                  false) end
      from public.sources s where s.id = p_source), true)
$$;

-- The same for an item a trend row or a listing names (a place or an event).
create or replace function private.own_item_market_on(p_source uuid, p_kind text, p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from public.sources s where s.id = p_source and s.type = 'own') then true
    when p_kind = 'place' then coalesce((select private.own_market_on(p_source, p.city_id, p.country)
                                           from public.places p where p.id = p_item), false)
    else coalesce((select private.own_market_on(p_source, e.city_id, null) from public.events e where e.id = p_item), false)
  end
$$;

-- The winner recompute (latest: ps2010_02_venue_hours.sql), with the market switch in the winner and
-- hours filters.
create or replace function private.recompute_place_fields(p uuid, lost_fields text[] default '{}',
                                                          hide_on_required boolean default true)
returns boolean language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  f text;
  v jsonb;
  hide boolean := false;
  was text := current_setting('tonightly.recompute', true);
  wk jsonb;
  hrows jsonb;
  others_sp jsonb;
  venue_sp jsonb;
  all_sp jsonb;
  merged jsonb;
begin
  perform set_config('tonightly.recompute', 'on', true);
  update public.place_field_values set is_current = false where place_id = p and is_current;
  update public.place_field_values v set is_current = true
    from (select pv.id, row_number() over (partition by pv.field
                   order by private.licence_rank(pv.licence_class), s.fills_gaps_only,
                            pv.confidence desc nulls last, pv.fetched_at desc) as rn
          from public.place_field_values pv join public.sources s on s.id = pv.source_id
          join public.places pl on pl.id = pv.place_id                                  -- ps209
          where pv.place_id = p and not s.paused and not s.opted_out
            and private.own_market_on(s.id, pl.city_id, pl.country)) r                  -- ps209
   where r.id = v.id and r.rn = 1;

  foreach f in array private.place_field_columns() loop
    continue when f = 'hours'; -- built below from the week and the special days
    select value into v from public.place_field_values where place_id = p and field = f and is_current;
    if found then
      execute format('update public.places set %1$I = (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I
                      where id = $2 and %1$I is distinct from (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I',
                     f, f) using v, p;
    elsif f = any (lost_fields) then
      if f in ('name', 'category', 'location') then
        hide := hide_on_required;
      elsif f = 'status' then
        update public.places set status = 'unverified' where id = p and status <> 'unverified';
      else
        execute format('update public.places set %1$I = null where id = $1 and %1$I is not null', f) using p;
      end if;
    end if;
  end loop;

  -- Hours: the week and the special days. One latest value per source that may be served.
  select coalesce(jsonb_agg(jsonb_build_object('value', x.value, 'rk', private.licence_rank(x.licence_class),
                                               'gap', x.fills_gaps_only, 'conf', x.confidence, 'at', x.fetched_at,
                                               'week', case when jsonb_typeof(x.value) = 'object'
                                                            then exists (select 1 from jsonb_object_keys(x.value) k
                                                                          where k in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', '0', '1', '2', '3', '4', '5', '6'))
                                                            else false end)), '[]'::jsonb) into hrows
    from (select distinct on (pv.source_id) pv.value, pv.licence_class, s.fills_gaps_only, pv.confidence, pv.fetched_at
            from public.place_field_values pv join public.sources s on s.id = pv.source_id
            join public.places pl on pl.id = pv.place_id                                -- ps209
           where pv.place_id = p and pv.field = 'hours' and not s.paused and not s.opted_out
             and private.own_market_on(s.id, pl.city_id, pl.country)                    -- ps209
           order by pv.source_id, pv.fetched_at desc, pv.created_at desc) x;

  select h -> 'value' into wk from jsonb_array_elements(hrows) h where (h ->> 'week')::boolean
   order by (h ->> 'rk')::int, (h ->> 'gap')::boolean, (h ->> 'conf')::numeric desc nulls last, (h ->> 'at')::timestamptz desc limit 1;
  if wk is null and jsonb_array_length(hrows) = 0 and not ('hours' = any (lost_fields)) then
    -- A week in the column from before provenance (no value row at all): keep it.
    select c.hours into wk from public.places c
     where c.id = p and jsonb_typeof(c.hours) = 'object'
       and exists (select 1 from jsonb_object_keys(c.hours) k
                    where k in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', '0', '1', '2', '3', '4', '5', '6'));
  end if;
  if wk is not null then
    wk := wk - 'special';
  end if;

  -- Other sources' special days: the best-ranked source gives each date.
  select coalesce(jsonb_agg(e.entry order by e.entry ->> 'date'), '[]'::jsonb) into others_sp
    from (select distinct on (s.entry ->> 'date') s.entry
            from (select el as entry, (h ->> 'rk')::int as rk, (h ->> 'gap')::boolean as gap, (h ->> 'conf')::numeric as conf, (h ->> 'at')::timestamptz as fa
                    from jsonb_array_elements(hrows) h,
                         jsonb_array_elements(case when jsonb_typeof(h -> 'value') = 'object' and jsonb_typeof(h -> 'value' -> 'special') = 'array'
                                                   then h -> 'value' -> 'special' else '[]'::jsonb end) el
                   where jsonb_typeof(el) = 'object' and jsonb_typeof(el -> 'date') = 'string') s
           order by s.entry ->> 'date', s.rk, s.gap, s.conf desc nulls last, s.fa desc) e;

  -- The venue's own special days (page shape: ranges as "HH:MM-HH:MM") in the shape ranking reads.
  select value into v from public.place_field_values where place_id = p and field = 'special_days' and is_current;
  select coalesce(jsonb_agg(
           jsonb_strip_nulls(jsonb_build_object(
             'date', d ->> 'date',
             'ranges', (select coalesce(jsonb_agg(case when jsonb_typeof(r) = 'string'
                                                       then jsonb_build_array(left(r #>> '{}', 5), right(r #>> '{}', 5)) else r end), '[]'::jsonb)
                          from jsonb_array_elements(case when jsonb_typeof(d -> 'ranges') = 'array' then d -> 'ranges' else '[]'::jsonb end) r),
             'note', case when jsonb_typeof(d -> 'note') = 'string' then d -> 'note' end))
           order by d ->> 'date'), '[]'::jsonb) into venue_sp
    from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) d
   where jsonb_typeof(d) = 'object' and jsonb_typeof(d -> 'date') = 'string';

  select coalesce(jsonb_agg(e.entry order by e.entry ->> 'date'), '[]'::jsonb) into all_sp
    from (select entry from jsonb_array_elements(others_sp) entry
           where not exists (select 1 from jsonb_array_elements(venue_sp) vd where vd ->> 'date' = entry ->> 'date')
          union all
          select entry from jsonb_array_elements(venue_sp) entry) e;

  if wk is not null then
    merged := case when jsonb_array_length(all_sp) > 0 then wk || jsonb_build_object('special', all_sp) else wk end;
  elsif jsonb_array_length(all_sp) > 0 then
    merged := jsonb_build_object('special', all_sp); -- no week anywhere: other days stay unknown
  end if;
  if merged is not null then
    update public.places set hours = merged where id = p and hours is distinct from merged;
  elsif 'hours' = any (lost_fields) or 'special_days' = any (lost_fields) then
    update public.places set hours = null where id = p and hours is not null;
  end if;

  if hide then
    update public.places set listing_status = 'hidden' where id = p and listing_status = 'live';
  end if;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  return hide;
end $$;

-- Things to do (pex_01_activities.sql), the same filter.
create or replace function private.activity_recompute_fields(p uuid, lost_fields text[] default '{}',
                                                             hide_on_required boolean default true)
returns boolean language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  cur public.activities;
  winners jsonb;
  doc jsonb;
  f text;
  hide boolean := false;
  centre extensions.geography;
  was text := current_setting('tonightly.recompute', true);
begin
  select * into cur from public.activities where id = p;
  if not found then
    return false;
  end if;
  perform set_config('tonightly.recompute', 'on', true);
  update public.activity_field_values set is_current = false where activity_id = p and is_current;
  update public.activity_field_values v set is_current = true
    from (select fv.id, row_number() over (partition by fv.field
                   order by private.licence_rank(fv.licence_class), fv.confidence desc nulls last, fv.fetched_at desc) as rn
          from public.activity_field_values fv join public.sources s on s.id = fv.source_id
          where fv.activity_id = p and not s.paused and not s.opted_out
            and private.own_market_on(s.id, cur.city_id, null)) r                       -- ps209
   where r.id = v.id and r.rn = 1;
  select coalesce(jsonb_object_agg(field, value), '{}'::jsonb) into winners
    from public.activity_field_values where activity_id = p and is_current;

  doc := to_jsonb(cur);
  foreach f in array private.activity_field_columns() loop
    if winners ? f then
      if f = 'point' and jsonb_typeof(winners -> f) = 'object' then
        doc := doc || jsonb_build_object(f, to_jsonb(extensions.st_geomfromgeojson((winners -> f)::text)::extensions.geography));
      else
        doc := doc || jsonb_build_object(f, winners -> f);
      end if;
    elsif f = any (lost_fields) then
      if f in ('title', 'kind', 'area_id') then
        hide := hide or hide_on_required;
      elsif f = 'point' then
        select coalesce(c.centre, extensions.st_centroid(c.bbox::extensions.geometry)::extensions.geography,
                        extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326)::extensions.geography)
          into centre from public.cities c where c.id = cur.city_id;
        doc := doc || jsonb_build_object(f, to_jsonb(centre));
        hide := hide or hide_on_required;
      elsif f = 'day_parts' then
        doc := doc || jsonb_build_object(f, '[]'::jsonb);
      else
        doc := doc || jsonb_build_object(f, null::jsonb);
      end if;
    end if;
  end loop;

  update public.activities a
     set title = n.title, kind = n.kind, area_id = n.area_id, point = n.point, place_id = n.place_id,
         day_parts = n.day_parts, duration_min_minutes = n.duration_min_minutes, duration_max_minutes = n.duration_max_minutes,
         best_at = n.best_at, price_min_minor = n.price_min_minor, price_max_minor = n.price_max_minor,
         currency = n.currency, booking_method = n.booking_method, booking_url = n.booking_url, setting = n.setting,
         weather_matters = n.weather_matters, group_min = n.group_min, group_max = n.group_max, age_limit = n.age_limit,
         good_with_kids = n.good_with_kids, open_rule = n.open_rule
    from jsonb_populate_record(null::public.activities, doc) n
   where a.id = p;
  if hide then
    update public.activities
       set listing_status = 'hidden',
           review_reason = coalesce(nullif(current_setting('tonightly.activity_hide_reason', true), ''), 'source_purged')
     where id = p and listing_status = 'live';
  end if;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  perform ranking.refresh_activities(array[p]);
  return hide;
end $$;

-- S8. Hiding rule ------------------------------------------------------------------------------------
-- B27's rule (b27_01_vendor_import.sql), widened: a place that has vendor or own-collected values stays
-- live only if a running source, allowed in its market, gives it a name. Same name, so every caller
-- (the guard on places, the switches, show-again) follows.
create or replace function private.b27_needs_hiding(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p and s.licence_class in ('vendor', 'own_collected'))     -- ps209
          or exists (select 1 from public.vendor_scrubbed_places x where x.place_id = p))
     and not exists (
       select 1 from public.place_field_values v
       join public.sources s on s.id = v.source_id
       join public.places pl on pl.id = v.place_id
       where v.place_id = p and v.field = 'name' and not s.paused and not s.opted_out
         and (s.licence_class <> 'vendor' or not private.b27_market_vendor_off(pl.city_id, pl.country))
         and private.own_market_on(s.id, pl.city_id, pl.country))                              -- ps209
$$;

create or replace function private.b27_source_switched() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.licence_class not in ('vendor', 'own_collected') then                                 -- ps209
    return null;
  end if;
  if (new.paused or new.opted_out) and not (old.paused or old.opted_out) then
    with hid as (
      update public.places p set listing_status = 'hidden'
       where p.id in (select v.place_id from public.place_field_values v where v.source_id = new.id)
         and p.listing_status = 'live' and private.b27_needs_hiding(p.id)
      returning p.id)
    insert into public.vendor_switched_off_places (place_id, source_id) select id, new.id from hid
    on conflict (place_id) do nothing;
  elsif not (new.paused or new.opted_out) and (old.paused or old.opted_out) then
    perform private.b27_show_again();
  end if;
  return null;
end $$;

create or replace function private.b27_on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
begin
  delete from public.vendor_rating_holds where source_id = new.source_id;
  update public.verification_queue q
     set state = 'decided', decision = 'reject', decided_at = now(),
         edit_diff = coalesce(q.edit_diff, '{}'::jsonb) || jsonb_build_object('closed_by', 'source purge')
   where q.state <> 'decided'
     and q.candidate_id in (select c.id from public.candidates c where c.source_id = new.source_id);
  select * into src from public.sources where id = new.source_id;
  if src.licence_class in ('vendor', 'own_collected') then                                     -- ps209
    delete from public.vendor_flag_paused where source_id = src.id;
    delete from public.vendor_switched_off_places where source_id = src.id;
    create temp table if not exists b27_purge_touched (
      place_id uuid primary key, source_id uuid not null, had_name boolean not null, had_location boolean not null
    ) on commit drop;
    insert into pg_temp.b27_purge_touched (place_id, source_id, had_name, had_location)
    select x.place_id, src.id, bool_or(x.had_name), bool_or(x.had_location) from (
      select v.place_id, v.field = 'name' as had_name, v.field = 'location' as had_location
        from public.place_field_values v where v.source_id = src.id and v.field in ('name', 'location')
      union all
      select p.id, true, true from public.places p
       where p.listing_status = 'removed'
         and (p.source_ids ? src.key or exists (select 1 from public.place_external_ids e
                                                where e.place_id = p.id and e.system = src.key))) x
    group by x.place_id
    on conflict (place_id) do nothing;
  end if;
  return null;
end $$;

-- A market switch changed on an own source: recompute every place the source touched, then hide or
-- show by the rule above. Buzz labels and trending rows follow at once (part 5, S11).
create or replace function private.sources_own_market_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select place_id, array_agg(distinct field) as fields
             from public.place_field_values where source_id = new.id group by place_id loop
    perform private.recompute_place_fields(r.place_id, r.fields, false);
  end loop;
  with hid as (
    update public.places p set listing_status = 'hidden'
     where p.id in (select v.place_id from public.place_field_values v where v.source_id = new.id)
       and p.listing_status = 'live' and private.b27_needs_hiding(p.id)
    returning p.id)
  insert into public.vendor_switched_off_places (place_id, source_id, scope)
  select id, new.id, 'own market' from hid on conflict (place_id) do nothing;
  perform private.b27_show_again();
  if to_regprocedure('ranking.clear_source_caches(uuid)') is not null then
    execute 'select ranking.clear_source_caches($1)' using new.id;
  end if;
  return null;
end $$;
create trigger sources_own_market_changed after update of market_switches on public.sources
  for each row when (new.type = 'own' and old.market_switches is distinct from new.market_switches)
  execute function private.sources_own_market_changed();

-- S6. Ratings read -----------------------------------------------------------------------------------
-- Signed-out and signed-in readers: no own-source rating where its market switch is off. Restrictive,
-- so it narrows B08's policy without replacing it.
create or replace function private.own_row_market_on(p_source uuid, p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from public.sources s where s.id = p_source and s.type = 'own') then true
              else coalesce((select private.own_market_on(p_source, pl.city_id, pl.country)
                               from public.places pl where pl.id = p_place), false) end
$$;
create policy place_ratings_external_own_market on public.place_ratings_external as restrictive
  for select to anon, authenticated
  using (private.own_row_market_on(source_id, place_id));

-- S7. Review text ------------------------------------------------------------------------------------
-- True only when B08/B27's review-text switch is on (with DECISIONS 25's dated plan) and, for an own
-- source, the `own_review_text` flag is on for the place's city and the market, and the source's
-- market switch is on. So own review text is off by default and never on where vendor text is off.
create or replace function private.source_review_text_on(p_source uuid, p uuid, market char(2)) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.review_text_on(p, market)
     and coalesce((
       select case when s.licence_class <> 'own_collected' then true
                   else coalesce((select private.flag_on('own_review_text', pl.city_id)
                                         and private.own_market_on(s.id, pl.city_id, pl.country)
                                    from public.places pl where pl.id = p), false)
                        and private.flag_on_country('own_review_text', market) end
         from public.sources s where s.id = p_source), false)
$$;

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'own_review_text', 'false'::jsonb, true,
   'ps209 (plan/20 C2): review excerpts from the founder''s own data. Off by default; on only where the vendor '
   'review-text switch and its dated plan are also on.')
on conflict (scope, key) do nothing;

drop policy place_review_excerpts_read on public.place_review_excerpts;
create policy place_review_excerpts_read on public.place_review_excerpts for select to anon, authenticated
  using (private.place_is_live(place_id) and private.source_readable(source_id)
         and private.source_review_text_on(source_id, place_id, market));

-- B08's nightly deletion (b08_09_data_jobs.sql), now per source.
create or replace function private.delete_switched_off_excerpts() returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  delete from public.place_review_excerpts e where not private.source_review_text_on(e.source_id, e.place_id, e.market);
  get diagnostics n = row_count;
  return n;
end $$;

-- S6. What the API serves for an own source's rating tile (built like place_vendor_ratings): every
-- switch applied; the credit names the platform (choice C8) and links to the platform's public page.
create or replace function private.place_own_ratings(p uuid, p_market char(2) default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.item order by x.as_of desc), '[]'::jsonb)
  from (
    select r.as_of, jsonb_build_object(
      'source', s.key,
      'label', o.credit_label,
      'rating', r.rating,
      'count', r.rating_count,
      'spread', r.spread,
      'checkedOn', r.as_of,
      'line', o.credit_label || ' rating ' || to_char(r.rating, 'FM0.0')
              || coalesce(' (' || to_char(r.rating_count, 'FM999,999,999') || ')', '')
              || ', checked ' || to_char(r.as_of, 'FMDD Mon'),
      'moreUrl', (select ps.raw_facts ->> 'page_url' from public.place_sources ps
                  where ps.place_id = p and ps.source = s.key order by ps.fetched_at desc nulls last limit 1),
      'excerpts', case when private.source_review_text_on(s.id, p, coalesce(p_market, pl.country)::char(2)) then
        coalesce((select jsonb_agg(jsonb_build_object('author', 'A ' || o.credit_label || ' reviewer', 'text', t.body,
                                                      'rating', t.rating, 'date', t.review_date)
                                   order by t.review_date desc nulls last, t.id)
                  from (select * from public.place_review_excerpts e
                        where e.place_id = p and e.source_id = s.id
                          and e.market = coalesce(p_market, pl.country)::char(2)
                        order by e.review_date desc nulls last, e.id limit 5) t), '[]'::jsonb)
        else '[]'::jsonb end
    ) as item
    from public.place_ratings_external r
    join public.sources s on s.id = r.source_id and s.licence_class = 'own_collected' and not s.paused and not s.opted_out
    join public.own_sources o on o.source_id = s.id
    join public.places pl on pl.id = r.place_id and pl.listing_status = 'live'
    where r.place_id = p and r.rating is not null
      and private.own_market_on(s.id, pl.city_id, pl.country)
  ) x
$$;

-- Rights -----------------------------------------------------------------------------------------------
-- The read policies run as the reader: these helpers are on the app roles' list (001_coverage_test).
grant execute on function private.own_row_market_on(uuid, uuid),
  private.source_review_text_on(uuid, uuid, char) to anon, authenticated;
-- own_market_on has only security definer callers: no app role may call it.
revoke execute on function private.own_market_on(uuid, uuid, text) from public, anon, authenticated;
grant execute on function private.own_item_market_on(uuid, text, uuid), private.place_own_ratings(uuid, char)
  to service_role;
revoke execute on function private.place_own_ratings(uuid, char), private.own_item_market_on(uuid, text, uuid)
  from public, anon, authenticated;
revoke execute on function private.sources_own_market_changed() from public, anon, authenticated, service_role;
