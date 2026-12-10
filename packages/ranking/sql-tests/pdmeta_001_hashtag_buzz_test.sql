-- pdmeta: Instagram hashtag counts from discovery (migration 20261212290000_pdmeta_hashtag_buzz.sql).
-- Made-up places, events and sources only; everything is rolled back.
begin;
select * from no_plan();

create or replace function pg_temp.pid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
grant execute on function pg_temp.pid(text) to public;  -- parts below run as tonightly_discovery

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
select ok(not has_function_privilege('tonightly_discovery', 'ranking.record_buzz(jsonb)', 'execute'),
          'the discovery role cannot call record_buzz (any family, channel, url or flag)');
select ok(has_function_privilege('tonightly_discovery', 'ranking.record_hashtag_buzz(jsonb)', 'execute')
      and has_function_privilege('tonightly_discovery', 'ranking.delete_hashtag_buzz(jsonb)', 'execute')
      and has_function_privilege('tonightly_discovery', 'ranking.prune_hashtag_buzz()', 'execute'),
          'the discovery role may call the hashtag wrapper and the two deletes');
select ok(not has_function_privilege('anon', 'ranking.record_hashtag_buzz(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'ranking.record_hashtag_buzz(jsonb)', 'execute')
      and not has_function_privilege('anon', 'ranking.delete_hashtag_buzz(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'ranking.prune_hashtag_buzz()', 'execute'),
          'anon and authenticated cannot call the wrapper or the deletes');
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
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 7, 'day', current_date - 1,
                       'observed_at', now() - interval '25 hours'),
    jsonb_build_object('kind', 'event', 'item_id', pg_temp.pid('8101'), 'source_id', pg_temp.pid('6101'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 2, 'day', current_date - 1,
                       'observed_at', now() - interval '26 hours'),
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6102'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 3, 'day', current_date - 1,
                       'observed_at', now() - interval '25 hours'))),
  '{"written": 2, "skipped": 1}'::jsonb,
  'hashtag day counts are written; a paused source is skipped');
-- The same day sent again with a higher total keeps the higher total (counted once, never summed).
select is(
  ranking.record_buzz(jsonb_build_array(
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6101'), 'family', 'instagram',
                       'channel', 'hashtag', 'voice_key', '*', 'voices', 0, 'mentions', 9, 'day', current_date - 1,
                       'observed_at', now() - interval '24 hours'))),
  '{"written": 1, "skipped": 0}'::jsonb, 'a re-sent day is an update');
select is((select mentions from ranking.buzz_observations where source_id = pg_temp.pid('6101') and kind = 'place'), 9,
          'the day keeps the latest, larger total');
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101') and url is not null), 0,
          'no link is stored for hashtag rows');

-- 3b. The wrapper, run as the discovery role: whatever the batch says, only instagram/hashtag counts are stored.
set local role tonightly_discovery;
select throws_ok($$ select ranking.record_buzz('[]'::jsonb) $$, '42501', null, 'the discovery role is refused record_buzz');
select is(
  ranking.record_hashtag_buzz(jsonb_build_array(
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6101'), 'family', 'ticketing',
                       'channel', 'ticket_signal', 'ticket_signal', 'few_left', 'voice_key', 'few_left', 'voices', 50,
                       'mentions', 4, 'day', current_date - 2, 'url', 'https://example.org/x', 'is_paid', true, 'suspect', true,
                       'observed_at', now() - interval '49 hours'),
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6102'), 'mentions', 3,
                       'day', current_date - 2, 'observed_at', now() - interval '49 hours'))),
  '{"written": 1, "skipped": 1}'::jsonb,
  'the wrapper writes one row and refuses a source with no ig_hashtag link');
reset role;
select is((select family || '/' || channel || '/' || voice_key || '/' || voices || '/' || is_paid || '/' || suspect
             from ranking.buzz_observations where source_id = pg_temp.pid('6101') and day = current_date - 2),
          'instagram/hashtag/*/0/false/false', 'family, channel, voice, flags are forced');
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101') and (url is not null or ticket_signal is not null)),
          0, 'no url and no ticket signal can be stored through the wrapper');

-- 3c. Deletes, as the discovery role: one item at a time, hashtag rows of this source only; other sources stay.
insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at) values
  ('place', pg_temp.pid('711'), pg_temp.pid('6102'), 'instagram', 'hashtag', current_date - 2, '*', 0, 5, now()),
  ('place', pg_temp.pid('711'), pg_temp.pid('6101'), 'instagram', 'hashtag', '2026-10-01', '*', 0, 1, now() - interval '60 days'),
  ('event', pg_temp.pid('8101'), pg_temp.pid('6101'), 'instagram', 'hashtag', '2026-10-02', '*', 0, 1, now() - interval '37 days'),
  ('event', pg_temp.pid('8101'), pg_temp.pid('6101'), 'instagram', 'hashtag', current_date - 2, '*', 0, 1, now() - interval '34 days');
set local role tonightly_discovery;
select is(ranking.prune_hashtag_buzz(), 2, 'retention deletes only hashtag rows older than refresh_buzz still reads (37 and 60 days)');
select is(ranking.delete_hashtag_buzz(jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.pid('711')))), 2,
          'a per-item delete removes that item''s hashtag rows of the ig_hashtag source');
reset role;
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6102')), 1,
          'another source''s row for the same item stays');
select is((select count(*)::int from ranking.buzz_observations where kind = 'event' and item_id = pg_temp.pid('8101')), 2,
          'other items keep their rows (the one inside the read window and yesterday''s row)');

-- 4. Purge from discovery (discovery purge-source sets opted_out): every row of the source goes at once.
update public.discovery_sources set opted_out = true where id = 'ig:hashtag-test';
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101')), 0,
          'a discovery purge deletes the source''s buzz rows');
-- A re-send after the purge, with public.sources untouched, writes nothing.
set local role tonightly_discovery;
select is(
  ranking.record_hashtag_buzz(jsonb_build_array(
    jsonb_build_object('kind', 'place', 'item_id', pg_temp.pid('711'), 'source_id', pg_temp.pid('6101'), 'mentions', 9,
                       'day', current_date - 1, 'observed_at', now() - interval '24 hours'))),
  '{"written": 0, "skipped": 1}'::jsonb, 'a re-send after a discovery purge writes nothing');
reset role;
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.pid('6101')), 0,
          'and no row of the purged source is back');

select * from finish();
rollback;
