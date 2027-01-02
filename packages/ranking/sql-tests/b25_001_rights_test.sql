-- B25 rights: schema ranking is for the service key only. The app roles cannot see it or call it.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

select ok(not has_schema_privilege('anon', 'ranking', 'USAGE') and not has_schema_privilege('authenticated', 'ranking', 'USAGE'),
  'the app roles cannot see schema ranking');
select ok(has_schema_privilege('service_role', 'ranking', 'USAGE'), 'the service key can');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated', 'service_role']) r
   where n.nspname = 'ranking' and c.relkind in ('r', 'v', 'm', 'p')
     and (has_table_privilege(r, c.oid, 'SELECT') or has_table_privilege(r, c.oid, 'INSERT')
          or has_table_privilege(r, c.oid, 'UPDATE') or has_table_privilege(r, c.oid, 'DELETE'))),
  0, 'no role has any right on a ranking table (reads go through the functions)');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'ranking' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null, 'every ranking table has row-level security on');

select set_eq(
  $$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'ranking' and has_function_privilege('service_role', p.oid, 'EXECUTE') $$,
  array['search', 'feed', 'refresh_dirty', 'refresh_all', 'refresh_momentum', 'release_momentum_hold',
        'set_onboarding_taste', 'set_taste_vector', 'embedding_backlog', 'store_embeddings', 'settings', 'vocabulary',
        'refresh_taste_neighbours',
        -- B46 buzz jobs (service key only).
        'record_buzz', 'refresh_buzz', 'release_buzz_hold', 'buzz_labels', 'buzz_sources', 'buzz_run_log',
        -- Trending now (pltrend): the hourly job, the feed and the staff queue (service key only).
        'trending_inputs', 'store_trending', 'trending_feed', 'trending_queue',
        -- pex32: one person's affinity: learned from, replaced and read (service key only).
        'affinity_inputs', 'replace_affinity', 'affinity_of',
        -- pbp41: good-for evidence door, public read, reports, sweep, hide and the fingerprint helpers (service key only).
        'goodfor_evidence_write', 'goodfor_evidence_public', 'goodfor_fact_ok', 'goodfor_hide_levels', 'goodfor_report_add',
        'goodfor_report_withdraw', 'goodfor_reports_sweep', 'goodfor_voice',
        -- pex_01: the activity documents' refresh job (service key only).
        'refresh_activities',
        -- pdttc: TikTok trend counts, the takedown door and the venue opt-out check (service key only).
        'tiktok_trend_takedown', 'tiktok_venue_opted_out',
        -- pdmeta: hashtag buzz door, targets check, per-item delete and retention (service key and discovery writer).
        'hashtag_buzz_targets', 'record_hashtag_buzz', 'delete_hashtag_buzz', 'prune_hashtag_buzz',
        -- ps209: cache clearing after a takedown or a stopped source (service key only).
        'clear_item_caches', 'clear_source_caches',
        -- B26: the service key is a member of the discovery writer role, which may call norm for B25's index.
        'norm'],
  'the service key can call exactly the search, feed and job functions');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r
   where n.nspname = 'ranking' and has_function_privilege(r, p.oid, 'EXECUTE')),
  0, 'the app roles can call no ranking function');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'ranking' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null, 'every security-definer function in ranking pins its search_path');

-- Calls as each app role fail outright.
select pg_temp.anon();
select throws_ok($$ select * from ranking.search(null, '{}') $$, '42501', null, 'signed out: search is refused');
reset role;
select pg_temp.login('carol');
select throws_ok($$ select * from ranking.feed(auth.uid(), 'for_you', '{}') $$, '42501', null, 'signed in: feeds are refused (the API calls them)');
select throws_ok($$ select * from ranking.place_docs $$, '42501', null, 'signed in: documents are refused');
reset role;
select pg_temp.service();
select lives_ok($$ select * from ranking.search(null, '{"q":"grill"}') $$, 'the service key can search');
select throws_ok($$ select ranking.refresh_places(array[gen_random_uuid()]) $$, '42501', null, 'the service key cannot call internal refresh pieces');
select throws_ok($$ select * from ranking.place_docs $$, '42501', null, 'the service key cannot read documents directly');
reset role;

-- B08's own list of functions the app roles may call is unchanged.
select set_eq(
  $$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'EXECUTE') $$,
  array['places_pins', 'place_category_counts', 'actor', 'is_staff', 'is_blocked_between', 'flag_on',
        'flag_on_country', 'place_is_live', 'source_readable', 'is_venue_staff', 'review_text_on', 'event_is_live',
        'is_crew_member', 'is_plan_member', 'is_plan_host', 'plan_setting', 'has_accepted_rsvp',
        'audience_allows', 'take_visible', 'booking_plan', 'caller_role', 'shares_group', 'is_plan_organiser',
        'plan_topic_member',  -- added by B09 (live Plan totals on Realtime); approved by Nilay 30 Nov 2026, DECISIONS.md #1
        -- ps209: the two row-rule helpers for own imported sources (market switch, review text switch).
        -- Approved by Nilay 11 Dec 2026, DECISIONS.md #47.
        'own_row_market_on', 'source_review_text_on',
        -- Later read rules, each run as the reader; the same names as supabase/tests/001_coverage_test.sql,
        -- which gives the whole list: activities (pex20), going out (ps13), hidden votes (pt39), source
        -- quality, event kill switch and kept places (pu2), Takes of listed places and events (pf18).
        'activity_has_source', 'is_going_out', 'plan_votes_hidden', 'source_quality_extra', 'event_source_live',
        'plan_kept_place', 'take_listed',
        -- pxanyage2: the read rules of places and events ask it whether a kind (casino, strip club) is kept out.
        'is_kept_out',
        -- pxblock: the read rule of comments on Takes asks it whether a block stands between reader and author.
        'comment_across_block',
        -- pxl6r: which web address of a place may be shown, and whether the reader's rule hid the place.
        'place_website_shown', 'event_link_may_show', 'event_ticket_shown', 'place_rule_hidden'
      ],
  'B25 adds nothing the app roles can call in public or private');

select * from finish();
rollback;
