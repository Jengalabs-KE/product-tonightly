-- pdmeta: Instagram hashtag counts from discovery (migration 20261209113000_pdmeta_hashtag_buzz.sql).
-- Made-up places, events and sources only; everything is rolled back.
begin;
select * from no_plan();

create or replace function pg_temp.pid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;

insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.pid('6101'), 'pdmeta_ig_hashtag', 'social_account', 'Instagram hashtags (test)', 'pdmeta-ig', 'public_page'),
  (pg_temp.pid('6102'), 'pdmeta_paused', 'social_account', 'Paused (test)', 'pdmeta-paused', 'public_page');
update public.sources set paused = true where id = pg_temp.pid('6102');
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref) values
  ('ig:hashtag-test', 'ig_hashtag', 'curated_social', 'instagram-hashtag-search-counts', pg_temp.pid('6101'));

insert into public.places (id, name, category, location, listing_status, source_ids)
select pg_temp.pid('71' || n), 'Test Hashtag ' || n, 'drinks',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
       case when n = '3' then 'hidden' else 'live' end, '{}'
  from unnest(array['1', '2', '3']) n;
insert into public.events (id, place_id, title, category, starts_at, status, listing_status) values
  (pg_temp.pid('8101'), pg_temp.pid('711'), 'Test Hashtag Night', 'nightlife', now() + interval '2 days', 'scheduled', 'live');
insert into ranking.buzz_optouts (kind, id, reason) values ('place', pg_temp.pid('712'), 'venue asked');

-- 1. Rights: the discovery role may call the two functions, never read the table.
select ok(has_function_privilege('tonightly_discovery', 'ranking.record_buzz(jsonb)', 'execute'),
          'the discovery role may call record_buzz');
select ok(has_function_privilege('tonightly_discovery', 'ranking.hashtag_buzz_targets(jsonb)', 'execute'),
          'the discovery role may call hashtag_buzz_targets');
select ok(not has_table_privilege('tonightly_discovery', 'ranking.buzz_observations', 'select'),
          'the discovery role cannot read buzz rows directly');
select ok(not has_function_privilege('anon', 'ranking.hashtag_buzz_targets(jsonb)', 'execute'),
          'anon cannot call hashtag_buzz_targets');

-- 2. Which items may be searched.
select results_eq(
  $$ select kind, id, why from ranking.hashtag_buzz_targets(jsonb_build_array(
       jsonb_build_object('kind', 'place', 'id', pg_temp.pid('711')),
       jsonb_build_object('kind', 'place', 'id', pg_temp.pid('712')),
       jsonb_build_object('kind', 'place', 'id', pg_temp.pid('713')),
       jsonb_build_object('kind', 'place', 'id', pg_temp.pid('7999')),
       jsonb_build_object('kind', 'event', 'id', pg_temp.pid('8101')))) order by id $$,
  $$ values ('place', pg_temp.pid('711'), null::text), ('place', pg_temp.pid('712'), 'opted out of buzz'),
            ('place', pg_temp.pid('713'), 'not live'), ('place', pg_temp.pid('7999'), 'not a known place'),
            ('event', pg_temp.pid('8101'), null::text) $$,
  'live items pass; opted-out, hidden and unknown items come back with a reason');

-- 3. Writing day counts (the discovery job's batch shape); a paused source writes nothing.
select is(
  ranking.record_buzz(jsonb_build_array(
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6101'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 7, 'day', '2026-12-09',
                       'observed_at', '2026-12-09T05:10:00+00:00'),
    jsonb_build_object('kind', 'event', 'item_id', pg_temp.pid('8101'), 'source_id', pg_temp.pid('6101'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 2, 'day', '2026-12-09',
                       'observed_at', '2026-12-09T04:00:00+00:00'),
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6102'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 3, 'day', '2026-12-09',
                       'observed_at', '2026-12-09T05:10:00+00:00'))),
  '{"written": 2, "skipped": 1}'::jsonb,
  'hashtag day counts are written; a paused source is skipped');
-- The same day sent again with a higher total keeps the higher total (counted once, never summed).
select is(
  ranking.record_buzz(jsonb_build_array(
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6101'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 9, 'day', '2026-12-09',
                       'observed_at', '2026-12-09T06:00:00+00:00'))),
  '{"written": 1, "skipped": 0}'::jsonb, 'a re-sent day is an update');
select is((select mentions from ranking.buzz_observations where source_id = pg_temp.pid('6101') and kind = 'place'), 9,
          'the day keeps the latest, larger total');
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101') and url is not null), 0,
          'no link is stored for hashtag rows');

-- 4. Purge from discovery (discovery purge-source sets opted_out): every row of the source goes at once.
update public.discovery_sources set opted_out = true where id = 'ig:hashtag-test';
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101')), 0,
          'a discovery purge deletes the source''s buzz rows');

select * from finish();
rollback;
