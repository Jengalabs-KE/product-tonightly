-- pex24 (Explore): day parts for places and events.
-- Every place and every event says which parts of the day it is good for: morning, afternoon,
-- sundowner, evening, late. The database works them out in city time, from opening hours and type
-- (places) or from start and end (events), and keeps them right when those change. Nobody types
-- them: a write that sets them by hand is overwritten.
--
-- The bounds, the city day start, the least minutes and the type rules live in one setting
-- (app_config, key explore.time). No bound is written in code.
-- Things to do (activities, pex20) are not hooked up here: their table is not on this branch.
-- The two functions below take plain values, so that hook-up is one trigger and one backfill.

-- 1. The setting -------------------------------------------------------------------------------
-- Scope: 'global', then 'country:KE', then 'city:nairobi'. A narrower row overrides key by key,
-- so a city row holds only what differs (for example one day part of its own, or its own
-- event_default_minutes). day_parts merges part by part; the global row names all five.
--   day_start               the city day starts here. "Saturday late" runs to Sunday 05:00.
--   day_parts               from and to of each part, city clock. A part that ends at or before it
--                           starts runs past midnight. The stretch from day_start to the first
--                           part (05:00 to 06:00) belongs to no part; something that opens in it
--                           counts those minutes toward the first part (morning).
--   place_min_minutes       a place has a part on a weekday when it is open this long inside it.
--   event_min_minutes       an event has every part it overlaps by at least this long.
--   event_default_minutes   how long an event with no end time is taken to last.
--   type_rules              parts a kind of place never gets, whatever its hours say. A rule with
--                           no "subcategories" covers the whole category.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'explore.time', $json${
    "day_start": "05:00",
    "day_parts": {
      "morning":   {"from": "06:00", "to": "12:00"},
      "afternoon": {"from": "12:00", "to": "17:00"},
      "sundowner": {"from": "17:00", "to": "19:00"},
      "evening":   {"from": "19:00", "to": "23:00"},
      "late":      {"from": "23:00", "to": "05:00"}
    },
    "place_min_minutes": 60,
    "event_min_minutes": 30,
    "event_default_minutes": 180,
    "type_rules": [
      {"category": "nightlife",
       "subcategories": ["dance_club", "adult_entertainment_venue", "karaoke_venue", "hookah_bar", "comedy_club"],
       "never": ["morning"]},
      {"category": "culture",
       "subcategories": ["museum", "art_gallery", "library"],
       "never": ["late"]},
      {"category": "family",
       "subcategories": ["zoo", "aquarium", "animal_attraction", "wildlife_sanctuary", "planetarium", "playground",
                         "amusement_park", "water_park", "botanical_garden", "park", "garden"],
       "never": ["late"]}
    ]
  }$json$::jsonb, true,
   'Explore day parts (docs/product/20 part 2): bounds in city time, the city day start, the least minutes inside a part (places, events), the default event length and the type rules. A country or city row overrides key by key. After a change, run private.day_parts_refresh.')
on conflict (scope, key) do nothing;

-- 2. Small helpers -----------------------------------------------------------------------------

create or replace function private.day_part_names() returns text[]
language sql immutable set search_path = '' as $$
  select array['morning', 'afternoon', 'sundowner', 'evening', 'late']
$$;

-- "HH:MM" (or "H:MM") as minutes from midnight; "24:00" is 1440. Anything else: null.
-- (The calculators below are plpgsql so that their plans are kept for the session: they run once
-- per row in a bulk load and in the nightly refresh.)
create or replace function private.clock_minutes(clock text) returns integer
language plpgsql immutable set search_path = '' as $$
begin
  return case when clock ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'
              then split_part(clock, ':', 1)::integer * 60 + split_part(clock, ':', 2)::integer
              when clock = '24:00' then 1440 end;
end $$;

create or replace function private.time_zone_known(tz text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if tz is null or tz = '' then
    return false;
  end if;
  perform now() at time zone tz;
  return true;
exception when invalid_parameter_value then
  return false;
end $$;

-- The setting for a city (its slug), merged key by key: global, then the city's country, then the
-- city. day_parts is merged part by part. With no city: the global row.
create or replace function private.explore_time(city text default null) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  for_all jsonb;
  for_country jsonb;
  for_city jsonb;
  merged jsonb;
begin
  select a.value into for_all from public.app_config a
   where a.key = 'explore.time' and a.scope = 'global' and jsonb_typeof(a.value) = 'object';
  if explore_time.city is not null then
    select a.value into for_country
      from public.app_config a join public.cities c on a.scope = 'country:' || c.country
     where a.key = 'explore.time' and c.slug = explore_time.city and jsonb_typeof(a.value) = 'object';
    select a.value into for_city from public.app_config a
     where a.key = 'explore.time' and a.scope = 'city:' || explore_time.city and jsonb_typeof(a.value) = 'object';
  end if;
  merged := coalesce(for_all, '{}'::jsonb) || coalesce(for_country, '{}'::jsonb) || coalesce(for_city, '{}'::jsonb);
  -- day_parts is merged one level deeper, part by part: a row that names only sundowner changes
  -- sundowner and leaves the other four as the row before it set them.
  if jsonb_typeof(for_all -> 'day_parts') = 'object' or jsonb_typeof(for_country -> 'day_parts') = 'object'
     or jsonb_typeof(for_city -> 'day_parts') = 'object' then
    merged := jsonb_set(merged, '{day_parts}',
      case when jsonb_typeof(for_all -> 'day_parts') = 'object' then for_all -> 'day_parts' else '{}'::jsonb end
      || case when jsonb_typeof(for_country -> 'day_parts') = 'object' then for_country -> 'day_parts' else '{}'::jsonb end
      || case when jsonb_typeof(for_city -> 'day_parts') = 'object' then for_city -> 'day_parts' else '{}'::jsonb end);
  end if;
  return merged;
end $$;

-- A bad setting would give every place and event wrong day parts (or none), so it is refused.
-- A country or city row may name some of the five day parts (the rest come from the row before
-- it, see explore_time), or none. The global row must name all five, so no city is left without.
create or replace function private.explore_time_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := new.value;
  k text;
  item jsonb;
  bad text;
begin
  if jsonb_typeof(v) <> 'object' then
    bad := 'the value must be an object';
  elsif v ? 'day_start' and (jsonb_typeof(v -> 'day_start') <> 'string'
                             or coalesce(private.clock_minutes(v ->> 'day_start'), 1440) >= 1440) then
    bad := 'day_start must be a time such as "05:00"';
  elsif v ? 'day_parts' and jsonb_typeof(v -> 'day_parts') <> 'object' then
    bad := 'day_parts must be an object of {"from": "HH:MM", "to": "HH:MM"} by name';
  elsif v ? 'type_rules' and jsonb_typeof(v -> 'type_rules') <> 'array' then
    bad := 'type_rules must be a list';
  end if;
  if bad is null and v ? 'day_parts' then
    for k, item in select * from jsonb_each(v -> 'day_parts') loop
      if k <> all (private.day_part_names()) then
        bad := format('day part %L is not one of %s', k, array_to_string(private.day_part_names(), ', '));
      elsif jsonb_typeof(item) <> 'object' or jsonb_typeof(item -> 'from') is distinct from 'string'
            or jsonb_typeof(item -> 'to') is distinct from 'string'
            or private.clock_minutes(item ->> 'from') is null or private.clock_minutes(item ->> 'to') is null then
        bad := format('day part %L needs "from" and "to" as "HH:MM"', k);
      end if;
    end loop;
  end if;
  if bad is null and new.scope = 'global' and not coalesce(v -> 'day_parts' ?& private.day_part_names(), false) then
    bad := format('the global row must name all five day parts (%s)', array_to_string(private.day_part_names(), ', '));
  end if;
  if bad is null then
    foreach k in array array['place_min_minutes', 'event_min_minutes', 'event_default_minutes'] loop
      if v ? k and (jsonb_typeof(v -> k) <> 'number' or (v ->> k) !~ '^[1-9][0-9]{0,4}$') then
        bad := format('%s must be a whole number of minutes, 1 or more', k);
      end if;
    end loop;
  end if;
  if bad is null and v ? 'type_rules' then
    for item in select * from jsonb_array_elements(v -> 'type_rules') loop
      if jsonb_typeof(item) <> 'object'
         or (item ? 'category' and jsonb_typeof(item -> 'category') <> 'string')
         or (item ? 'subcategories' and jsonb_typeof(item -> 'subcategories') <> 'array')
         or jsonb_typeof(item -> 'never') is distinct from 'array'
         or exists (select 1 from jsonb_array_elements(item -> 'never') n(part)
                    where jsonb_typeof(n.part) <> 'string' or (n.part #>> '{}') <> all (private.day_part_names())) then
        bad := 'each type rule needs "never" (a list of day parts), and may name a "category" and "subcategories"';
      end if;
    end loop;
  end if;
  if bad is not null then
    raise exception 'explore.time (%): %', new.scope, bad using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger app_config_explore_time before insert or update on public.app_config
  for each row when (new.key = 'explore.time') execute function private.explore_time_check();

-- The day parts of a setting, placed on one city day, in minutes from that day's midnight.
-- With the launch values: morning 360 to 720, ..., late 1380 to 1740 (05:00 the next morning).
-- pos is the order through the day. lead_lo is set on the first part only: the start of the
-- stretch before it that belongs to no part (day_start).
create or replace function private.day_part_windows(cfg jsonb)
returns table (part text, pos integer, lo integer, hi integer, lead_lo integer)
language plpgsql immutable set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with raw as (
    select p.key as part,
           private.clock_minutes(cfg ->> 'day_start') as day_start,
           private.clock_minutes(p.value ->> 'from') as f,
           private.clock_minutes(p.value ->> 'to') as t
    from jsonb_each(case when jsonb_typeof(cfg -> 'day_parts') = 'object' then cfg -> 'day_parts' else '{}'::jsonb end) p
  ), placed as (
    select r.part, r.day_start,
           r.f + case when r.f < r.day_start then 1440 else 0 end as lo,
           r.t + case when r.t <= r.f then 1440 else 0 end + case when r.f < r.day_start then 1440 else 0 end as hi
    from raw r
    where r.day_start is not null and r.f is not null and r.t is not null
  ), ordered as (
    select q.part, (row_number() over (order by q.lo, q.part))::integer as pos, q.lo,
           least(q.hi, q.day_start + 1440) as hi, q.day_start
    from placed q
  )
  select o.part, o.pos, o.lo, o.hi, case when o.pos = 1 and o.day_start < o.lo then o.day_start end
  from ordered o;
end $$;

-- 3. Places: from opening hours and type ---------------------------------------------------------
-- hours is places.hours, in either shape the repo stores (the same two that search, B25's
-- ranking.week_ranges, and the apps read): {"0": ["09:00-17:00"], "4": ["18:00-02:00"]} with
-- 0 = Monday, or {"mon": [["09:00", "17:00"]], ..., "special": [...]}. A weekday named both ways
-- is read from its name, as search does. "special" (single dates) plays no part in a weekly list.
-- Returns the week ({"0": ["morning", "afternoon"], ...}, always keyed 0 to 6; a weekday with no
-- part is left out) and the list for all days. Rules:
--   * A weekday has a part when the place is open at least place_min_minutes inside it.
--   * A span past midnight ("18:00-02:00") runs on into the next morning, so it counts for the
--     weekday it starts on. Hours written on a weekday's own row before the city day starts
--     ("00:00-03:00" on Sunday's row) count toward the late part of the day before.
--   * Stretches that touch are one stretch ("18:00-24:00" then "00:00-02:00" on the next row).
--   * The stretch before the first part (05:00 to 06:00) counts toward that part only for a
--     stretch that opens in it: a bakery open 05:00 to 06:00 is morning, a bar that closes at
--     06:00 is not.
--   * Then the type rules take away what makes no sense (a club is never morning).
-- Anything it cannot read (a span that is not two clock times, a time past 24:00, a key that is
-- not a weekday) is skipped, never guessed.
create or replace function private.day_parts_of_hours(p_hours jsonb, p_category text, p_subcategory text, p_cfg jsonb,
                                                      out day_parts_week jsonb, out day_parts text[])
language plpgsql immutable set search_path = '' as $$
begin
  with days as (
    select g.day,
           coalesce(h.week -> (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[g.day + 1],
                    h.week -> g.day::text) as spans
    from generate_series(0, 6) g(day)
    cross join (select case when jsonb_typeof(p_hours) = 'object' then p_hours else '{}'::jsonb end as week) h
  ), spans as (
    select y.day,
           private.clock_minutes(case jsonb_typeof(s.item) when 'array' then s.item ->> 0
                                                           else split_part(s.item #>> '{}', '-', 1) end) as a,
           private.clock_minutes(case jsonb_typeof(s.item) when 'array' then s.item ->> 1
                                                           else split_part(s.item #>> '{}', '-', 2) end) as b
    from days y
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(y.spans) = 'array' then y.spans else '[]'::jsonb end) s(item)
    where case jsonb_typeof(s.item)
            when 'array' then jsonb_array_length(s.item) = 2
            when 'string' then (s.item #>> '{}') ~ '^[0-9]{1,2}:[0-9]{2}-[0-9]{1,2}:[0-9]{2}$'
            else false end
  ), merged as (
    -- Minutes from Monday 00:00, joined into stretches, and repeated one week back and one week
    -- on so that Sunday night runs into Monday morning.
    select range_agg(int4range(x.day * 1440 + x.a + w.shift,
                               x.day * 1440 + x.b + case when x.b <= x.a then 1440 else 0 end + w.shift)) as stretches
    from spans x cross join (values (-10080), (0), (10080)) w(shift)
    where x.a is not null and x.b is not null
  ), blocks as (
    select unnest(m.stretches) as r from merged m
  ), win as (
    select * from private.day_part_windows(p_cfg)
  ), minutes as (
    select g.day, w.part, w.pos,
           sum(coalesce(upper(b.r * int4range(g.day * 1440 + w.lo, g.day * 1440 + w.hi))
                        - lower(b.r * int4range(g.day * 1440 + w.lo, g.day * 1440 + w.hi)), 0)
               + case when w.lead_lo is not null
                           and lower(b.r) >= g.day * 1440 + w.lead_lo and lower(b.r) < g.day * 1440 + w.lo
                      then least(upper(b.r), g.day * 1440 + w.lo) - lower(b.r) else 0 end) as mins
    from generate_series(0, 6) g(day) cross join win w cross join blocks b
    group by g.day, w.part, w.pos
  ), kept as (
    select m.day, m.part, m.pos
    from minutes m
    where m.mins >= (p_cfg ->> 'place_min_minutes')::integer
      and not exists (
        select 1
        from jsonb_array_elements(case when jsonb_typeof(p_cfg -> 'type_rules') = 'array'
                                       then p_cfg -> 'type_rules' else '[]'::jsonb end) r(rule)
        where (not (r.rule ? 'category') or r.rule ->> 'category' = p_category)
          and (not (r.rule ? 'subcategories') or r.rule -> 'subcategories' ? p_subcategory)
          and r.rule -> 'never' ? m.part)
  )
  select coalesce((select jsonb_object_agg(k.day::text, k.parts)
                   from (select kk.day, jsonb_agg(kk.part order by kk.pos) as parts from kept kk group by kk.day) k),
                  '{}'::jsonb),
         coalesce((select array_agg(a.part order by a.pos) from (select distinct ka.part, ka.pos from kept ka) a),
                  '{}'::text[])
    into day_parts_week, day_parts;
end $$;

-- The same with the setting of a city (its slug; null: the global setting).
create or replace function private.day_parts_from_hours(hours jsonb, category text, subcategory text, city text default null,
                                                        out day_parts_week jsonb, out day_parts text[])
language plpgsql stable set search_path = '' as $$
begin
  select d.day_parts_week, d.day_parts into day_parts_week, day_parts
    from private.day_parts_of_hours(day_parts_from_hours.hours, day_parts_from_hours.category,
                                    day_parts_from_hours.subcategory,
                                    private.explore_time(day_parts_from_hours.city)) d;
end $$;

-- 4. Events: from start and end --------------------------------------------------------------------
-- Every part the event overlaps by at least event_min_minutes, on the clock of p_zone. Rules:
--   * No end (or an end that is not after the start): it lasts event_default_minutes.
--   * Longer than 24 hours: every part.
--   * The stretch before the first part counts toward it when the event starts in that stretch.
--   * A short event is never left with nothing: when no part reaches the least minutes, it gets
--     the one part it overlaps most (the earlier one on a tie).
-- Windows are built on the local clock and turned into real instants, so a day with a clock
-- change gets the right hours.
create or replace function private.day_parts_of_span(p_starts_at timestamptz, p_ends_at timestamptz, p_zone text, p_cfg jsonb)
returns text[]
language plpgsql stable set search_path = '' as $$
declare
  answer text[];
begin
  with span as (
    select p_starts_at as a,
           case when p_ends_at > p_starts_at then p_ends_at
                else p_starts_at + make_interval(mins => (p_cfg ->> 'event_default_minutes')::integer) end as b
  ), win as (
    select * from private.day_part_windows(p_cfg)
  ), placed as (
    -- An event of at most 24 hours touches the city day before its local start date, that date
    -- and the next one.
    select w.part, w.pos, s.a, s.b,
           (d.day + make_interval(mins => w.lo)) at time zone p_zone as w_from,
           (d.day + make_interval(mins => w.hi)) at time zone p_zone as w_to,
           (d.day + make_interval(mins => w.lead_lo)) at time zone p_zone as lead_from
    from span s
    cross join lateral (select ((s.a at time zone p_zone)::date + n.n)::timestamp as day
                        from generate_series(-1, 1) n(n)) d
    cross join win w
    where s.b is not null
  ), minutes as (
    select q.part, q.pos,
           sum(greatest(extract(epoch from least(q.b, q.w_to) - greatest(q.a, q.w_from)), 0)
               + case when q.lead_from is not null and q.a >= q.lead_from and q.a < q.w_from
                      then extract(epoch from least(q.b, q.w_from) - q.a) else 0 end) / 60 as mins
    from placed q
    group by q.part, q.pos
  )
  select case
    when (select s.b is null from span s) then '{}'::text[]
    when (select extract(epoch from s.b - s.a) > 86400 from span s)
      then coalesce((select array_agg(w.part order by w.pos) from win w), '{}'::text[])
    else coalesce(
      (select array_agg(m.part order by m.pos) from minutes m
       where m.mins >= (p_cfg ->> 'event_min_minutes')::numeric),
      (select array[m.part] from minutes m where m.mins > 0 order by m.mins desc, m.pos limit 1),
      '{}'::text[])
  end into answer;
  return answer;
end $$;

-- The same with the setting of a city (its slug; null: the global setting), in the event's own
-- time zone. A zone PostgreSQL does not know falls back to the city's; with neither, no day parts.
create or replace function private.day_parts_from_span(starts_at timestamptz, ends_at timestamptz, time_zone text,
                                                       city text default null)
returns text[]
language plpgsql stable set search_path = '' as $$
declare
  tz text;
begin
  if private.time_zone_known(day_parts_from_span.time_zone) then
    tz := day_parts_from_span.time_zone;
  else
    select c.time_zone into tz from public.cities c
     where c.slug = day_parts_from_span.city and private.time_zone_known(c.time_zone);
  end if;
  if tz is null then
    return '{}'::text[];
  end if;
  return private.day_parts_of_span(day_parts_from_span.starts_at, day_parts_from_span.ends_at, tz,
                                   private.explore_time(day_parts_from_span.city));
end $$;

-- 5. The columns -------------------------------------------------------------------------------
-- Empty, never null: a place with no hours has no day parts and stays out of Explore until a
-- person or a source fills its hours. The checks name the five parts themselves (a check runs
-- with the writer's rights, so it calls no private function).
alter table public.places
  add column day_parts      text[] not null default '{}'
    constraint places_day_parts_check
    check (day_parts <@ array['morning', 'afternoon', 'sundowner', 'evening', 'late']),
  add column day_parts_week jsonb not null default '{}'::jsonb
    constraint places_day_parts_week_check
    check (jsonb_typeof(day_parts_week) = 'object'
           and not jsonb_path_exists(day_parts_week,
                 '$.keyvalue() ? (!(@.key like_regex "^[0-6]$") || @.value.type() != "array")')
           and not jsonb_path_exists(day_parts_week,
                 '$.*[*] ? (@.type() != "string" || !(@ like_regex "^(morning|afternoon|sundowner|evening|late)$"))'));
alter table public.events
  add column day_parts text[] not null default '{}'
    constraint events_day_parts_check
    check (day_parts <@ array['morning', 'afternoon', 'sundowner', 'evening', 'late']);

comment on column public.places.day_parts is
  'Day parts on any weekday (for filters). Worked out by the database from hours and type; never typed.';
comment on column public.places.day_parts_week is
  'Day parts per weekday, {"0": ["morning"]}, 0 = Monday; a weekday with none is left out. Worked out by the database.';
comment on column public.events.day_parts is
  'Day parts the event overlaps, in its own time zone. Worked out by the database from start and end; never typed.';

create index places_day_parts_idx on public.places using gin (day_parts);
create index events_day_parts_idx on public.events using gin (day_parts);

-- places has column-level read rights (B08 part 21): a new column is readable only when granted.
-- Day parts are public listing facts, like hours. events is granted as a whole table already.
grant select (day_parts, day_parts_week) on public.places to anon, authenticated;

-- 6. Triggers ------------------------------------------------------------------------------------
-- They run as the owner (every writer of places and events fires them, and none of those roles
-- may call the private helpers). The names sort last on purpose: before-row triggers fire in name
-- order, and these must see the row after places_city_area has filled the city and after
-- places_keep_removed and events_keep_removed have put a removed listing's fields back.
create or replace function private.place_set_day_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  calc record;
begin
  if tg_op = 'UPDATE'
     and new.hours is not distinct from old.hours
     and new.category is not distinct from old.category
     and new.subcategory is not distinct from old.subcategory
     and new.city_id is not distinct from old.city_id
     and new.day_parts is not distinct from old.day_parts
     and new.day_parts_week is not distinct from old.day_parts_week then
    return new;
  end if;
  if new.hours is null then
    -- Most places in a bulk load: no hours, so no day parts, and no setting to read.
    new.day_parts_week := '{}'::jsonb;
    new.day_parts := '{}'::text[];
    return new;
  end if;
  select d.day_parts_week, d.day_parts into calc
    from private.day_parts_from_hours(new.hours, new.category, new.subcategory,
                                      (select c.slug from public.cities c where c.id = new.city_id)) d;
  new.day_parts_week := calc.day_parts_week;
  new.day_parts := calc.day_parts;
  return new;
end $$;
create trigger places_zz_day_parts before insert or update on public.places
  for each row execute function private.place_set_day_parts();

create or replace function private.event_set_day_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and new.starts_at is not distinct from old.starts_at
     and new.ends_at is not distinct from old.ends_at
     and new.time_zone is not distinct from old.time_zone
     and new.city_id is not distinct from old.city_id
     and new.day_parts is not distinct from old.day_parts then
    return new;
  end if;
  new.day_parts := private.day_parts_from_span(new.starts_at, new.ends_at, new.time_zone,
                                               (select c.slug from public.cities c where c.id = new.city_id));
  return new;
end $$;
create trigger events_zz_day_parts before insert or update on public.events
  for each row execute function private.event_set_day_parts();

-- 7. Refresh -------------------------------------------------------------------------------------
-- Works the day parts out again for one city (its slug), for example after the setting changed.
-- The nightly job calls it per city. With no city: every row, also rows with no city. Only rows
-- whose answer differs are written, so a second run changes nothing. Returns the rows changed.
create or replace function private.day_parts_refresh(city text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  n_places bigint;
  n_events bigint;
begin
  with cfg as (
    select c.id, private.explore_time(c.slug) as cfg from public.cities c
     where day_parts_refresh.city is null or c.slug = day_parts_refresh.city
    union all
    select null::uuid, private.explore_time(null) where day_parts_refresh.city is null
  )
  update public.places p set day_parts = x.day_parts, day_parts_week = x.day_parts_week
    from (select q.id, d.day_parts, d.day_parts_week
            from public.places q
            join cfg on cfg.id is not distinct from q.city_id
            cross join lateral private.day_parts_of_hours(q.hours, q.category, q.subcategory, cfg.cfg) d
           where q.hours is not null
          union all
          -- No hours: nothing to work out, the answer is empty.
          select q.id, '{}'::text[], '{}'::jsonb
            from public.places q
            join cfg on cfg.id is not distinct from q.city_id
           where q.hours is null) x
   where p.id = x.id
     and (p.day_parts is distinct from x.day_parts or p.day_parts_week is distinct from x.day_parts_week);
  get diagnostics n_places = row_count;

  update public.events e set day_parts = x.day_parts
    from (select q.id, private.day_parts_from_span(q.starts_at, q.ends_at, q.time_zone, c.slug) as day_parts
            from public.events q
            left join public.cities c on c.id = q.city_id
           where day_parts_refresh.city is null or c.slug = day_parts_refresh.city) x
   where e.id = x.id and e.day_parts is distinct from x.day_parts;
  get diagnostics n_events = row_count;

  return jsonb_build_object('places', n_places, 'events', n_events);
end $$;

-- 8. Rights --------------------------------------------------------------------------------------
-- Nothing here is for the apps. The service key (API, worker) may work day parts out and run the
-- refresh; the trigger functions are not callable.
revoke execute on function private.day_part_names(), private.clock_minutes(text), private.time_zone_known(text),
  private.explore_time(text), private.explore_time_check(), private.day_part_windows(jsonb),
  private.day_parts_of_hours(jsonb, text, text, jsonb), private.day_parts_from_hours(jsonb, text, text, text),
  private.day_parts_of_span(timestamptz, timestamptz, text, jsonb),
  private.day_parts_from_span(timestamptz, timestamptz, text, text),
  private.place_set_day_parts(), private.event_set_day_parts(), private.day_parts_refresh(text)
  from public, anon, authenticated;
grant execute on function private.day_part_names(), private.clock_minutes(text), private.time_zone_known(text),
  private.explore_time(text), private.day_part_windows(jsonb),
  private.day_parts_of_hours(jsonb, text, text, jsonb), private.day_parts_from_hours(jsonb, text, text, text),
  private.day_parts_of_span(timestamptz, timestamptz, text, jsonb),
  private.day_parts_from_span(timestamptz, timestamptz, text, text),
  private.day_parts_refresh(text)
  to service_role;

-- 9. Backfill ------------------------------------------------------------------------------------
-- One statement fills the rows that exist. Places with no hours keep the empty default.
select private.day_parts_refresh();
