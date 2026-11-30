-- B46: the social buzz signal (docs/product/19). Made-up places, events, people and sources only;
-- everything is rolled back. The clock is fixed: Friday 5 February 2027, 19:00 in Nairobi.
begin;
select * from no_plan();

create or replace function pg_temp.t0() returns timestamptz language sql immutable as $$ select timestamptz '2027-02-05 16:00:00+00' $$;
create or replace function pg_temp.ago(days float8) returns timestamptz language sql immutable as $$
  select pg_temp.t0() - make_interval(secs => days * 86400 + 3600) $$;
create or replace function pg_temp.fp(n integer, salt text default 'a') returns text language sql immutable as $$
  select md5(salt || n::text) $$;
create or replace function pg_temp.pid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;

-- Sources: two allowed, one paused, one opted out.
insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.pid('5001'), 'b46_ig', 'social_account', 'Instagram (test)', 'b46-ig', 'public_page'),
  (pg_temp.pid('5002'), 'b46_tix', 'site', 'Mookh (test)', 'b46-tix', 'public_page'),
  (pg_temp.pid('5003'), 'b46_paused', 'site', 'Paused (test)', 'b46-paused', 'public_page'),
  (pg_temp.pid('5004'), 'b46_optout', 'site', 'Opted out (test)', 'b46-optout', 'public_page'),
  (pg_temp.pid('5005'), 'b46_press', 'feed', 'City guide (test)', 'b46-press', 'public_page');
update public.sources set paused = true where id = pg_temp.pid('5003');
update public.sources set opted_out = true where id = pg_temp.pid('5004');

-- Places A..H live, Z hidden. Event E1 (live), E2 (sold out), E3 (ended).
insert into public.places (id, name, category, location, listing_status, source_ids)
select pg_temp.pid('70' || n), 'Test Buzz ' || n, 'drinks',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
       case when n = '9' then 'hidden' else 'live' end, '{}'
  from unnest(array['1', '2', '3', '4', '5', '6', '7', '8', '9']) n;
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status) values
  (pg_temp.pid('8001'), pg_temp.pid('701'), 'Test Night', 'nightlife', pg_temp.t0() + interval '3 days', pg_temp.t0() + interval '78 hours', 'scheduled', 'live'),
  (pg_temp.pid('8002'), pg_temp.pid('701'), 'Test Sold Out', 'nightlife', pg_temp.t0() + interval '1 day', null, 'sold_out', 'live'),
  (pg_temp.pid('8003'), pg_temp.pid('701'), 'Test Over', 'nightlife', pg_temp.t0() - interval '2 days', pg_temp.t0() - interval '40 hours', 'scheduled', 'live');

-- People: 40 trusted, 20 low-trust. Made-up, no real names.
insert into auth.users (id) select pg_temp.pid('9' || lpad(n::text, 4, '0')) from generate_series(1, 60) n;
insert into public.users (id, first_name, city_id, trust_score)
select pg_temp.pid('9' || lpad(n::text, 4, '0')), 'Test', (select id from public.cities where slug = 'nairobi'),
       case when n <= 40 then 0.6 else 0.1 end
  from generate_series(1, 60) n;

create or replace function pg_temp.obs(item uuid, src text, fam text, chan text, voice text, at timestamptz,
                                       extra jsonb default '{}', kind text default 'place') returns jsonb language sql immutable as $$
  select jsonb_build_object('kind', kind, 'item_id', item, 'source_id', pg_temp.pid(src), 'family', fam, 'channel', chan,
                            'voice_key', voice, 'observed_at', at) || extra $$;

-- 1. Writing ---------------------------------------------------------------------------------------------
select throws_ok(
  $$ select ranking.record_buzz(jsonb_build_array(pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', 'somebar_nairobi', pg_temp.ago(1)))) $$,
  '23514', null, 'a handle cannot be stored as a voice: only a keyed fingerprint passes');
select throws_ok($$ select ranking.record_buzz('{}'::jsonb) $$, 'P0001', 'record_buzz expects a JSON array', 'a batch must be an array');
select is(
  ranking.record_buzz(jsonb_build_array(
    pg_temp.obs(pg_temp.pid('701'), '5003', 'press', 'mention', pg_temp.fp(1), pg_temp.ago(1)),
    pg_temp.obs(pg_temp.pid('701'), '5004', 'press', 'mention', pg_temp.fp(2), pg_temp.ago(1)),
    pg_temp.obs(pg_temp.pid('0bad'), '5001', 'instagram', 'mention', pg_temp.fp(3), pg_temp.ago(1)))),
  '{"written": 0, "skipped": 3}'::jsonb,
  'rows from a paused or opted-out source, or for an unknown item, are skipped');
select is(
  ranking.record_buzz(jsonb_build_array(
    pg_temp.obs(pg_temp.pid('708'), '5001', 'instagram', 'mention', pg_temp.fp(5), pg_temp.ago(1), '{"mentions": 1, "url": "https://example.test/p/1"}'),
    pg_temp.obs(pg_temp.pid('708'), '5001', 'instagram', 'mention', pg_temp.fp(5), pg_temp.ago(1), '{"mentions": 2}'))),
  '{"written": 1, "skipped": 1}'::jsonb, 'two rows for the same voice and day in one batch become one');
select ranking.record_buzz(jsonb_build_array(
  pg_temp.obs(pg_temp.pid('708'), '5001', 'instagram', 'mention', pg_temp.fp(5), pg_temp.ago(1), '{"mentions": 1}')));
select is((select mentions from ranking.buzz_observations where item_id = pg_temp.pid('708')), 2,
  'sending a row again keeps the larger count');
select is((select url from ranking.buzz_observations where item_id = pg_temp.pid('708')), 'https://example.test/p/1',
  'and keeps the credit link');

-- 2. Talked about: Instagram and Plansy, spread over the week -----------------------------------------
-- Place 1: 15 other accounts mention it (3 a day over 5 days), 2 self-posts and 2 paid posts, plus
-- 10 trusted people save it (2 a day). 25 mentions, 2 families.
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', pg_temp.fp(n), pg_temp.ago((n % 5)::real)))
                              from generate_series(1, 15) n));
select ranking.record_buzz(jsonb_build_array(
  pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', pg_temp.fp(101), pg_temp.ago(1), '{"is_self": true}'),
  pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', pg_temp.fp(102), pg_temp.ago(2), '{"is_self": true}'),
  pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', pg_temp.fp(103), pg_temp.ago(1), '{"is_paid": true}'),
  pg_temp.obs(pg_temp.pid('701'), '5001', 'instagram', 'mention', pg_temp.fp(104), pg_temp.ago(2), '{"is_paid": true}')));
insert into public.saves (user_id, place_id, created_at)
select pg_temp.pid('9' || lpad(n::text, 4, '0')), pg_temp.pid('701'), pg_temp.ago((n % 5)::real) from generate_series(1, 10) n;
-- Low-trust people saving it add nothing.
insert into public.saves (user_id, place_id, created_at)
select pg_temp.pid('9' || lpad(n::text, 4, '0')), pg_temp.pid('701'), pg_temp.ago(1) from generate_series(41, 60) n;

-- Place 2: 40 accounts on Instagram only (one family).
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('702'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'b'), pg_temp.ago((n % 6)::real)))
                              from generate_series(1, 40) n));

-- Place 3: 16 trusted people save it; nothing outside.
insert into public.saves (user_id, place_id, created_at)
select pg_temp.pid('9' || lpad(n::text, 4, '0')), pg_temp.pid('703'), pg_temp.ago((n % 4)::real) from generate_series(1, 16) n;

-- Place 4: enough of everything, but nothing newer than 4 days.
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('704'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'd'), pg_temp.ago(4 + (n % 2)::real)))
                              from generate_series(1, 15) n));
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('704'), '5005', 'press', 'mention', pg_temp.fp(n, 'e'), pg_temp.ago(4 + (n % 2)::real)))
                              from generate_series(1, 8) n));

-- Place 5: many signals, most marked suspect by the adapter.
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('705'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'f'), pg_temp.ago((n % 5)::real),
                                                         case when n <= 30 then '{"suspect": true}'::jsonb else '{}'::jsonb end))
                              from generate_series(1, 45) n));
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('705'), '5005', 'press', 'mention', pg_temp.fp(n, 'g'), pg_temp.ago((n % 5)::real)))
                              from generate_series(1, 10) n));

-- Place 6: a burst today only (Instagram and press), with no history: held for a person.
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('706'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'h'), pg_temp.ago(0)))
                              from generate_series(1, 20) n));
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('706'), '5005', 'press', 'mention', pg_temp.fp(n, 'i'), pg_temp.ago(0)))
                              from generate_series(1, 6) n));

-- Place 7: steady 2 voices a day for the 4 weeks before, then much more this week (rising).
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('707'), '5001', 'instagram', 'mention', pg_temp.fp(n * 100 + d, 'j'), pg_temp.ago(d::real)))
                              from generate_series(7, 34) d, generate_series(1, 2) n));
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('707'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'k'), pg_temp.ago((n % 6)::real)))
                              from generate_series(1, 30) n));
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('707'), '5005', 'press', 'mention', pg_temp.fp(n, 'l'), pg_temp.ago((n % 6)::real)))
                              from generate_series(1, 6) n));

-- Place 9 (hidden): plenty of buzz, never shown.
select ranking.record_buzz((select jsonb_agg(pg_temp.obs(pg_temp.pid('709'), '5001', 'instagram', 'mention', pg_temp.fp(n, 'm'), pg_temp.ago((n % 5)::real)))
                              from generate_series(1, 30) n));

-- Events: few left on E1 a day ago; few left on E2 (sold out); E3 has ended.
select ranking.record_buzz(jsonb_build_array(
  pg_temp.obs(pg_temp.pid('8001'), '5002', 'ticketing', 'ticket_signal', 'few_left', pg_temp.ago(1), '{"ticket_signal": "few_left"}', 'event'),
  pg_temp.obs(pg_temp.pid('8002'), '5002', 'ticketing', 'ticket_signal', 'few_left', pg_temp.ago(1), '{"ticket_signal": "few_left"}', 'event'),
  pg_temp.obs(pg_temp.pid('8003'), '5002', 'ticketing', 'ticket_signal', 'few_left', pg_temp.ago(3), '{"ticket_signal": "few_left"}', 'event')));

select ok(ranking.refresh_buzz(pg_temp.t0()) > 0, 'the refresh writes rows');

select is((select label from ranking.buzz where id = pg_temp.pid('701')), 'talked_about',
  'two families, 20+ mentions, fresh: Talked about');
select is((select mentions from ranking.buzz where id = pg_temp.pid('701')), 25,
  'the count is 15 outside accounts and 10 trusted savers; self-posts, paid posts and low-trust people are not counted');
select is((select families from ranking.buzz where id = pg_temp.pid('701')), array['instagram', 'plansy'],
  'the families are named loudest first');
select is((select (by_family -> 'plansy' ->> 'voices')::int from ranking.buzz where id = pg_temp.pid('701')), 10,
  'ten trusted people on Plansy');
select ok((select score < week_points from ranking.buzz where id = pg_temp.pid('701')),
  'older days count for less (decay)');

select is((select label from ranking.buzz where id = pg_temp.pid('702')), null,
  'one family alone is never Talked about, however loud');
select ok((select (by_family -> 'instagram' ->> 'points')::real <= 100 from ranking.buzz where id = pg_temp.pid('702')),
  'a family is capped per week');

select is((select label from ranking.buzz where id = pg_temp.pid('703')), 'saved_on_plansy',
  '16 trusted savers and nothing outside: Saved on Plansy');
select is((select label from ranking.buzz where id = pg_temp.pid('704')), null,
  'nothing newer than 72 hours: no label');

select is((select held_reason from ranking.buzz where id = pg_temp.pid('705')), 'suspect_signals',
  'mostly suspect signals: held');
select is((select mentions from ranking.buzz where id = pg_temp.pid('705')), 25, 'suspect rows are never counted');

select is((select held_reason from ranking.buzz where id = pg_temp.pid('706')), 'jumped_in_a_day',
  'a tenfold day with no history is held for a person');
select is((select label from ranking.buzz where id = pg_temp.pid('706')), null, 'and shows no label');

select is((select (label, rising) from ranking.buzz where id = pg_temp.pid('707')), ('talked_about'::text, true),
  'much more than its normal week: Talked about and rising');
select ok((select baseline between 10 and 16 from ranking.buzz where id = pg_temp.pid('707')),
  'the baseline is the average of the four weeks before');

select is((select count(*)::int from ranking.buzz where id = pg_temp.pid('709')), 0, 'a hidden place gets no buzz');

select is((select label from ranking.buzz where id = pg_temp.pid('8001')), 'selling_fast', 'few left on a ticket site: Selling fast');
select is((select ticket ->> 'source' from ranking.buzz where id = pg_temp.pid('8001')), 'Mookh (test)', 'and the ticket site is named');
select is((select label from ranking.buzz where id = pg_temp.pid('8002')), null, 'a sold-out event is never Selling fast');
select is((select count(*)::int from ranking.buzz where id = pg_temp.pid('8003')), 0, 'an event that has ended gets no buzz');

-- Selling fast lapses after 48 hours.
select ranking.refresh_buzz(pg_temp.t0() + interval '2 days');
select is((select label from ranking.buzz where id = pg_temp.pid('8001')), null, 'a ticket signal older than 48 hours lapses');
select ranking.refresh_buzz(pg_temp.t0());

-- 3. Release, opt-out and reading ----------------------------------------------------------------------
select ok(ranking.release_buzz_hold('place', pg_temp.pid('706')), 'ops release the held item');
select ranking.refresh_buzz(pg_temp.t0());
select is((select (label, held_reason) from ranking.buzz where id = pg_temp.pid('706')), ('talked_about'::text, 'released'::text),
  'a released item is not held again that day');

select is((select array_agg(id order by id) from ranking.buzz_labels(
            jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.pid('701')),
                              jsonb_build_object('kind', 'place', 'id', pg_temp.pid('702')),
                              jsonb_build_object('kind', 'place', 'id', pg_temp.pid('705')),
                              jsonb_build_object('kind', 'event', 'id', pg_temp.pid('8001'))))),
  array[pg_temp.pid('701'), pg_temp.pid('8001')], 'labels come back only for labelled, unheld items');
select is((select buzz ->> 'label' from ranking.buzz_labels(jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.pid('701'))))),
  'talked_about', 'with the label');
select is((select count(*)::int from ranking.buzz_labels('"nonsense"'::jsonb)), 0, 'a bad request returns nothing');

insert into ranking.buzz_optouts (kind, id, reason) values ('place', pg_temp.pid('701'), 'venue asked');
select is((select count(*)::int from ranking.buzz_labels(jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.pid('701'))))),
  0, 'an opted-out venue shows no label at once');
select ranking.refresh_buzz(pg_temp.t0());
select is((select count(*)::int from ranking.buzz where id = pg_temp.pid('701')), 0, 'and has no buzz row after the next run');
delete from ranking.buzz_optouts;

-- 4. Purge ---------------------------------------------------------------------------------------------
insert into public.purge_runs (source_id) values (pg_temp.pid('5005'));
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('5005')), 0,
  'a purge of a source deletes its buzz observations in the same transaction');
select ranking.refresh_buzz(pg_temp.t0());
select is((select families from ranking.buzz where id = pg_temp.pid('707')), array['instagram'],
  'and the label no longer counts it');

-- 5. Rights --------------------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'ranking.record_buzz(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'ranking.buzz_labels(jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'ranking.refresh_buzz(timestamptz)', 'EXECUTE'),
  'the app roles cannot write, refresh or read buzz directly');
select ok(has_function_privilege('service_role', 'ranking.record_buzz(jsonb)', 'EXECUTE')
          and has_function_privilege('service_role', 'ranking.buzz_labels(jsonb)', 'EXECUTE')
          and has_function_privilege('service_role', 'ranking.buzz_sources(text, uuid, integer)', 'EXECUTE'),
  'the service key can');
select ok(not has_table_privilege('service_role', 'ranking.buzz_observations', 'SELECT')
          and not has_table_privilege('authenticated', 'ranking.buzz', 'SELECT'),
  'nobody reads the tables directly');
select ok(has_table_privilege('tonightly_warehouse', 'wh_export.buzz_observations', 'SELECT'),
  'the warehouse reads its export view');
select is((select count(*)::int from information_schema.columns
            where table_schema = 'wh_export' and table_name = 'buzz_observations' and column_name in ('url', 'voice_key')),
  0, 'the export has no link and no fingerprint');

select * from finish();
rollback;
