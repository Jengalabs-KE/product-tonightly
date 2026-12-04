-- Trending now (pltrend), review round 1, findings 4 and 7: RSVPs on a pitch with an event and a place,
-- and how many different people stand behind an item. Made-up city, people, places and events only;
-- everything is rolled back.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

create or replace function pg_temp.h0() returns timestamptz language sql stable as $$ select date_trunc('hour', now()) - interval '1 hour' $$;
create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9300-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.inputs() returns jsonb language sql stable as $$ select ranking.trending_inputs(pg_temp.h0()) $$;
create or replace function pg_temp.counts(p_kind text, p_id uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(s, n), '{}') from (
    select x ->> 'signal' as s, sum((x ->> 'count')::int) as n
      from jsonb_array_elements(pg_temp.inputs() -> 'observations') x
     where x ->> 'kind' = p_kind and (x ->> 'id')::uuid = p_id group by 1) t $$;
create or replace function pg_temp.people(p_kind text, p_id uuid) returns int language sql stable as $$
  select (pg_temp.inputs() -> 'people' ->> (p_kind || ':' || p_id))::int $$;

insert into public.cities (id, slug, name, country, time_zone, currency)
values (pg_temp.tid('1'), 'pltrend3-test', 'Test People City', 'KE', 'Africa/Nairobi', 'KES');
insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.tid('11'), 'pltrend3_press', 'feed', 'City guide (test 3)', 'pltrend3-press', 'public_page'),
  (pg_temp.tid('12'), 'pltrend3_tix', 'site', 'Tickets (test 3)', 'pltrend3-tix', 'public_page');
-- Six made-up people with a normal trust score, and one with a low one.
insert into auth.users (id, email) select pg_temp.tid((100 + n)::text), 'pltrend3-' || n || '@example.test' from generate_series(1, 7) n;
insert into public.users (id, handle, first_name, city_id)
select pg_temp.tid((100 + n)::text), 'pltrend3_' || n, 'Test ' || n, pg_temp.tid('1') from generate_series(1, 7) n;
update public.users set trust_score = 0.05 where id = pg_temp.tid('107');
insert into pseudo.pseudonym_keys (user_id, pseudo_id)
select pg_temp.tid((100 + n)::text), pg_temp.tid((200 + n)::text) from generate_series(1, 7) n;

insert into public.places (id, name, category, location, listing_status, source_ids, city_id) values
  (pg_temp.tid('21'), 'Test Venue Hall', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('22'), 'Test Own Link Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.81, -1.27), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('23'), 'Test Three Friends Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1'));
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status, city_id, first_seen) values
  (pg_temp.tid('31'), pg_temp.tid('21'), 'Test Hall Night', 'nightlife', now() + interval '2 days', now() + interval '54 hours', 'scheduled', 'live', pg_temp.tid('1'), now() - interval '20 hours');

-- 1. Finding 4: RSVPs count for the pitch's one target ------------------------------------------------------
-- A pitch names an event or a place, never both (pitches_one_target, B08), so kind and ID cannot
-- disagree today. The function now uses the same order for both all the same.
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('41'), pg_temp.tid('101'), 'Test people plan', 'voting', current_date + 2);
insert into public.plan_members (plan_id, user_id, role, state)
select pg_temp.tid('41'), pg_temp.tid((100 + n)::text), 'member', 'in' from generate_series(2, 4) n
on conflict do nothing;
select throws_ok($$ insert into public.pitches (plan_id, event_id, place_id, pitched_by)
  values ('00000000-0000-4000-9300-000000000041', '00000000-0000-4000-9300-000000000031', '00000000-0000-4000-9300-000000000021', '00000000-0000-4000-9300-000000000101') $$,
  '23514', null, 'a pitch cannot name an event and a place at once');
insert into public.pitches (id, plan_id, event_id, pitched_by)
values (pg_temp.tid('42'), pg_temp.tid('41'), pg_temp.tid('31'), pg_temp.tid('101'));
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at)
values (pg_temp.tid('41'), pg_temp.tid('42'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '4 hours');

select cmp_ok((pg_temp.counts('event', pg_temp.tid('31')) ->> 'rsvp')::int, '>=', 3,
  'a pitch for an event at a place: the RSVPs count for the event');
select is((pg_temp.counts('event', pg_temp.tid('31')) ->> 'rsvp')::int,
  (select count(*)::int from public.plan_members where plan_id = pg_temp.tid('41') and state = 'in'),
  'one RSVP per person in on the Plan');
select is(pg_temp.counts('place', pg_temp.tid('21')), '{}'::jsonb, 'and not for the place (never both)');
select is((select count(*)::int from jsonb_array_elements(pg_temp.inputs() -> 'observations') x
            where x ->> 'signal' = 'rsvp' and x ->> 'cityId' is null and (x ->> 'id')::uuid in (pg_temp.tid('31'), pg_temp.tid('21'))), 0,
  'no RSVP row is left without a city (kind and ID agree)');

-- A pitch for a place alone still counts for the place.
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('43'), pg_temp.tid('101'), 'Test people plan 2', 'voting', current_date + 2);
insert into public.plan_members (plan_id, user_id, role, state)
select pg_temp.tid('43'), pg_temp.tid((100 + n)::text), 'member', 'in' from generate_series(2, 4) n
on conflict do nothing;
insert into public.pitches (id, plan_id, place_id, pitched_by) values (pg_temp.tid('44'), pg_temp.tid('43'), pg_temp.tid('23'), pg_temp.tid('101'));
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at)
values (pg_temp.tid('43'), pg_temp.tid('44'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '4 hours');
select is((pg_temp.counts('place', pg_temp.tid('23')) ->> 'rsvp')::int,
  (select count(*)::int from public.plan_members where plan_id = pg_temp.tid('43') and state = 'in'),
  'a pitch for a place alone: the RSVPs count for the place');

-- 2. Finding 7: how many different people stand behind an item ---------------------------------------------
select is((pg_temp.inputs() ->> 'minPeople')::int, 3, 'an item needs three different people or sources by default');

-- One account saves its own bar and taps its link on five days: six counts, two signals, one person.
insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, properties)
select pg_temp.tid('201'), 'outbound_link_tapped', pg_temp.h0() - make_interval(hours => 24 * n + 1), pg_temp.tid('22'), '{"kind":"menu"}'
  from generate_series(0, 4) n;
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('101'), pg_temp.tid('22'), pg_temp.h0() - interval '2 hours');
-- The low-trust account joins in: it is not a person who counts.
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('107'), pg_temp.tid('22'), pg_temp.h0() - interval '2 hours');

select is(pg_temp.counts('place', pg_temp.tid('22')), '{"save": 1, "link_out": 5}'::jsonb,
  'one account alone: six counts over two signals (enough to pass the count rules)');
select is(pg_temp.people('place', pg_temp.tid('22')), 1, 'but it is one person, however often they act; a low-trust account adds nobody');

-- A second and a third person save it: now three people stand behind it.
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('102'), pg_temp.tid('22'), pg_temp.h0() - interval '3 hours');
select is(pg_temp.people('place', pg_temp.tid('22')), 2, 'a second person makes two');
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('103'), pg_temp.tid('22'), pg_temp.h0() - interval '3 hours');
select is(pg_temp.people('place', pg_temp.tid('22')), 3, 'a third person makes three');

-- The event: the people in on the Plan, plus outside voices and listing sources.
select is(pg_temp.people('event', pg_temp.tid('31')),
  (select count(*)::int from public.plan_members where plan_id = pg_temp.tid('41') and state = 'in'),
  'the event: each person in on the Plan once');
insert into public.event_sources (event_id, source_id, url, first_seen) values
  (pg_temp.tid('31'), pg_temp.tid('11'), 'https://guide.example.test/hall', pg_temp.h0() - interval '20 hours'),
  (pg_temp.tid('31'), pg_temp.tid('12'), 'https://tickets.example.test/hall', pg_temp.h0() - interval '10 hours');
select ranking.record_buzz((select jsonb_agg(jsonb_build_object(
  'kind', 'event', 'item_id', pg_temp.tid('31'), 'source_id', pg_temp.tid('11'), 'family', 'press', 'channel', 'mention',
  'voice_key', md5('pltrend3' || n), 'observed_at', pg_temp.h0() - make_interval(hours => n))) from generate_series(1, 4) n));
select is(pg_temp.people('event', pg_temp.tid('31')),
  (select count(*)::int from public.plan_members where plan_id = pg_temp.tid('41') and state = 'in') + 4 + 2,
  'plus four outside voices and two listing sources');

select is(pg_temp.people('place', pg_temp.tid('21')), null, 'an item with no counts has no people line');
select ok(not (pg_temp.inputs() -> 'people')::text ~ '00000000-0000-4000-9300-0000000001',
  'counts only: no ID of a person leaves the function');

-- The setting can be changed in app_config, and a broken value falls back to three.
update public.app_config set value = value || '{"min_people": 5}' where scope = 'global' and key = 'ranking.trending_now';
select is((pg_temp.inputs() ->> 'minPeople')::int, 5, 'min_people in app_config changes the rule');
update public.app_config set value = value || '{"min_people": "lots"}' where scope = 'global' and key = 'ranking.trending_now';
select is((pg_temp.inputs() ->> 'minPeople')::int, 3, 'a value that is not a number falls back to three');
update public.app_config set value = value || '{"min_people": 0}' where scope = 'global' and key = 'ranking.trending_now';
select is((pg_temp.inputs() ->> 'minPeople')::int, 1, 'and it is never below one');

select has_function_privilege('service_role', 'ranking.trending_inputs(timestamptz)', 'execute') as service_may \gset
select ok(:'service_may'::boolean
      and not has_function_privilege('authenticated', 'ranking.trending_inputs(timestamptz)', 'execute')
      and not has_function_privilege('anon', 'ranking.trending_inputs(timestamptz)', 'execute'),
  'the rights are as before: the service key only');

select * from finish();
rollback;
