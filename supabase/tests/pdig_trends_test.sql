-- pdig_01: the Instagram trends job's tables, its two buzz functions, and both purge paths.
-- Written for the server gate (pg_prove); not run where there is no database.
begin;
select * from no_plan();
\ir _fixtures.psql

-- The trends source, as the job registers it (store.TrendStore.ensure_source).
insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule)
values ('ig:trends', 'social_account', 'Instagram trends (test)', 'discovery:ig:trends', 3, 0.5, 'public_page', 'hourly');
insert into public.discovery_sources (id, adapter, source_type, licence, risk_tier, source_ref)
values ('ig:trends', 'ig_trends', 'curated_social', 'instagram_own_session_d46', 'high',
        (select id from public.sources where key = 'ig:trends'));

create temp table trend_tables(name text);
insert into trend_tables values ('discovery_trend_tag_days'), ('discovery_trend_venue_days'), ('discovery_trend_area_days'),
  ('discovery_trend_own_posts'), ('discovery_trend_targets'), ('discovery_trend_runs');

-- 1. Rights ------------------------------------------------------------------------------------------------
select ok((select bool_and(c.relrowsecurity) from pg_class c join trend_tables t on c.oid = ('public.' || t.name)::regclass),
          'row-level security is on for every trends table');
select is(pg_temp.rows('anon', format('select 1 from public.%I', name)), -1::bigint, format('signed-out visitors cannot read %s', name))
  from trend_tables;
select is(pg_temp.rows('carol', format('select 1 from public.%I', name)), -1::bigint, format('a signed-in user cannot read %s', name))
  from trend_tables;
select is(pg_temp.rows('fran', format('select 1 from public.%I', name)), -1::bigint, format('staff apps cannot read %s either', name))
  from trend_tables;
select is(pg_temp.try('carol', format('insert into public.%I default values', name)), '42501',
          format('a signed-in user cannot write %s', name)) from trend_tables;
select ok(not has_function_privilege('authenticated', 'private.trends_record_buzz(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.trends_record_buzz(jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.trends_forget_buzz(uuid[], text[])', 'EXECUTE'),
          'the app roles cannot call the trends buzz functions');
select ok(has_function_privilege('tonightly_discovery', 'private.trends_record_buzz(jsonb)', 'EXECUTE')
          and has_function_privilege('tonightly_discovery', 'private.trends_forget_buzz(uuid[], text[])', 'EXECUTE'),
          'the writer''s role can call them');
select ok(not has_function_privilege('tonightly_discovery', 'ranking.record_buzz(jsonb)', 'EXECUTE'),
          'the writer''s role still cannot write buzz for any source through record_buzz itself');
select ok(not has_function_privilege('tonightly_discovery', 'private.trends_forget_source(text)', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.trends_on_purge_run()', 'EXECUTE'),
          'the purge hooks are not callable');
select ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name like 'discovery_trend_%'
                      and column_name ~ '(handle|username|caption|comment|shortcode|post_id|owner|url|lat|lng|photo|name)$'),
          'no trends table has a column for a poster, a post or a link');

-- 2. The writer's role writes counts ----------------------------------------------------------------------
set local role tonightly_discovery;
insert into public.discovery_trend_tag_days (source_id, tag, day, posts, read_target, run_id, licence, tool, fetched_at)
values ('ig:trends', 'testnightlife', '2026-12-08', 4, '#testnightlife', 'trends-t1', 'instagram_own_session_d46', 'instaloader 4.16.1', now());
insert into public.discovery_trend_venue_days (source_id, venue_id, place_id, area, day, posts, posters, read_target, run_id, licence, tool, fetched_at)
values ('ig:trends', 'venue-a', '00000000-0000-4000-8000-0000000000e1', 'Testarea', '2026-12-08', 5, 3, 'location:1', 'trends-t1',
        'instagram_own_session_d46', 'instaloader 4.16.1', now());
insert into public.discovery_trend_area_days (source_id, area, day, posts, venues, read_target, run_id, licence, tool, fetched_at)
values ('ig:trends', 'Testarea', '2026-12-08', 5, 1, 'location pages', 'trends-t1', 'instagram_own_session_d46', 'instaloader 4.16.1', now());
insert into public.discovery_trend_own_posts (source_id, venue_id, place_id, posted_at, day, read_target, run_id, licence, tool, fetched_at)
values ('ig:trends', 'venue-a', '00000000-0000-4000-8000-0000000000e1', '2026-12-08 17:00+00', '2026-12-08', 'account:venue-a',
        'trends-t1', 'instagram_own_session_d46', 'instaloader 4.16.1', now());
insert into public.discovery_trend_targets (source_id, kind, target, last_read_at, last_outcome, updated_at)
values ('ig:trends', 'hashtag', 'testnightlife', now(), 'read', now());
select is((select count(*)::int from public.discovery_trend_tag_days), 1, 'the writer''s role writes and reads its counts');

-- 3. Venue rows into buzz, through the narrow door ---------------------------------------------------------
select is(private.trends_record_buzz($j$[
  {"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1", "family": "instagram", "channel": "hashtag",
   "voice_key": "*", "voices": 3, "mentions": 5, "url": null, "day": "2026-12-08", "observed_at": "2026-12-08T20:00:00Z"},
  {"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1", "family": "instagram", "channel": "own_post",
   "voice_key": "*", "voices": 1, "mentions": 1, "url": null, "day": "2026-12-08", "observed_at": "2026-12-08T17:00:00Z"}
]$j$::jsonb) ->> 'written', '2', 'a location row and an own-post row reach ranking.buzz_observations');
select throws_ok($$ select private.trends_record_buzz('[{"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1",
  "family": "instagram", "channel": "mention", "voice_key": "0123456789abcdef", "observed_at": "2026-12-08T20:00:00Z"}]'::jsonb) $$,
  'P0001', null, 'a mention row (one voice per account) is refused');
select throws_ok($$ select private.trends_record_buzz('[{"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1",
  "family": "instagram", "channel": "hashtag", "voice_key": "*", "url": "https://www.instagram.com/p/X/",
  "observed_at": "2026-12-08T20:00:00Z"}]'::jsonb) $$, 'P0001', null, 'a row with a post link is refused');
select throws_ok($$ select private.trends_record_buzz('[{"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1",
  "family": "tiktok", "channel": "hashtag", "voice_key": "*", "observed_at": "2026-12-08T20:00:00Z"}]'::jsonb) $$,
  'P0001', null, 'another family is refused');
reset role;

select is((select count(*)::int from ranking.buzz_observations o join public.sources s on s.id = o.source_id
            where s.key = 'ig:trends' and o.family = 'instagram' and o.voice_key = '*' and o.url is null), 2,
          'both rows carry the trends source, family instagram, voice *, no link');
select ok((select is_self from ranking.buzz_observations o join public.sources s on s.id = o.source_id
            where s.key = 'ig:trends' and o.channel = 'own_post'), 'the venue''s own posts are marked as the venue''s own');

-- A re-send keeps the larger count and never adds.
set local role tonightly_discovery;
select private.trends_record_buzz($j$[{"kind": "place", "item_id": "00000000-0000-4000-8000-0000000000e1", "family": "instagram",
  "channel": "hashtag", "voice_key": "*", "voices": 2, "mentions": 3, "day": "2026-12-08", "observed_at": "2026-12-08T20:00:00Z"}]$j$::jsonb);
reset role;
select is((select mentions from ranking.buzz_observations o join public.sources s on s.id = o.source_id
            where s.key = 'ig:trends' and o.channel = 'hashtag'), 5, 'a smaller re-read does not lower or add to the count');

-- These rows cannot make a place trend or earn a label on their own.
update public.places set listing_status = 'live' where id = pg_temp.id('P1');
select ranking.refresh_buzz('2026-12-09 06:00+03');
-- The place's own total also holds Plansy's own signals (the fixture take counts as 1 once the clock passes
-- as_of), so the rule is checked on the instagram family itself: it must be there, and it must hold 0 mentions.
select is((select (by_family -> 'instagram' ->> 'mentions')::int from ranking.buzz where kind = 'place' and id = pg_temp.id('P1')), 0,
          'trends rows are not counted as mentions');
select is((select count(*)::int from ranking.buzz where kind = 'place' and id = pg_temp.id('P1')), 1,
          'the place has a buzz row, so the check above is not passing on an empty result');
select ok((select by_family -> 'instagram' from ranking.buzz where kind = 'place' and id = pg_temp.id('P1')) is not null,
          'and the instagram family is there, so the trends rows were read');
select is((select label from ranking.buzz where kind = 'place' and id = pg_temp.id('P1')), null, 'and give no label');

-- 4. Takedown removes the buzz rows at once -----------------------------------------------------------------
set local role tonightly_discovery;
select is(private.trends_forget_buzz(array['00000000-0000-4000-8000-0000000000e1']::uuid[], array['own_post']), 1,
          'a handle takedown removes the own-post row');
reset role;
select is((select count(*)::int from ranking.buzz_observations o join public.sources s on s.id = o.source_id
            where s.key = 'ig:trends'), 1, 'and only that row');

-- 5. Purge, the discovery way (discovery purge-source marks the source opted out) ---------------------------
update public.discovery_sources set opted_out = true where id = 'ig:trends';
select is((select count(*)::int from public.discovery_trend_tag_days) + (select count(*)::int from public.discovery_trend_venue_days)
          + (select count(*)::int from public.discovery_trend_area_days) + (select count(*)::int from public.discovery_trend_own_posts)
          + (select count(*)::int from public.discovery_trend_targets), 0, 'purge-source removes every count row of the source');
select is((select count(*)::int from ranking.buzz_observations o join public.sources s on s.id = o.source_id
            where s.key = 'ig:trends'), 0, 'and its buzz rows');

-- 6. Purge, the staff way (private.purge_source writes purge_runs) ------------------------------------------
update public.discovery_sources set opted_out = false where id = 'ig:trends';
insert into public.discovery_trend_tag_days (source_id, tag, day, posts, read_target, run_id, licence, tool, fetched_at)
values ('ig:trends', 'testbrunch', '2026-12-08', 2, '#testbrunch', 'trends-t2', 'instagram_own_session_d46', 'instaloader 4.16.1', now());
select private.purge_source((select id from public.sources where key = 'ig:trends'));
select is((select count(*)::int from public.discovery_trend_tag_days), 0, 'a staff purge of the source removes its counts too');

select * from finish();
rollback;
