-- pex24: day parts. Places get them from opening hours and type, events from start and end, in
-- city time; the database keeps them right and nobody types them. Made-up rows only.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Helpers: a made-up place in Nairobi, and a made-up event.
create or replace function pg_temp.place(p_name text, p_category text, p_subcategory text, p_hours jsonb) returns uuid
language sql as $$
  insert into public.places (name, category, subcategory, location, hours, listing_status, source_ids)
  values (p_name, p_category, p_subcategory,
          extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, p_hours, 'live', '{}')
  returning id
$$;
create or replace function pg_temp.event(p_title text, p_starts timestamptz, p_ends timestamptz, p_zone text) returns uuid
language sql as $$
  insert into public.events (title, starts_at, ends_at, time_zone, city_id)
  values (p_title, p_starts, p_ends, p_zone, (select id from public.cities where slug = 'nairobi'))
  returning id
$$;
create or replace function pg_temp.every_day(span text) returns jsonb language sql as $$
  select jsonb_object_agg(d::text, jsonb_build_array(span)) from generate_series(0, 6) d
$$;
create temp table t (name text primary key, id uuid);

-- 0. What the migration adds --------------------------------------------------------------------
select has_column('public', 'places', 'day_parts', 'places has day_parts');
select has_column('public', 'places', 'day_parts_week', 'places has day_parts_week');
select has_column('public', 'events', 'day_parts', 'events has day_parts');
select col_not_null('public', 'places', 'day_parts', 'a place''s day parts are never null');
select col_not_null('public', 'places', 'day_parts_week', 'nor its week');
select col_not_null('public', 'events', 'day_parts', 'nor an event''s');
select is((select value ->> 'day_start' from public.app_config where scope = 'global' and key = 'explore.time'), '05:00',
          'the setting explore.time exists: the city day starts at 05:00');
select is((select array_agg(w.part order by w.pos) from private.day_part_windows(private.explore_time()) w),
          array['morning', 'afternoon', 'sundowner', 'evening', 'late'], 'five day parts, in the order of the day');
select is((select array_agg(w.lo || '-' || w.hi order by w.pos) from private.day_part_windows(private.explore_time()) w),
          array['360-720', '720-1020', '1020-1140', '1140-1380', '1380-1740'],
          'the bounds come from the setting: 06:00, 12:00, 17:00, 19:00, 23:00, to 05:00 the next day');

-- 1. Club is late ---------------------------------------------------------------------------------
insert into t values ('club', pg_temp.place('Test Club', 'nightlife', 'dance_club',
  '{"4": ["21:00-04:00"], "5": ["21:00-04:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'club')),
          '{"4": ["evening", "late"], "5": ["evening", "late"]}'::jsonb,
          'club is late: open 21:00 to 04:00 on Friday and Saturday is evening and late on those days');
select is((select day_parts from public.places where id = (select id from t where name = 'club')),
          array['evening', 'late'], 'club is late: its list for all days is evening and late, never morning');
insert into t values ('club247', pg_temp.place('Test All Hours Club', 'nightlife', 'dance_club', pg_temp.every_day('00:00-24:00')));
select is((select day_parts from public.places where id = (select id from t where name = 'club247')),
          array['afternoon', 'sundowner', 'evening', 'late'],
          'club is late: a club is never morning, even with hours that say open all day');
select ok(not jsonb_path_exists((select day_parts_week from public.places where id = (select id from t where name = 'club247')),
                                '$.*[*] ? (@ == "morning")'), 'and on no weekday');

-- 2. Museum -------------------------------------------------------------------------------------
insert into t values ('museum', pg_temp.place('Test Museum', 'culture', 'museum', pg_temp.every_day('09:00-17:30')));
select is((select day_parts from public.places where id = (select id from t where name = 'museum')),
          array['morning', 'afternoon'],
          'museum: open 09:00 to 17:30 is morning and afternoon; 30 minutes of sundowner is under the 60-minute rule');
select is((select day_parts_week -> '6' from public.places where id = (select id from t where name = 'museum')),
          '["morning", "afternoon"]'::jsonb, 'museum: the same on Sunday');
select is((select count(*)::int from jsonb_object_keys((select day_parts_week from public.places where id = (select id from t where name = 'museum')))),
          7, 'museum: all seven weekdays are listed');
insert into t values ('museum247', pg_temp.place('Test Wrong Hours Museum', 'culture', 'museum', pg_temp.every_day('00:00-24:00')));
select is((select day_parts from public.places where id = (select id from t where name = 'museum247')),
          array['morning', 'afternoon', 'sundowner', 'evening'], 'museum: never late, even with wrong hours');

-- 3. 15 to 18 event -----------------------------------------------------------------------------
insert into t values ('ev1518', pg_temp.event('Test Afternoon Show', '2026-12-12 15:00+03', '2026-12-12 18:00+03', 'Africa/Nairobi'));
select is((select day_parts from public.events where id = (select id from t where name = 'ev1518')),
          array['afternoon', 'sundowner'], '15 to 18 event: afternoon and sundowner');
select is(private.day_parts_from_span('2026-12-12 15:00+03', '2026-12-12 18:00+03', 'Africa/Nairobi'),
          array['afternoon', 'sundowner'], '15 to 18 event: the function gives the same');
select is(private.day_parts_from_span('2026-12-12 10:00+03', '2026-12-14 10:00+03', 'Africa/Nairobi'),
          array['morning', 'afternoon', 'sundowner', 'evening', 'late'], 'an event longer than 24 hours gets all five');
select is(private.day_parts_from_span('2026-12-12 23:30+03', '2026-12-13 02:00+03', 'Africa/Nairobi'),
          array['late'], 'an event after midnight is late');

-- 4. No end time ----------------------------------------------------------------------------------
insert into t values ('evnoend', pg_temp.event('Test Open Ended Gig', '2026-12-12 20:30+03', null, 'Africa/Nairobi'));
select is((select day_parts from public.events where id = (select id from t where name = 'evnoend')),
          array['evening', 'late'], 'no end time: it lasts 3 hours, so 20:30 runs to 23:30 (evening and late)');
update public.app_config set value = jsonb_set(value, '{event_default_minutes}', '60')
 where scope = 'global' and key = 'explore.time';
select is(private.day_parts_from_span('2026-12-12 20:30+03', null, 'Africa/Nairobi'),
          array['evening'], 'no end time: with event_default_minutes at 60 the same start is evening only');
select is(private.day_parts_refresh('nairobi') -> 'events', '1'::jsonb, 'no end time: the refresh rewrites that one event');
select is((select day_parts from public.events where id = (select id from t where name = 'evnoend')),
          array['evening'], 'no end time: and the row follows the setting');
update public.app_config set value = jsonb_set(value, '{event_default_minutes}', '180')
 where scope = 'global' and key = 'explore.time';
select is(private.day_parts_refresh('nairobi') -> 'events', '1'::jsonb, 'no end time: back at 180 the refresh puts it back');
select is(private.day_parts_from_span('2026-12-12 20:30+03', '2026-12-12 19:00+03', 'Africa/Nairobi'),
          array['evening', 'late'], 'an end before the start is read as no end');

-- 5. Short event is never empty -----------------------------------------------------------------
insert into t values ('evshort', pg_temp.event('Test Short Set', '2026-12-12 16:45+03', '2026-12-12 17:20+03', 'Africa/Nairobi'));
select is((select day_parts from public.events where id = (select id from t where name = 'evshort')),
          array['sundowner'],
          'short event is never empty: 16:45 to 17:20 (15 and 20 minutes, both under 30) gets the part it overlaps most');
select is(private.day_parts_from_span('2026-12-12 05:10+03', '2026-12-12 05:30+03', 'Africa/Nairobi'),
          array['morning'], 'short event is never empty: 05:10 to 05:30 belongs to no part and is shown as morning');
select is(private.day_parts_from_span('2026-12-12 05:00+03', '2026-12-12 06:00+03', 'Africa/Nairobi'),
          array['morning'], 'an event from 05:00 to 06:00 is morning');

-- 6. City day starts at 05:00 ---------------------------------------------------------------------
insert into t values ('allday', pg_temp.place('Test All Day Diner', 'food', 'restaurant', pg_temp.every_day('00:00-24:00')));
select is((select count(*)::int from jsonb_each((select day_parts_week from public.places where id = (select id from t where name = 'allday'))) d
           where d.value = '["morning", "afternoon", "sundowner", "evening", "late"]'::jsonb),
          7, 'city day starts at 05:00: "24/7" gives all five day parts on every weekday');
select is((select day_parts from public.places where id = (select id from t where name = 'allday')),
          array['morning', 'afternoon', 'sundowner', 'evening', 'late'], 'and all five in the list for all days');
insert into t values ('sunearly', pg_temp.place('Test Small Hours Bar', 'drinks', 'bar', '{"6": ["00:00-03:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'sunearly')),
          '{"5": ["late"]}'::jsonb, 'city day starts at 05:00: "00:00-03:00" on Sunday''s row counts as Saturday late');
insert into t values ('monearly', pg_temp.place('Test Monday Small Hours Bar', 'drinks', 'bar', '{"0": ["00:00-03:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'monearly')),
          '{"6": ["late"]}'::jsonb, 'and on Monday''s row as Sunday late (the week wraps)');
insert into t values ('bakery', pg_temp.place('Test Dawn Bakery', 'food', 'bakery', '{"2": ["05:00-06:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'bakery')),
          '{"2": ["morning"]}'::jsonb, 'open only 05:00 to 06:00: morning');
insert into t values ('latebar', pg_temp.place('Test Till Six Bar', 'drinks', 'bar', '{"4": ["18:00-06:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'latebar')),
          '{"4": ["sundowner", "evening", "late"]}'::jsonb,
          'a bar open Friday 18:00 to 06:00 belongs to Friday; closing at 06:00 does not make Saturday a morning');
insert into t values ('split', pg_temp.place('Test Split Rows Bar', 'drinks', 'bar', '{"4": ["18:00-24:00"], "5": ["00:00-06:00"]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'split')),
          '{"4": ["sundowner", "evening", "late"]}'::jsonb, 'the same night written on two rows gives the same answer');
select is((select d.day_parts from private.day_parts_from_hours('{"1": ["12:00-12:30", "16:00-16:30"], "9": ["09:00-17:00"], "2": ["lunch", "25:00-26:00"], "3": "09:00-17:00"}', 'food', 'restaurant') d),
          array['afternoon'], 'two short stretches add up inside one part; rows it cannot read are skipped, not guessed');
-- The other shape the repo stores (weekday names, start and end as a pair, "special" dates).
insert into t values ('named', pg_temp.place('Test Named Days Club', 'nightlife', 'dance_club',
  '{"mon": [], "tue": [], "wed": [], "thu": [], "fri": [["21:00", "04:00"]], "sat": [["21:00", "04:00"]], "sun": [],
    "special": [{"date": "2026-12-25", "ranges": [], "note": "Closed"}]}'));
select is((select day_parts_week from public.places where id = (select id from t where name = 'named')),
          '{"4": ["evening", "late"], "5": ["evening", "late"]}'::jsonb,
          'hours keyed by weekday name, with start and end as a pair, give the same answer');
select is((select d.day_parts_week from private.day_parts_from_hours('{"sun": [["0:00", "3:00"]], "wed": [["9:00", "17:30"], ["x", "y"], ["09:00"]]}', 'food', 'restaurant') d),
          '{"2": ["morning", "afternoon"], "5": ["late"]}'::jsonb,
          'a time with one hour digit is read; a pair that is not two times is skipped');
select is(ranking.week_ranges('{"fri": [["21:00", "04:00"]], "6": ["00:00-03:00"]}')::text, '{[7020,7440),[8640,8820)}',
          'search reads the same two shapes (B25), so "open now" and day parts agree');

-- 7. Time zone ------------------------------------------------------------------------------------
-- 16:30 to 17:15 UTC. In London that is 16:30 to 17:15 before the clocks change (28 March 2027)
-- and 17:30 to 18:15 after; in Nairobi it is 19:30 to 20:15 on both days.
insert into t values ('lonwinter', pg_temp.event('Test London Winter', '2027-03-27 16:30+00', '2027-03-27 17:15+00', 'Europe/London'));
insert into t values ('lonsummer', pg_temp.event('Test London Summer', '2027-03-29 16:30+00', '2027-03-29 17:15+00', 'Europe/London'));
insert into t values ('nbosame', pg_temp.event('Test Nairobi Same Instant', '2027-03-29 16:30+00', '2027-03-29 17:15+00', 'Africa/Nairobi'));
select is((select day_parts from public.events where id = (select id from t where name = 'lonwinter')),
          array['afternoon'], 'time zone: before the clock change the London event is afternoon (16:30 local)');
select is((select day_parts from public.events where id = (select id from t where name = 'lonsummer')),
          array['sundowner'], 'time zone: after it the same UTC time is sundowner (17:30 local)');
select is((select day_parts from public.events where id = (select id from t where name = 'nbosame')),
          array['evening'], 'time zone: the same instant in Nairobi is evening (19:30 local)');
select is(private.day_parts_from_span('2027-03-28 00:30+00', '2027-03-28 03:30+00', 'Europe/London'),
          array['late'], 'time zone: an event across the clock change itself is still worked out');
select is(private.day_parts_from_span('2026-12-12 15:00+03', '2026-12-12 18:00+03', 'Not/AZone', 'nairobi'),
          array['afternoon', 'sundowner'], 'a time zone the database does not know falls back to the city''s');
select is(private.day_parts_from_span('2026-12-12 15:00+03', '2026-12-12 18:00+03', 'Not/AZone'),
          '{}'::text[], 'and with no city to fall back to there are no day parts, and no error');

-- 8. Triggers -------------------------------------------------------------------------------------
with u as (update public.places set hours = pg_temp.every_day('18:00-23:30')
            where id = (select id from t where name = 'allday') returning day_parts)
select is((select day_parts from u), array['sundowner', 'evening'],
          'triggers: changing a place''s hours changes its day parts in the same statement');
with u as (update public.places set subcategory = 'restaurant', category = 'food'
            where id = (select id from t where name = 'museum247') returning day_parts)
select is((select day_parts from u), array['morning', 'afternoon', 'sundowner', 'evening', 'late'],
          'triggers: changing its type does too (no longer a museum, so late is back)');
with u as (update public.events set starts_at = '2026-12-12 19:00+03', ends_at = '2026-12-12 22:00+03'
            where id = (select id from t where name = 'ev1518') returning day_parts)
select is((select day_parts from u), array['evening'], 'triggers: changing an event''s start and end changes its day parts');
with u as (update public.events set time_zone = 'Europe/London'
            where id = (select id from t where name = 'ev1518') returning day_parts)
select is((select day_parts from u), array['afternoon', 'sundowner'],
          'triggers: changing its time zone does too (16:00 to 19:00 in London)');
with u as (update public.places set day_parts = array['late'], day_parts_week = '{"0": ["late"]}'
            where id = (select id from t where name = 'museum') returning day_parts, day_parts_week)
select is((select day_parts::text || ' ' || (day_parts_week -> '0')::text from u), '{morning,afternoon} ["morning", "afternoon"]',
          'triggers: day parts typed by hand on a place are overwritten');
with u as (update public.events set day_parts = array['morning']
            where id = (select id from t where name = 'evshort') returning day_parts)
select is((select day_parts from u), array['sundowner'], 'triggers: and on an event');
with i as (insert into public.places (name, category, subcategory, location, hours, listing_status, source_ids, day_parts, day_parts_week)
           values ('Test Typed Place', 'food', 'restaurant',
                   extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
                   '{"0": ["12:00-15:00"]}', 'live', '{}', array['late'], '{"3": ["late"]}')
           returning day_parts, day_parts_week)
select is((select day_parts::text || ' ' || day_parts_week::text from i), '{afternoon} {"0": ["afternoon"]}',
          'triggers: also when they are typed on insert');
with u as (update public.places set hours = null where id = (select id from t where name = 'allday') returning day_parts, day_parts_week)
select is((select day_parts::text || ' ' || day_parts_week::text from u), '{} {}',
          'triggers: taking the hours away empties the day parts');

-- The checks: with the trigger off (only the owner can do that), a wrong name is refused.
set constraints all immediate;   -- run the deferred insert checks now, so the table can be altered
alter table public.places disable trigger places_zz_day_parts;
alter table public.events disable trigger events_zz_day_parts;
select throws_ok($$ update public.places set day_parts = array['brunch'] where id = pg_temp.id('P1') $$, '23514', null,
                 'a check keeps a place''s day parts to the five names');
select throws_ok($$ update public.places set day_parts_week = '{"0": ["brunch"]}' where id = pg_temp.id('P1') $$, '23514', null,
                 'and its week');
select throws_ok($$ update public.places set day_parts_week = '{"7": ["late"]}' where id = pg_temp.id('P1') $$, '23514', null,
                 'and the weekdays to 0 to 6');
select throws_ok($$ update public.events set day_parts = array['brunch'] $$, '23514', null,
                 'a check keeps an event''s day parts to the five names');
alter table public.places enable trigger places_zz_day_parts;
alter table public.events enable trigger events_zz_day_parts;

-- 9. No hours -------------------------------------------------------------------------------------
insert into t values ('nohours', pg_temp.place('Test No Hours Place', 'food', 'restaurant', null));
select is((select day_parts from public.places where id = (select id from t where name = 'nohours')),
          '{}'::text[], 'no hours: an empty list, not null');
select is((select day_parts_week from public.places where id = (select id from t where name = 'nohours')),
          '{}'::jsonb, 'no hours: an empty week, not null');
select is((select day_parts::text || ' ' || day_parts_week::text from public.places where id = pg_temp.id('P1')),
          '{} {}', 'no hours: the same for a place that was there before');
select is((select d.day_parts::text || ' ' || d.day_parts_week::text from private.day_parts_from_hours('"closed"', 'food', null) d),
          '{} {}', 'hours that are not a week at all give nothing, and no error');

-- 10. Settings ------------------------------------------------------------------------------------
select is((select d.day_parts from private.day_parts_from_hours(pg_temp.every_day('09:00-17:30'), 'culture', 'museum', 'nairobi') d),
          array['morning', 'afternoon'], 'settings: before a city row, Nairobi uses the global setting');
insert into public.app_config (scope, key, value)
values ('city:nairobi', 'explore.time', '{"place_min_minutes": 30, "event_default_minutes": 60,
         "day_parts": {"morning": {"from": "06:00", "to": "12:00"}, "afternoon": {"from": "12:00", "to": "16:00"},
                       "sundowner": {"from": "16:00", "to": "19:00"}, "evening": {"from": "19:00", "to": "23:00"},
                       "late": {"from": "23:00", "to": "05:00"}}}');
select is(private.explore_time('nairobi') ->> 'place_min_minutes', '30', 'settings: a city:<slug> row wins over global');
select is(private.explore_time() ->> 'place_min_minutes', '60', 'settings: the global row is unchanged');
select is(private.explore_time('nairobi') ->> 'day_start', '05:00', 'settings: what the city row does not name comes from global');
select is((select d.day_parts from private.day_parts_from_hours(pg_temp.every_day('09:00-17:30'), 'culture', 'museum', 'nairobi') d),
          array['morning', 'afternoon', 'sundowner'], 'settings: with the city''s bounds and 30 minutes the museum is sundowner too');
select is((select d.day_parts from private.day_parts_from_hours(pg_temp.every_day('09:00-17:30'), 'culture', 'museum') d),
          array['morning', 'afternoon'], 'settings: and with no city the global answer stands');
select is(private.day_parts_from_span('2026-12-12 16:00+03', '2026-12-12 17:00+03', 'Africa/Nairobi', 'nairobi'),
          array['sundowner'], 'settings: the city''s bounds move 16:00 to 17:00 from afternoon to sundowner');
select is(private.day_parts_from_span('2026-12-12 16:00+03', '2026-12-12 17:00+03', 'Africa/Nairobi'),
          array['afternoon'], 'settings: globally it is afternoon');
select throws_ok($$ update public.app_config set value = '{"day_parts": {"brunch": {"from": "10:00", "to": "12:00"}}}'
                     where scope = 'city:nairobi' and key = 'explore.time' $$, '23514', null,
                 'settings: a day part with another name is refused');
select throws_ok($$ update public.app_config set value = jsonb_set(value, '{day_start}', '"5am"')
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: a day start that is not a time is refused');
select throws_ok($$ update public.app_config set value = jsonb_set(value, '{place_min_minutes}', '0')
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: least minutes of 0 are refused');
select throws_ok($$ update public.app_config set value = jsonb_set(value, '{type_rules}', '[{"category": "food", "never": ["brunch"]}]')
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: a type rule that names another part is refused');

-- A row that names only some parts leaves the others in force (review round 1, finding 1).
-- The city row from above is put back at the end of this block.
update public.app_config set value = '{"day_parts": {"sundowner": {"from": "17:30", "to": "19:00"}}}'
 where scope = 'city:nairobi' and key = 'explore.time';
select is((select array_agg(w.part order by w.pos) from private.day_part_windows(private.explore_time('nairobi')) w),
          array['morning', 'afternoon', 'sundowner', 'evening', 'late'], 'one-part city row: all five parts stay in force');
select is((select w.lo || '-' || w.hi from private.day_part_windows(private.explore_time('nairobi')) w where w.part = 'sundowner'),
          '1050-1140', 'one-part city row: the named part takes the city''s bounds');
select is((select w.lo || '-' || w.hi from private.day_part_windows(private.explore_time('nairobi')) w where w.part = 'evening'),
          '1140-1380', 'one-part city row: the others come from global');
select ok((select d.day_parts from private.day_parts_from_hours(pg_temp.every_day('00:00-24:00'), 'food', null, 'nairobi') d)
          @> array['morning', 'afternoon', 'evening'], 'one-part city row: a place open all day still gets the other parts');
select is(private.day_parts_from_span('2026-12-12 09:00+03', '2026-12-12 12:00+03', 'Africa/Nairobi', 'nairobi'),
          array['morning'], 'one-part city row: a 09:00 to 12:00 event is morning');
update public.app_config set value = '{"day_parts": {}}' where scope = 'city:nairobi' and key = 'explore.time';
select is((select count(*) from private.day_part_windows(private.explore_time('nairobi'))), 5::bigint,
          'an empty day_parts in a city row leaves the five parts');
select is((select d.day_parts from private.day_parts_from_hours(pg_temp.every_day('09:00-17:30'), 'culture', 'museum', 'nairobi') d),
          array['morning', 'afternoon'], 'an empty day_parts in a city row changes no answer');
insert into public.app_config (scope, key, value)
values ('country:KE', 'explore.time', '{"day_parts": {"late": {"from": "22:00", "to": "05:00"}}}');
select is((select count(*) from private.day_part_windows(private.explore_time('nairobi'))), 5::bigint,
          'one-part country row: all five parts stay in force');
select is((select w.lo from private.day_part_windows(private.explore_time('nairobi')) w where w.part = 'late'),
          1320, 'one-part country row: the named part takes the country''s bounds');
delete from public.app_config where scope = 'country:KE' and key = 'explore.time';
select throws_ok($$ update public.app_config set value = value - 'day_parts'
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: a global row with no day parts is refused');
select throws_ok($$ update public.app_config set value = jsonb_set(value, '{day_parts}', '{"late": {"from": "23:00", "to": "05:00"}}')
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: a global row that names fewer than five day parts is refused');
select throws_ok($$ update public.app_config set value = jsonb_set(value, '{day_parts}', '{}')
                     where scope = 'global' and key = 'explore.time' $$, '23514', null,
                 'settings: a global row with empty day parts is refused');
update public.app_config set value = '{"place_min_minutes": 30, "event_default_minutes": 60,
         "day_parts": {"morning": {"from": "06:00", "to": "12:00"}, "afternoon": {"from": "12:00", "to": "16:00"},
                       "sundowner": {"from": "16:00", "to": "19:00"}, "evening": {"from": "19:00", "to": "23:00"},
                       "late": {"from": "23:00", "to": "05:00"}}}'
 where scope = 'city:nairobi' and key = 'explore.time';

-- 11. Refresh is idempotent -----------------------------------------------------------------------
-- The city row above changed the answer for rows written before it. The refresh writes those
-- rows, and a second run writes none.
select cmp_ok((private.day_parts_refresh('nairobi') ->> 'places')::int, '>=', 1, 'refresh: the first run rewrites the places the setting changed');
select is((select day_parts from public.places where id = (select id from t where name = 'museum')),
          array['morning', 'afternoon', 'sundowner'], 'refresh: the museum row now follows the city setting');
select is((select day_parts from public.events where id = (select id from t where name = 'evnoend')),
          array['evening'], 'refresh: and so does the event with no end (60 minutes in this city)');
select is(private.day_parts_refresh('nairobi'), '{"places": 0, "events": 0}'::jsonb, 'refresh is idempotent: a second run changes no row');
select is(private.day_parts_refresh(), '{"places": 0, "events": 0}'::jsonb, 'refresh is idempotent: nor does a run for every city');
select is(private.day_parts_refresh('no-such-city'), '{"places": 0, "events": 0}'::jsonb, 'refresh: a city that does not exist changes nothing');

-- 12. Rights --------------------------------------------------------------------------------------
select ok(has_function_privilege('service_role', 'private.day_parts_refresh(text)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.day_parts_from_hours(jsonb, text, text, text)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.day_parts_from_span(timestamptz, timestamptz, text, text)', 'EXECUTE'),
          'the service key runs the refresh and may work day parts out');
select ok(not has_function_privilege('authenticated', 'private.day_parts_refresh(text)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.day_parts_refresh(text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.day_parts_from_hours(jsonb, text, text, text)', 'EXECUTE'),
          'the app roles cannot');
select ok(not has_function_privilege('service_role', 'private.place_set_day_parts()', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.event_set_day_parts()', 'EXECUTE'),
          'the trigger functions are not callable');
select is(pg_temp.rows('anon', format('select day_parts, day_parts_week from public.places where id = %L', pg_temp.id('P1'))),
          1::bigint, 'signed-out visitors can read a live place''s day parts');
select is(pg_temp.try('service', format('update public.places set hours = %L where id = %L', '{"0": ["09:00-12:00"]}', pg_temp.id('P1'))),
          'ok', 'a write with the service key fires the trigger without rights on the helpers');
select is((select day_parts from public.places where id = pg_temp.id('P1')), array['morning'], 'and the day parts follow');
select is(pg_temp.try('service', 'select private.day_parts_refresh(''nairobi'')'), 'ok',
          'the service key can run the refresh from start to end (the nightly job)');
select is(pg_temp.try('service', 'select private.day_parts_from_span(now(), null, ''Africa/Nairobi'', ''nairobi'')'), 'ok',
          'and work out an event''s day parts');
select is(pg_temp.try('carol', 'select private.day_parts_refresh(''nairobi'')'), '42501', 'a signed-in user cannot run the refresh');

select * from finish();
rollback;
