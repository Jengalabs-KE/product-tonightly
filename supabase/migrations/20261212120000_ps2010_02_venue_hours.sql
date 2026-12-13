-- ps2010 fix 2: a venue's special days no longer own the `hours` column.
-- Before: the API copied the served week plus the venue's special days into the venue's own `hours`
-- row. A venue that then gave no week (it cleared its hours, or added a holiday to a place with no
-- known week) left a row with only `special` in it. That row ranked first, so places.hours had no
-- weekday key and hours were unknown everywhere, whatever another source knew.
-- Now `private.recompute_place_fields` builds places.hours itself:
--   week     = the highest-ranked `hours` value that has a weekday key (paused and opted-out sources
--              never count); a week already in the column with no provenance row is kept;
--   specials = every source's `special` list (best-ranked source wins a date), then the venue's
--              `special_days` row on top: a venue date replaces the same date from any other source.
-- The venue's `hours` row holds only its own week. Everything else in the function is as in pdwkd
-- (20261209112100): a `fills_gaps_only` source loses every tie inside its licence class, here too.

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
          where pv.place_id = p and not s.paused and not s.opted_out) r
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
           where pv.place_id = p and pv.field = 'hours' and not s.paused and not s.opted_out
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
