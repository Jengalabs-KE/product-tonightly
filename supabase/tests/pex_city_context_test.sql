-- pex33: weather and daylight per city and hour. The table, its rights, its checks, the settings
-- row (off), the hourly schedule row, and that running the migration a second time changes nothing.
-- Made-up values only; everything is rolled back.
-- Run it with host psql from this folder (section 3 reads the migration with \ir, which the
-- pg_prove container of `supabase test db` cannot reach):
--   cd supabase/tests && PGOPTIONS="-c search_path=public,extensions" psql -X -q -t -A -v ON_ERROR_STOP=1 "$DB_URL" -f pex_city_context_test.sql
-- pgTAP must exist in the local database (create extension pgtap with schema extensions).
begin;
select * from no_plan();
\ir _fixtures.psql

-- 0. What the migration adds ------------------------------------------------------------------------
select has_table('public', 'city_context', 'city_context exists');
select col_is_pk('public', 'city_context', array['city_id', 'hour'], 'one row per city and hour');
select has_column('public', 'city_context', 'rain_chance_pct', 'rain chance');
select has_column('public', 'city_context', 'rain_mm', 'rain amount');
select has_column('public', 'city_context', 'expires_at', 'the source''s Expires');
select has_column('public', 'city_context', 'last_modified', 'the source''s Last-Modified');
select has_column('public', 'city_context', 'sunrise_at', 'sunrise');
select has_column('public', 'city_context', 'sunset_at', 'sunset');
select col_not_null('public', 'city_context', 'credit', 'the credit line is never empty');
select col_not_null('public', 'city_context', 'fetched_at', 'the fetch time is never empty');
select ok((select relrowsecurity from pg_class where oid = 'public.city_context'::regclass), 'row-level security is on');
select is((select value ->> 'enabled' from public.app_config where scope = 'global' and key = 'ranking.context'), 'false',
          'the ranking setting ships OFF');
select is((select (value ->> 'rain_mm')::numeric from public.app_config where scope = 'global' and key = 'ranking.context'), 0.5,
          'the default rain amount is 0.5 mm (the same as CONTEXT_DEFAULTS.rainMm in packages/ranking)');
select is((select enabled from public.job_schedules where name = 'weather_hourly'), true, 'the hourly wake-up exists (the job itself is off until the worker setting is on)');
select is((select kind from public.job_schedules where name = 'weather_hourly'), 'weather.hourly', '...and it runs weather.hourly');

-- 1. Rows and checks -----------------------------------------------------------------------------------
insert into public.city_context (city_id, hour, rain_chance_pct, rain_mm, temperature_c, wind_ms, symbol, fetched_at, expires_at, last_modified,
                                 sunrise_at, sunset_at, credit)
select c.id, '2026-12-05 12:00:00+00', 80, 2.4, 21.5, 3.2, 'lightrain', '2026-12-05 11:50:00+00', '2026-12-05 12:20:00+00',
       'Sat, 05 Dec 2026 11:45:00 GMT', '2026-12-05 03:17:00+00', '2026-12-05 15:29:00+00', 'Test credit line'
  from public.cities c where c.slug = 'nairobi';
select is((select count(*)::int from public.city_context), 1, 'a row is stored');

select is(pg_temp.try('service', $$ insert into public.city_context (city_id, hour, fetched_at, credit)
  select id, '2026-12-05 13:30:00+00', now(), 'x' from public.cities where slug = 'nairobi' $$), '23514', 'an hour that is not on the hour is refused');
select is(pg_temp.try('service', $$ insert into public.city_context (city_id, hour, fetched_at, credit)
  select id, '2026-12-05 13:00:00+00', now(), '' from public.cities where slug = 'nairobi' $$), '23514', 'an empty credit is refused');
select is(pg_temp.try('service', $$ insert into public.city_context (city_id, hour, rain_chance_pct, fetched_at, credit)
  select id, '2026-12-05 13:00:00+00', 101, now(), 'x' from public.cities where slug = 'nairobi' $$), '23514', 'a rain chance over 100 is refused');
select is(pg_temp.try('service', $$ insert into public.city_context (city_id, hour, rain_mm, fetched_at, credit)
  select id, '2026-12-05 13:00:00+00', -1, now(), 'x' from public.cities where slug = 'nairobi' $$), '23514', 'negative rain is refused');
select is(pg_temp.try('service', $$ insert into public.city_context (city_id, hour, fetched_at, credit)
  select id, '2026-12-05 12:00:00+00', now(), 'x' from public.cities where slug = 'nairobi' $$), '23505', 'the same city and hour twice is refused');

-- 2. Rights ----------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.city_context'), 1::bigint, 'signed out: the weather can be read');
select is(pg_temp.rows('carol', 'select 1 from public.city_context'), 1::bigint, 'signed in: the weather can be read');
select is(pg_temp.try('carol', $$ update public.city_context set rain_mm = 0 $$), '42501', 'a signed-in person cannot change it');
select is(pg_temp.try('carol', $$ delete from public.city_context $$), '42501', '...or delete it');
select is(pg_temp.try('anon', $$ delete from public.city_context $$), '42501', 'signed out cannot delete it either');
select is(pg_temp.try('carol', $$ insert into public.city_context (city_id, hour, fetched_at, credit)
  select id, '2026-12-05 14:00:00+00', now(), 'x' from public.cities where slug = 'nairobi' $$), '42501', '...or add to it');
select is(pg_temp.try('service', $$ update public.city_context set rain_mm = 1.0 $$), 'ok', 'the service role writes it');
select is(pg_temp.try('service', $$ delete from public.city_context where hour < '2000-01-01' $$), 'ok', '...and cleans it');

-- 3. Safe to run twice -------------------------------------------------------------------------------------
-- The migration file itself is run again, inside this transaction: no error, nothing changed. Before
-- it, the setting is moved by hand, so we can see a second run does not put it back.
select is((select count(*)::int from public.app_config where scope = 'global' and key = 'ranking.context'), 1, 'one ranking.context row before');
select is((select count(*)::int from public.job_schedules where name = 'weather_hourly'), 1, 'one schedule row before');
update public.app_config set value = jsonb_set(value, '{enabled}', 'true'), note = 'changed by the test' where scope = 'global' and key = 'ranking.context';
update public.job_schedules set enabled = false where name = 'weather_hourly';
\ir ../migrations/20261208120000_pex_33_city_context.sql
select is((select value ->> 'enabled' from public.app_config where scope = 'global' and key = 'ranking.context'), 'true',
          'a second run leaves an existing setting as it was (it neither resets nor overwrites it)');
select is((select note from public.app_config where scope = 'global' and key = 'ranking.context'), 'changed by the test', '...and its note');
select is((select enabled from public.job_schedules where name = 'weather_hourly'), false, '...and an existing schedule row');
select is((select count(*)::int from public.app_config where scope = 'global' and key = 'ranking.context'), 1, 'still one ranking.context row');
select is((select count(*)::int from public.job_schedules where name = 'weather_hourly'), 1, 'still one schedule row');
select is((select count(*)::int from public.city_context), 1, 'the stored row is untouched');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'city_context'), 1, 'still one policy');

-- 4. A city that goes takes its weather with it ---------------------------------------------------------------
insert into public.cities (id, slug, name, country, time_zone, currency)
  values ('00000000-0000-4000-8000-000000033c01', 'test-city', 'Test City', 'KE', 'Africa/Nairobi', 'KES');
insert into public.city_context (city_id, hour, fetched_at, credit) values ('00000000-0000-4000-8000-000000033c01', '2026-12-05 12:00:00+00', now(), 'x');
select lives_ok($$ delete from public.cities where id = '00000000-0000-4000-8000-000000033c01' $$, 'a city can be deleted');
select is((select count(*)::int from public.city_context where city_id = '00000000-0000-4000-8000-000000033c01'), 0, '...and its weather goes with it');

select * from finish();
rollback;
