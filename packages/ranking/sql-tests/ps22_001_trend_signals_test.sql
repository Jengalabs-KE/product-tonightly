-- In-app trend signals (ps22): pitches and picks in ranking.trending_inputs, and the baseline and
-- categories the lift needs. Made-up city, people, places and Plans only; everything is rolled back.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

create or replace function pg_temp.h0() returns timestamptz language sql stable as $$ select date_trunc('hour', now()) - interval '1 hour' $$;
create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9400-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.inputs() returns jsonb language sql stable as $$ select ranking.trending_inputs(pg_temp.h0()) $$;
create or replace function pg_temp.counts(p_kind text, p_id uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(s, n), '{}') from (
    select x ->> 'signal' as s, sum((x ->> 'count')::int) as n
      from jsonb_array_elements(pg_temp.inputs() -> 'observations') x
     where x ->> 'kind' = p_kind and (x ->> 'id')::uuid = p_id group by 1) t $$;
create or replace function pg_temp.n(p_kind text, p_id uuid, p_signal text) returns int language sql stable as $$
  select coalesce((pg_temp.counts(p_kind, p_id) ->> p_signal)::int, 0) $$;

insert into public.cities (id, slug, name, country, time_zone, currency)
values (pg_temp.tid('1'), 'ps22-test', 'Test Signal City', 'KE', 'Africa/Nairobi', 'KES');
-- Seven made-up people with a normal trust score, and one (107) with a low one.
insert into auth.users (id, email) select pg_temp.tid((100 + n)::text), 'ps22-' || n || '@example.test' from generate_series(1, 7) n;
insert into public.users (id, handle, first_name, city_id)
select pg_temp.tid((100 + n)::text), 'ps22_' || n, 'Test ' || n, pg_temp.tid('1') from generate_series(1, 7) n;
update public.users set trust_score = 0.05 where id = pg_temp.tid('107');

insert into public.places (id, name, category, location, listing_status, source_ids, city_id) values
  (pg_temp.tid('21'), 'Test Pitch Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('22'), 'Test Pick Grill', 'food', extensions.st_setsrid(extensions.st_makepoint(36.81, -1.27), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('23'), 'Test Other Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1'));

-- Plans 41 to 47, organised by 101, each with one pitch for the bar (21).
insert into public.plans (id, organiser_id, title, status, plan_date)
select pg_temp.tid((40 + n)::text), pg_temp.tid('101'), 'Test pitch plan ' || n, 'voting', current_date + 2 from generate_series(1, 7) n;

-- 1. Pitches ----------------------------------------------------------------------------------------------
insert into public.pitches (id, plan_id, place_id, pitched_by, by_tilly, source, status, created_at) values
  -- Three people pitch it (one pitch was later replaced: it was still pitched).
  (pg_temp.tid('51'), pg_temp.tid('41'), pg_temp.tid('21'), pg_temp.tid('102'), false, 'search', 'active', pg_temp.h0() - interval '3 hours'),
  (pg_temp.tid('52'), pg_temp.tid('42'), pg_temp.tid('21'), pg_temp.tid('103'), false, 'search', 'active', pg_temp.h0() - interval '3 hours'),
  (pg_temp.tid('53'), pg_temp.tid('43'), pg_temp.tid('21'), pg_temp.tid('104'), false, 'search', 'replaced', pg_temp.h0() - interval '3 hours'),
  -- Tilly's pitch, a withdrawn pitch, a low-trust pitcher and a pitch whose pitcher is gone: none count.
  (pg_temp.tid('54'), pg_temp.tid('44'), pg_temp.tid('21'), pg_temp.tid('105'), true, 'tilly', 'active', pg_temp.h0() - interval '3 hours'),
  (pg_temp.tid('55'), pg_temp.tid('45'), pg_temp.tid('21'), pg_temp.tid('106'), false, 'search', 'withdrawn', pg_temp.h0() - interval '3 hours'),
  (pg_temp.tid('56'), pg_temp.tid('46'), pg_temp.tid('21'), pg_temp.tid('107'), false, 'search', 'active', pg_temp.h0() - interval '3 hours'),
  -- The same person again, the same day, in another Plan: once a day.
  (pg_temp.tid('57'), pg_temp.tid('47'), pg_temp.tid('21'), pg_temp.tid('102'), false, 'search', 'active', pg_temp.h0() - interval '2 hours');
insert into public.pitches (id, plan_id, place_id, pitched_by, by_tilly, source, status, created_at)
values (pg_temp.tid('58'), pg_temp.tid('44'), pg_temp.tid('23'), null, false, 'search', 'active', pg_temp.h0() - interval '3 hours');

select is(pg_temp.n('place', pg_temp.tid('21'), 'pitch'), 3,
  'three people pitched the bar: Tilly, withdrawn, low-trust and repeat-same-day pitches are left out');
select is(pg_temp.n('place', pg_temp.tid('23'), 'pitch'), 0, 'a pitch whose pitcher is gone does not count');
select is(pg_temp.n('place', pg_temp.tid('21'), 'pick'), 0, 'no result picked the bar, so no pick');

-- 2. Picks -----------------------------------------------------------------------------------------------
-- Plan 61 (organiser 101) locks twice on the grill: one pick.
-- Plan 62 (organiser 102) picks the grill, then re-locks on the cafe: only the latest result counts.
-- Plan 63 (organiser 103) picks the grill and is then cancelled: no pick.
insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.tid('61'), pg_temp.tid('101'), 'Test pick plan 1', 'voting', current_date + 2),
  (pg_temp.tid('62'), pg_temp.tid('102'), 'Test pick plan 2', 'voting', current_date + 2),
  (pg_temp.tid('63'), pg_temp.tid('103'), 'Test pick plan 3', 'voting', current_date + 2);
insert into public.pitches (id, plan_id, place_id, pitched_by, created_at) values
  (pg_temp.tid('71'), pg_temp.tid('61'), pg_temp.tid('22'), pg_temp.tid('104'), pg_temp.h0() - interval '8 hours'),
  (pg_temp.tid('72'), pg_temp.tid('62'), pg_temp.tid('22'), pg_temp.tid('105'), pg_temp.h0() - interval '8 hours'),
  (pg_temp.tid('73'), pg_temp.tid('62'), pg_temp.tid('23'), pg_temp.tid('106'), pg_temp.h0() - interval '8 hours'),
  (pg_temp.tid('74'), pg_temp.tid('63'), pg_temp.tid('22'), pg_temp.tid('106'), pg_temp.h0() - interval '8 hours');
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at) values
  (pg_temp.tid('61'), pg_temp.tid('71'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '6 hours'),
  (pg_temp.tid('61'), pg_temp.tid('71'), 'organiser', 'test', 'test', pg_temp.h0() - interval '5 hours'),
  (pg_temp.tid('62'), pg_temp.tid('72'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '6 hours'),
  (pg_temp.tid('62'), pg_temp.tid('73'), 'organiser', 'test', 'test', pg_temp.h0() - interval '4 hours'),
  (pg_temp.tid('63'), pg_temp.tid('74'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '6 hours');
update public.plans set status = 'cancelled' where id = pg_temp.tid('63');

select is(pg_temp.n('place', pg_temp.tid('22'), 'pick'), 1,
  'the grill: one pick (a repeat result counts once, a replaced result and a cancelled Plan not at all)');
select is(pg_temp.n('place', pg_temp.tid('23'), 'pick'), 1, 'the cafe: the latest result of plan 2 picked it');
select is(pg_temp.n('place', pg_temp.tid('22'), 'pitch'), 3, 'the grill was pitched by three people');

-- A pick counts as the organiser: a low-trust organiser gives no pick.
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('64'), pg_temp.tid('107'), 'Test pick plan 4', 'voting', current_date + 2);
insert into public.pitches (id, plan_id, place_id, pitched_by, created_at)
values (pg_temp.tid('75'), pg_temp.tid('64'), pg_temp.tid('23'), pg_temp.tid('107'), pg_temp.h0() - interval '8 hours');
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at)
values (pg_temp.tid('64'), pg_temp.tid('75'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '4 hours');
select is(pg_temp.n('place', pg_temp.tid('23'), 'pick'), 1, 'a low-trust organiser adds no pick');

-- An expired Plan gives no pick either.
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('65'), pg_temp.tid('104'), 'Test pick plan 5', 'voting', current_date + 2);
insert into public.pitches (id, plan_id, place_id, pitched_by, created_at)
values (pg_temp.tid('76'), pg_temp.tid('65'), pg_temp.tid('23'), pg_temp.tid('104'), pg_temp.h0() - interval '8 hours');
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at)
values (pg_temp.tid('65'), pg_temp.tid('76'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '4 hours');
update public.plans set status = 'expired' where id = pg_temp.tid('65');
select is(pg_temp.n('place', pg_temp.tid('23'), 'pick'), 1, 'an expired Plan adds no pick');

-- One Plan where three people pitch the same place on three days is one Plan, below the 3 shown.
insert into public.places (id, name, category, location, listing_status, source_ids, city_id) values
  (pg_temp.tid('24'), 'Test One Plan Spot', 'food', extensions.st_setsrid(extensions.st_makepoint(36.83, -1.29), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1'));
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('81'), pg_temp.tid('101'), 'Test one plan', 'voting', current_date + 2);
insert into public.pitches (id, plan_id, place_id, pitched_by, status, created_at) values
  (pg_temp.tid('82'), pg_temp.tid('81'), pg_temp.tid('24'), pg_temp.tid('102'), 'replaced', pg_temp.h0() - interval '50 hours'),
  (pg_temp.tid('83'), pg_temp.tid('81'), pg_temp.tid('24'), pg_temp.tid('103'), 'replaced', pg_temp.h0() - interval '26 hours'),
  (pg_temp.tid('84'), pg_temp.tid('81'), pg_temp.tid('24'), pg_temp.tid('104'), 'active', pg_temp.h0() - interval '2 hours');
select is(pg_temp.n('place', pg_temp.tid('24'), 'pitch'), 1, 'three people on three days in one Plan are one pitch');

-- 3. Baseline and categories ---------------------------------------------------------------------------
-- A save and a pitch ten days ago are in the baseline, not in the window.
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('102'), pg_temp.tid('23'), pg_temp.h0() - interval '10 days');
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('48'), pg_temp.tid('101'), 'Test old plan', 'voting', current_date + 2);
insert into public.pitches (id, plan_id, place_id, pitched_by, created_at)
values (pg_temp.tid('59'), pg_temp.tid('48'), pg_temp.tid('21'), pg_temp.tid('105'), pg_temp.h0() - interval '10 days');

select is(pg_temp.inputs() -> 'baseline' -> ('place:' || pg_temp.tid('23')) -> 'save', '1'::jsonb, 'a save ten days ago is in the baseline');
select is(pg_temp.inputs() -> 'baseline' -> ('place:' || pg_temp.tid('21')) -> 'pitch', '1'::jsonb, 'and so is a pitch ten days ago');
select is(pg_temp.n('place', pg_temp.tid('23'), 'save'), 0, 'neither is in the window');
select is(pg_temp.n('place', pg_temp.tid('21'), 'pitch'), 3, 'the window still holds three pitches for the bar');
select is((pg_temp.inputs() ->> 'baselineDays')::int, 28, 'the baseline covers 28 days by default');
select is(pg_temp.inputs() -> 'categories' -> ('place:' || pg_temp.tid('21')),
  jsonb_build_object('cityId', pg_temp.tid('1'), 'category', 'drinks'), 'each item comes with its city and category');
-- A save older than window plus baseline counts nowhere.
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('103'), pg_temp.tid('23'), pg_temp.h0() - interval '40 days');
select is(pg_temp.inputs() -> 'baseline' -> ('place:' || pg_temp.tid('23')) -> 'save', '1'::jsonb, 'a save 40 days ago is outside the baseline');

-- Different Plans behind each item: the bar's three trusted pitchers are in three Plans, and the repeat
-- pitch by one of them is a fourth; Tilly's, withdrawn and low-trust pitches add none. One older Plan.
select is(pg_temp.inputs() -> 'plans' -> ('place:' || pg_temp.tid('21')), '{"recent": 4, "baseline": 1}'::jsonb,
  'Plans are counted once each, in the window and before it');

-- 4. Privacy and rights --------------------------------------------------------------------------------
select ok(not pg_temp.inputs()::text ~ '00000000-0000-4000-9400-0000000001',
  'counts only: no ID of a person leaves the function');
select ok(not pg_temp.inputs()::text ~ '00000000-0000-4000-9400-0000000000[4-8]',
  'and no ID of a Plan or a pitch');

select has_function_privilege('service_role', 'ranking.trending_inputs(timestamptz)', 'execute') as service_may \gset
select ok(:'service_may'::boolean
      and not has_function_privilege('authenticated', 'ranking.trending_inputs(timestamptz)', 'execute')
      and not has_function_privilege('anon', 'ranking.trending_inputs(timestamptz)', 'execute'),
  'the rights are as before: the service key only');
select is((select prosecdef from pg_proc where oid = 'ranking.trending_inputs(timestamptz)'::regprocedure), true,
  'still security definer');

select * from finish();
rollback;
