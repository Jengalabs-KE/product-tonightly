-- Trending now (pltrend): the job's inputs, storing a run, the admin queue, one-tap publish and the feed.
-- Made-up city, people, places, events and sources only; everything is rolled back. Times are relative
-- to the current hour, because the store refuses hours in the future.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

create or replace function pg_temp.h0() returns timestamptz language sql stable as $$ select date_trunc('hour', now()) - interval '1 hour' $$;
create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9000-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.inputs() returns jsonb language sql stable as $$ select ranking.trending_inputs(pg_temp.h0()) $$;
-- The observations for one of our items, summed per signal.
create or replace function pg_temp.counts(p_kind text, p_id uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(s, n), '{}') from (
    select x ->> 'signal' as s, sum((x ->> 'count')::int) as n
      from jsonb_array_elements(pg_temp.inputs() -> 'observations') x
     where x ->> 'kind' = p_kind and (x ->> 'id')::uuid = p_id group by 1) t $$;
-- What the job would send after scoring: a list row and a queue row per item, in the order given.
create or replace function pg_temp.store(hour timestamptz, items jsonb) returns jsonb language sql as $$
  select ranking.store_trending(hour,
    (select coalesce(jsonb_agg(jsonb_build_object('kind', i ->> 'kind', 'id', i ->> 'id', 'cityId', pg_temp.tid('1'),
              'rank', n, 'score', (i ->> 'score')::real, 'reasons', '[{"signal":"save","count":6}]'::jsonb,
              'total', 6, 'last24h', 6, 'isNew', false) order by n), '[]')
       from jsonb_array_elements(items) with ordinality as t(i, n)),
    (select coalesce(jsonb_agg(jsonb_build_object('kind', i ->> 'kind', 'id', i ->> 'id', 'why', 'entered',
              'reasonText', 'New on the list at #' || n || ' · 6 saves') order by n), '[]')
       from jsonb_array_elements(items) with ordinality as t(i, n))) $$;
create or replace function pg_temp.feed(p_kind text) returns uuid[] language sql stable as $$
  select coalesce(array_agg(f.id order by f.rank), '{}') from ranking.trending_feed(pg_temp.tid('1'), p_kind, 20) f $$;

insert into public.cities (id, slug, name, country, time_zone, currency)
values (pg_temp.tid('1'), 'pltrend-test', 'Test Trend City', 'KE', 'Africa/Nairobi', 'KES');
insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.tid('11'), 'pltrend_press', 'feed', 'City guide (test)', 'pltrend-press', 'public_page'),
  (pg_temp.tid('12'), 'pltrend_tix', 'site', 'Tickets (test)', 'pltrend-tix', 'public_page'),
  (pg_temp.tid('13'), 'pltrend_list', 'site', 'Listings (test)', 'pltrend-list', 'public_page');
-- Twelve made-up people with a normal trust score, and one with a low one.
insert into auth.users (id, email) select pg_temp.tid((100 + n)::text), 'pltrend' || n || '@example.test' from generate_series(1, 13) n;
insert into public.users (id, handle, first_name, city_id)
select pg_temp.tid((100 + n)::text), 'pltrend_' || n, 'Test ' || n, pg_temp.tid('1') from generate_series(1, 13) n;
update public.users set trust_score = 0.05 where id = pg_temp.tid('113');
insert into pseudo.pseudonym_keys (user_id, pseudo_id)
select pg_temp.tid((100 + n)::text), pg_temp.tid((200 + n)::text) from generate_series(1, 13) n;

insert into public.places (id, name, category, location, listing_status, source_ids, city_id) values
  (pg_temp.tid('21'), 'Test Trend Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('22'), 'Test Old News Grill', 'food', extensions.st_setsrid(extensions.st_makepoint(36.81, -1.27), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')),
  (pg_temp.tid('23'), 'Test Low Trust Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1'));
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status, city_id, first_seen) values
  (pg_temp.tid('31'), pg_temp.tid('21'), 'Test New Night', 'nightlife', now() + interval '2 days', now() + interval '54 hours', 'scheduled', 'live', pg_temp.tid('1'), now() - interval '20 hours'),
  (pg_temp.tid('32'), pg_temp.tid('21'), 'Test Cancelled Night', 'nightlife', now() + interval '2 days', now() + interval '54 hours', 'cancelled', 'live', pg_temp.tid('1'), now() - interval '20 hours'),
  (pg_temp.tid('33'), pg_temp.tid('21'), 'Test Last Week Night', 'nightlife', now() - interval '3 days', now() - interval '70 hours', 'scheduled', 'live', pg_temp.tid('1'), now() - interval '6 days');

-- 1. Rights ---------------------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'ranking.trending_feed(uuid, text, integer)', 'execute')
      and not has_function_privilege('anon', 'ranking.trending_feed(uuid, text, integer)', 'execute'),
  'the app roles cannot call the feed (the API does, with the service key)');
select ok(has_function_privilege('service_role', 'ranking.trending_inputs(timestamptz)', 'execute')
      and has_function_privilege('service_role', 'ranking.store_trending(timestamptz, jsonb, jsonb)', 'execute'),
  'the service key may run the hourly job');
select ok(not has_function_privilege('service_role', 'ranking.trending_live(text, uuid, timestamptz)', 'execute'),
  'but not its internal pieces');
select ok(not has_function_privilege('authenticated', 'private.admin_trending_decide(uuid, uuid, text, text)', 'execute'),
  'a signed-in person cannot publish');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'ranking' and c.relname like 'trending_%' and c.relkind = 'r' and c.relrowsecurity), 3,
  'the three trending tables have row-level security on');

-- 2. Cold start -------------------------------------------------------------------------------------------
select is(pg_temp.counts('place', pg_temp.tid('21')), '{}'::jsonb, 'cold start: no counts for an item nobody touched');
select lives_ok($$ select ranking.store_trending(pg_temp.h0() - interval '5 hours', '[]', '[]') $$, 'a run with no activity stores');
select is(pg_temp.feed('place'), '{}'::uuid[], 'cold start: the place feed is empty');
select is(pg_temp.feed('event'), '{}'::uuid[], 'cold start: the event feed is empty');
select is((select count(*)::int from ranking.trending_entries where city_id = pg_temp.tid('1')), 0, 'cold start: nothing queued');

-- 3. Signals ---------------------------------------------------------------------------------------------
-- Six people saved the bar in the last hours; four tapped its menu; the low-trust person saved it too.
insert into public.saves (user_id, place_id, created_at)
select pg_temp.tid((100 + n)::text), pg_temp.tid('21'), pg_temp.h0() - make_interval(hours => n) from generate_series(1, 6) n;
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('113'), pg_temp.tid('21'), pg_temp.h0() - interval '1 hour');
insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, properties)
select pg_temp.tid((200 + n)::text), 'outbound_link_tapped', pg_temp.h0() - make_interval(hours => n), pg_temp.tid('21'), '{"kind":"menu"}'
  from generate_series(1, 4) n;
-- The same person tapping three times in a day counts once.
insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, properties)
select pg_temp.tid('201'), 'outbound_link_tapped', pg_temp.h0() - make_interval(mins => 10 * n), pg_temp.tid('21'), '{"kind":"menu"}'
  from generate_series(1, 3) n;
-- The grill: the same activity, six days ago.
insert into public.saves (user_id, place_id, created_at)
select pg_temp.tid((100 + n)::text), pg_temp.tid('22'), pg_temp.h0() - interval '6 days' - make_interval(hours => n) from generate_series(1, 6) n;
-- Signals older than the window and in the future are left out.
insert into public.saves (user_id, place_id, created_at) values
  (pg_temp.tid('107'), pg_temp.tid('22'), pg_temp.h0() - interval '9 days'),
  (pg_temp.tid('108'), pg_temp.tid('22'), pg_temp.h0() + interval '30 minutes');
-- The low-trust person saves the cafe.
insert into public.saves (user_id, place_id, created_at) values (pg_temp.tid('113'), pg_temp.tid('23'), pg_temp.h0() - interval '2 hours');

-- The new night: three listing sources found it; outside mentions by five people, plus a suspect, a
-- self and a paid post that never count.
insert into public.event_sources (event_id, source_id, url, first_seen) values
  (pg_temp.tid('31'), pg_temp.tid('11'), 'https://guide.example.test/night', pg_temp.h0() - interval '20 hours'),
  (pg_temp.tid('31'), pg_temp.tid('12'), 'https://tickets.example.test/night', pg_temp.h0() - interval '10 hours'),
  (pg_temp.tid('31'), pg_temp.tid('13'), 'https://list.example.test/night', pg_temp.h0() - interval '3 hours'),
  (pg_temp.tid('32'), pg_temp.tid('13'), 'https://list.example.test/cancelled', pg_temp.h0() - interval '3 hours');
select ranking.record_buzz((select jsonb_agg(jsonb_build_object(
  'kind', 'event', 'item_id', pg_temp.tid('31'), 'source_id', pg_temp.tid('11'), 'family', 'press', 'channel', 'mention',
  'voice_key', md5('pltrend' || n), 'observed_at', pg_temp.h0() - make_interval(hours => n))) from generate_series(1, 5) n));
select ranking.record_buzz(jsonb_build_array(
  jsonb_build_object('kind', 'event', 'item_id', pg_temp.tid('31'), 'source_id', pg_temp.tid('11'), 'family', 'press', 'channel', 'mention',
    'voice_key', md5('pltrend-bot'), 'voices', 40, 'suspect', true, 'observed_at', pg_temp.h0() - interval '2 hours'),
  jsonb_build_object('kind', 'event', 'item_id', pg_temp.tid('31'), 'source_id', pg_temp.tid('11'), 'family', 'press', 'channel', 'mention',
    'voice_key', md5('pltrend-self'), 'is_self', true, 'observed_at', pg_temp.h0() - interval '2 hours'),
  jsonb_build_object('kind', 'event', 'item_id', pg_temp.tid('31'), 'source_id', pg_temp.tid('11'), 'family', 'press', 'channel', 'mention',
    'voice_key', md5('pltrend-paid'), 'is_paid', true, 'observed_at', pg_temp.h0() - interval '2 hours')));
-- The cancelled night and last week's night get saves too.
insert into public.saves (user_id, event_id, created_at)
select pg_temp.tid((100 + n)::text), e, pg_temp.h0() - interval '1 hour'
  from generate_series(1, 6) n, unnest(array[pg_temp.tid('32'), pg_temp.tid('33')]) e;
-- Six people are "in" on a Plan that picked the new night.
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.tid('41'), pg_temp.tid('101'), 'Test trend plan', 'voting', current_date + 2);
insert into public.plan_members (plan_id, user_id, role, state)
select pg_temp.tid('41'), pg_temp.tid((100 + n)::text), 'member', 'in' from generate_series(2, 6) n
on conflict do nothing;
insert into public.pitches (id, plan_id, event_id, pitched_by) values (pg_temp.tid('42'), pg_temp.tid('41'), pg_temp.tid('31'), pg_temp.tid('101'));
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version, created_at)
values (pg_temp.tid('41'), pg_temp.tid('42'), 'all_voted', 'test', 'test', pg_temp.h0() - interval '4 hours');

select is(pg_temp.counts('place', pg_temp.tid('21')), '{"save": 6, "link_out": 4}'::jsonb,
  'the bar: six saves and four link-out taps (one per person a day; the low-trust save is left out)');
select is(pg_temp.counts('place', pg_temp.tid('22')), '{"save": 6}'::jsonb,
  'the grill: six saves inside the window; one too old and one in the future are left out');
select is(pg_temp.counts('place', pg_temp.tid('23')), '{}'::jsonb, 'a low-trust person alone gives no counts');
-- ps22: the Plan's pick also counts (one, as the organiser); its pitch was made after the run hour.
select is((pg_temp.counts('event', pg_temp.tid('31')) ->> 'pick')::int, 1, 'the Plan that picked the new night gives one pick');
select is(pg_temp.counts('event', pg_temp.tid('31')) - 'rsvp' - 'pick', '{"buzz_mention": 5, "new_source": 3}'::jsonb,
  'the new night: five outside people and three new listing sources; suspect, self and paid posts never count');
select is((pg_temp.counts('event', pg_temp.tid('31')) ->> 'rsvp')::int,
  (select count(*)::int from public.plan_members where plan_id = pg_temp.tid('41') and state = 'in'),
  'and one RSVP per person in on the Plan that picked it');
select is(pg_temp.counts('event', pg_temp.tid('32')), '{}'::jsonb, 'a cancelled event never trends');
select is(pg_temp.counts('event', pg_temp.tid('33')), '{}'::jsonb, 'an event that is over never trends');
select is((select (pg_temp.inputs() -> 'events' -> pg_temp.tid('31')::text ->> 'firstSeenAt')::timestamptz),
  pg_temp.h0() - interval '20 hours', 'the event facts carry when discovery first found it');
select is(pg_temp.inputs() -> 'autoPublishScore', 'null'::jsonb, 'auto-publish is off by default');

-- 4. Storing a run: the lists and the queue ----------------------------------------------------------------
select is((pg_temp.store(pg_temp.h0(), jsonb_build_array(
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('21'), 'score', 20),
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('22'), 'score', 4),
            jsonb_build_object('kind', 'event', 'id', pg_temp.tid('31'), 'score', 30),
            jsonb_build_object('kind', 'event', 'id', pg_temp.tid('32'), 'score', 50))) - 'runs'),
  jsonb_build_object('hour', pg_temp.h0(), 'items', 3, 'queued', 3, 'published', 0, 'ended', 0),
  'a run keeps three items (the cancelled night is dropped) and queues them');
select is((select array_agg(why || ':' || status order by kind, rank) from ranking.trending_entries where city_id = pg_temp.tid('1')),
  array['entered:waiting', 'entered:waiting', 'entered:waiting'], 'they wait in the queue with their reasons');
select is((select reason_text from ranking.trending_entries where item_id = pg_temp.tid('21')), 'New on the list at #1 · 6 saves',
  'the reason is in plain words');
select is(pg_temp.feed('place'), '{}'::uuid[], 'nothing shows before a person publishes it');
select is((select count(*)::int from ranking.trending_queue('waiting', pg_temp.tid('1'), 100)), 3, 'staff see the three waiting items');
select is((select title from ranking.trending_queue('waiting', pg_temp.tid('1'), 100) where item_id = pg_temp.tid('31')), 'Test New Night',
  'with the listing''s name');

-- 5. Repeat, late and future runs ---------------------------------------------------------------------------
select is((pg_temp.store(pg_temp.h0(), jsonb_build_array(
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('21'), 'score', 20),
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('22'), 'score', 4),
            jsonb_build_object('kind', 'event', 'id', pg_temp.tid('31'), 'score', 30))) ->> 'queued')::int, 0,
  'the same hour again queues nothing twice');
select is((select count(*)::int from ranking.trending_entries where city_id = pg_temp.tid('1')), 3, 'still one entry per item');
select is((select runs from ranking.trending_runs where hour = pg_temp.h0()), 2, 'the log says it ran twice');
select is((select jsonb_object_agg(k, v) from jsonb_each(pg_temp.inputs() -> 'previous') e(k, v)
            where k in ('place:' || pg_temp.tid('21'), 'place:' || pg_temp.tid('22'))),
  null, 'a repeat of the first hour compares with the list before it (none), not with itself');
select is(ranking.store_trending(pg_temp.h0() - interval '3 hours', '[]', '[]') ->> 'skipped', 'a newer hour has already run',
  'a late run for an older hour changes nothing');
select is(pg_temp.feed('place') || pg_temp.feed('event'), '{}'::uuid[], 'and the lists are still there (nothing published yet)');
select is((select count(*)::int from ranking.trending_lists l where l.city_id = pg_temp.tid('1')), 3, 'the lists are kept');
select throws_ok($$ select ranking.store_trending(now() + interval '2 hours', '[]', '[]') $$, '22023', null, 'an hour in the future is refused');

-- 6. One-tap publish ---------------------------------------------------------------------------------------
create temp table pltrend_e on commit drop as
  select kind, item_id, id from ranking.trending_entries where city_id = pg_temp.tid('1');
select throws_ok(format($$ select private.admin_trending_decide(%L, %L, 'publish') $$, pg_temp.uid('carol'),
                        (select id from pltrend_e where item_id = pg_temp.tid('21'))),
  '42501', null, 'someone without a staff role cannot publish');
select throws_ok(format($$ select private.admin_trending_decide(%L, %L, 'publish') $$, pg_temp.uid('mo'),
                        (select id from pltrend_e where item_id = pg_temp.tid('21'))),
  '42501', null, 'a moderator cannot publish');
select is(private.admin_trending_decide(pg_temp.uid('sam'), (select id from pltrend_e where item_id = pg_temp.tid('21')), 'publish') ->> 'status',
  'published', 'a curator publishes the bar with one tap');
select is(pg_temp.feed('place'), array[pg_temp.tid('21')], 'the published bar shows in the place feed');
select is(pg_temp.feed('event'), '{}'::uuid[], 'the event feed is still empty');
select is((select count(*)::int from public.audit_log where action = 'admin.trending.publish'
            and target_id = (select id from pltrend_e where item_id = pg_temp.tid('21'))::text), 1, 'the publish is in the audit log');
select throws_ok(format($$ select private.admin_trending_decide(%L, %L, 'publish') $$, pg_temp.uid('fran'),
                        (select id from pltrend_e where item_id = pg_temp.tid('21'))),
  '55000', null, 'an item cannot be decided twice');
select throws_ok(format($$ select private.admin_trending_decide(%L, %L, 'reject') $$, pg_temp.uid('sam'),
                        (select id from pltrend_e where item_id = pg_temp.tid('22'))),
  '22023', null, 'a reject needs a reason');
select is(private.admin_trending_decide(pg_temp.uid('sam'), (select id from pltrend_e where item_id = pg_temp.tid('22')), 'reject', 'Old news') ->> 'status',
  'rejected', 'a curator rejects the grill with a reason');
select ok(pg_temp.inputs() -> 'queued' ? ('place:' || pg_temp.tid('22')), 'a rejected item is not queued again for a week');
select is(private.admin_trending_decide(pg_temp.uid('sam'), (select id from pltrend_e where item_id = pg_temp.tid('31')), 'publish') ->> 'status',
  'published', 'the new night is published');
select is(pg_temp.feed('event'), array[pg_temp.tid('31')], 'and shows in the event feed');
-- ps25: an event leaves the public row when it starts, even though it is still on (it has not ended).
update public.events set starts_at = now() - interval '2 hours', ends_at = now() + interval '3 hours' where id = pg_temp.tid('31');
select is(pg_temp.feed('event'), '{}'::uuid[], 'an event that started two hours ago is not in the event feed');
select ok(pg_temp.feed('place') <> '{}'::uuid[], 'a published place is still in the place feed');
update public.events set starts_at = now() + interval '2 days', ends_at = now() + interval '54 hours' where id = pg_temp.tid('31');
select is(pg_temp.feed('event'), array[pg_temp.tid('31')], 'a future event is back in the event feed');
select is(jsonb_array_length(private.admin_trending_list(pg_temp.uid('sam'), 'published', pg_temp.tid('1'))), 2,
  'the console lists the two published items');

-- 7. Leaving the list, taking down, auto-publish --------------------------------------------------------------
update public.events set status = 'cancelled' where id = pg_temp.tid('31');
select is(pg_temp.feed('event'), '{}'::uuid[], 'a published event that is cancelled leaves the feed at once');
update public.events set status = 'scheduled' where id = pg_temp.tid('31');
select is((pg_temp.store(pg_temp.h0() + interval '1 hour', jsonb_build_array(
            jsonb_build_object('kind', 'event', 'id', pg_temp.tid('31'), 'score', 35))) ->> 'ended')::int, 1,
  'next hour the published bar ends as it leaves the list');
select is(pg_temp.feed('place'), '{}'::uuid[], 'the bar is gone from the feed');
select is((select status from ranking.trending_entries where item_id = pg_temp.tid('22')), 'rejected', 'the reject is kept');
select is(private.admin_trending_decide(pg_temp.uid('sam'), (select id from pltrend_e where item_id = pg_temp.tid('31')), 'withdraw', 'Promoter asked') ->> 'status',
  'withdrawn', 'staff can take a published item down, with a reason');
select is(pg_temp.feed('event'), '{}'::uuid[], 'and it leaves the feed');

update public.app_config set value = value || '{"auto_publish_score": 25}' where scope = 'global' and key = 'ranking.trending_now';
select is((pg_temp.inputs() ->> 'autoPublishScore')::real, 25::real, 'the threshold is read from app_config');
select is((pg_temp.store(pg_temp.h0() + interval '1 hour', jsonb_build_array(
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('21'), 'score', 30),
            jsonb_build_object('kind', 'place', 'id', pg_temp.tid('23'), 'score', 10))) - 'runs' - 'hour' - 'items'),
  '{"queued": 2, "published": 1, "ended": 0}'::jsonb, 'with a threshold set, only the item that reaches it skips the queue');
select is((select decided_how from ranking.trending_entries where item_id = pg_temp.tid('21') and status = 'published'), 'auto',
  'and it is marked as published by the rule');
select is(pg_temp.feed('place'), array[pg_temp.tid('21')], 'it shows in the feed');

select * from finish();
rollback;
