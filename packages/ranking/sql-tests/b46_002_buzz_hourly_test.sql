-- B46 step 3: the hourly buzz job (wh_export.refresh_buzz_hourly). Made-up places, sources and accounts
-- only; everything is rolled back. Times are relative to the current hour, because the job refuses hours
-- in the future.
begin;
select * from no_plan();

create or replace function pg_temp.h0() returns timestamptz language sql stable as $$ select date_trunc('hour', now()) - interval '1 hour' $$;
create or replace function pg_temp.pid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
-- The ticket signal's local day (Nairobi). Observations are keyed by day, so "seen again" in step 4b only
-- means the same row when it is on the same day; the hour after midnight would otherwise split it in two.
create or replace function pg_temp.sday() returns date language sql stable as $$
  select ((date_trunc('hour', now()) - interval '3 hours') at time zone 'Africa/Nairobi')::date $$;
create or replace function pg_temp.snap() returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(to_jsonb(b) - 'computed_at' order by b.kind, b.id), '[]') from ranking.buzz b $$;

insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.pid('6001'), 'b46h_tix', 'site', 'Tickets (test)', 'b46h-tix', 'public_page'),
  (pg_temp.pid('6002'), 'b46h_press', 'feed', 'City guide (test)', 'b46h-press', 'public_page');
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.pid('6701'), 'Test Hourly Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}');
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status) values
  (pg_temp.pid('6801'), pg_temp.pid('6701'), 'Test Hourly Night', 'nightlife', now() + interval '2 days', now() + interval '54 hours', 'scheduled', 'live');

-- A ticket signal two hours before the run hour, and press mentions over the week.
select ranking.record_buzz(jsonb_build_array(jsonb_build_object(
  'kind', 'event', 'item_id', pg_temp.pid('6801'), 'source_id', pg_temp.pid('6001'), 'family', 'ticketing',
  'channel', 'ticket_signal', 'voice_key', 'few_left', 'ticket_signal', 'few_left', 'observed_at', pg_temp.h0() - interval '2 hours', 'day', pg_temp.sday())));
select ranking.record_buzz((select jsonb_agg(jsonb_build_object(
  'kind', 'place', 'item_id', pg_temp.pid('6701'), 'source_id', pg_temp.pid('6002'), 'family', 'press', 'channel', 'mention',
  'voice_key', md5('outlet' || n), 'observed_at', pg_temp.h0() - make_interval(hours => 3 + n * 7))) from generate_series(1, 12) n));

-- 1. Rights -------------------------------------------------------------------------------------------------
select ok(has_function_privilege('tonightly_warehouse', 'wh_export.refresh_buzz_hourly(timestamptz)', 'execute'),
  'the warehouse worker may run the hourly job');
select ok(not has_function_privilege('tonightly_warehouse', 'ranking.refresh_buzz(timestamptz)', 'execute'),
  'but not the rebuild itself');
select ok(not has_function_privilege('authenticated', 'wh_export.refresh_buzz_hourly(timestamptz)', 'execute')
      and not has_function_privilege('anon', 'wh_export.refresh_buzz_hourly(timestamptz)', 'execute'),
  'the app roles may not run it');
select ok(not has_table_privilege('tonightly_warehouse', 'ranking.buzz_runs', 'select'),
  'the warehouse role still reads nothing in ranking');

-- 2. A run --------------------------------------------------------------------------------------------------
select is((wh_export.refresh_buzz_hourly(pg_temp.h0() + interval '17 minutes') ->> 'hour')::timestamptz, pg_temp.h0(),
  'a run is pinned to the start of its hour');
select is((select label from ranking.buzz where kind = 'event' and id = pg_temp.pid('6801')), 'selling_fast',
  'the ticket signal shows as Selling fast after the run');
select is((select (by_family -> 'press' ->> 'mentions')::int from ranking.buzz where kind = 'place' and id = pg_temp.pid('6701')), 12,
  'the press mentions are counted from buzz_observations');
select is((select runs from ranking.buzz_runs where hour = pg_temp.h0()), 1, 'the run is logged once');

-- 3. Idempotent -------------------------------------------------------------------------------------------
create temp table b46h_first on commit drop as select pg_temp.snap() as s;
select is(wh_export.refresh_buzz_hourly(pg_temp.h0()) - 'runs', (select jsonb_build_object('hour', pg_temp.h0(), 'items', items, 'labels', labels, 'held', held)
                                                                   from ranking.buzz_runs where hour = pg_temp.h0()),
  'running the same hour again reports the same counts');
select is(pg_temp.snap(), (select s from b46h_first), 'and leaves exactly the same buzz rows');
select is((select runs from ranking.buzz_runs where hour = pg_temp.h0()), 2, 'the log says it ran twice');
select is((select count(*)::int from ranking.buzz_runs where hour = pg_temp.h0()), 1, 'with one row for the hour');

-- 4. Late and future runs ---------------------------------------------------------------------------------
select is(wh_export.refresh_buzz_hourly(pg_temp.h0() - interval '3 hours') ->> 'skipped', 'a newer hour has already run',
  'a late run for an older hour is skipped');
select is(pg_temp.snap(), (select s from b46h_first), 'so it never rolls the labels back');
select ok(not exists (select 1 from ranking.buzz_runs where hour = pg_temp.h0() - interval '3 hours'), 'and is not logged as a run');
select throws_like($$ select wh_export.refresh_buzz_hourly(now() + interval '2 hours') $$, '%is in the future%',
  'an hour in the future is refused');
select throws_like($$ select wh_export.refresh_buzz_hourly(null) $$, '%needs an hour%', 'a missing hour is refused');

-- 4b. Seen again after the hour: a retry gives the same rows (review fix 1) ---------------------------------
select ranking.record_buzz(jsonb_build_array(jsonb_build_object(
  'kind', 'event', 'item_id', pg_temp.pid('6801'), 'source_id', pg_temp.pid('6001'), 'family', 'ticketing',
  'channel', 'ticket_signal', 'voice_key', 'few_left', 'ticket_signal', 'few_left', 'observed_at', pg_temp.h0() + interval '20 minutes', 'day', pg_temp.sday())));
select ranking.record_buzz(jsonb_build_array(jsonb_build_object(
  'kind', 'place', 'item_id', pg_temp.pid('6701'), 'source_id', pg_temp.pid('6002'), 'family', 'press', 'channel', 'mention',
  'voice_key', md5('first-seen-after-the-hour'), 'observed_at', pg_temp.h0() + interval '25 minutes')));
select ok((select observed_at from ranking.buzz_observations where item_id = pg_temp.pid('6801') and channel = 'ticket_signal') > pg_temp.h0(),
  'the ticket signal was seen again after the start of the hour');
select is((select first_observed_at from ranking.buzz_observations where item_id = pg_temp.pid('6801') and channel = 'ticket_signal'),
  pg_temp.h0() - interval '2 hours', 'its first-seen time did not move');
select wh_export.refresh_buzz_hourly(pg_temp.h0());
select is((select label from ranking.buzz where kind = 'event' and id = pg_temp.pid('6801')), 'selling_fast',
  'a signal seen again after the hour still gives Selling fast when the hour is re-run');
-- Only the "last seen" times may differ (the signal was seen again); labels, scores and counts are the same.
create or replace function pg_temp.snap_core(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(x - 'newest_at' - 'ticket' order by x ->> 'kind', x ->> 'id'), '[]') from jsonb_array_elements(j) x $$;
select is(pg_temp.snap_core(pg_temp.snap()), pg_temp.snap_core((select s from b46h_first)),
  'and the hour re-run leaves the same labels, scores and counts (a signal first seen after the hour is not counted)');
select is((select count(*)::int from ranking.buzz_sources('event', pg_temp.pid('6801'))), 1, 'and the buzz sheet is not empty');

-- 4c. The run log is read through a function, not a table right ------------------------------------------
select ok(not has_table_privilege('service_role', 'ranking.buzz_runs', 'select'), 'the service key holds no right on buzz_runs');
select is((select runs from ranking.buzz_run_log(5) where hour = pg_temp.h0()), 3, 'ranking.buzz_run_log shows the hour and how often it ran');
select ok(not has_function_privilege('authenticated', 'ranking.buzz_run_log(integer)', 'execute'), 'the app roles cannot read the log');

-- 5. The next hour picks up new signals -------------------------------------------------------------------
update public.events set status = 'sold_out' where id = pg_temp.pid('6801');
select is((wh_export.refresh_buzz_hourly(pg_temp.h0() + interval '1 hour') ->> 'runs')::int, 1, 'the next hour runs');
select is((select label from ranking.buzz where kind = 'event' and id = pg_temp.pid('6801')), null,
  'a sold-out event loses Selling fast at the next run');

select * from finish();
rollback;
