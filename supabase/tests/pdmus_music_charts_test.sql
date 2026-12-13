-- pdmus music charts: the migration applies, rights on the three new tables, the stop switches
-- (discovery opt-out, sources paused) refuse new rows, and both purge paths remove every chart row.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Two made-up chart sources, each with its sources row (as charts.ChartStore.ensure_source makes them).
insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('music:t1:ke', 'feed', 'Test chart one', 'https://charts.t1.example/ke.json', 'public_page'),
       ('music:t2:ke', 'feed', 'Test chart two', 'https://charts.t2.example/ke.json', 'public_page');
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref)
select key, 'music_chart', 'music_chart', 'test terms note', id from public.sources where key in ('music:t1:ke', 'music:t2:ke');

create function pg_temp.add_chart(src text, d date) returns void language sql as $$
  insert into public.discovery_music_charts (source_id, chart_date, chart_url, country, licence, credit, fetched_at,
                                             entry_count, genre_counts, content_hash)
  values (src, d, 'https://charts.example/ke.json', 'ke', 'test terms note', 'Chart data: test', now(), 2,
          '{"afro": 1, "other": 1}', repeat('a', 64));
  insert into public.discovery_music_chart_entries (source_id, chart_date, rank, track_id, track_url, genre)
  values (src, d, 1, '1000000001', 'https://music.example/ke/song/1000000001', 'afro'),
         (src, d, 2, '1000000002', 'https://music.example/ke/song/1000000002', 'other');
  insert into public.discovery_music_feed_state (source_id, etag, content_hash, checked_at)
  values (src, '"v1"', repeat('b', 64), now()) on conflict (source_id) do nothing;
$$;
select pg_temp.add_chart('music:t1:ke', '2026-12-07');
select pg_temp.add_chart('music:t2:ke', '2026-12-07');

-- 1. Migration and rights ----------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.discovery_music_charts'::regclass,
           'public.discovery_music_chart_entries'::regclass, 'public.discovery_music_feed_state'::regclass)),
          'row-level security is on for the three chart tables');
select is(pg_temp.rows('anon', 'select 1 from public.discovery_music_charts'), -1::bigint, 'signed-out visitors cannot read charts');
select is(pg_temp.rows('carol', 'select 1 from public.discovery_music_charts'), 0::bigint, 'a signed-in stranger sees no chart');
select is(pg_temp.rows('carol', 'select 1 from public.discovery_music_chart_entries'), 0::bigint, 'a signed-in stranger sees no entry');
select is(pg_temp.rows('sam', 'select 1 from public.discovery_music_charts'), 2::bigint, 'the curator reads the charts');
select is(pg_temp.rows('fran', 'select 1 from public.discovery_music_chart_entries'), 4::bigint, 'the founder reads the entries');
select is(pg_temp.try('fran', 'delete from public.discovery_music_charts'), '42501', 'staff do not write the chart tables');
select is(pg_temp.try('carol', $$insert into public.discovery_music_feed_state (source_id, checked_at) values ('music:t1:ke', now())$$),
          '42501', 'a signed-in user cannot write feed state');
select ok(has_table_privilege('tonightly_discovery', 'public.discovery_music_charts', 'INSERT')
          and has_table_privilege('tonightly_discovery', 'public.discovery_music_chart_entries', 'DELETE')
          and has_table_privilege('tonightly_discovery', 'public.discovery_music_feed_state', 'UPDATE'),
          'the discovery writer writes the chart tables');
select ok(not has_function_privilege('service_role', 'private.discovery_music_forget(text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.discovery_music_guard()', 'EXECUTE'),
          'the guard and purge helpers are not callable');

-- 1b. The job's own role: it writes and reads back the three tables under row-level security ----------
select is((select count(*)::int from pg_policies where schemaname = 'public' and roles = '{tonightly_discovery}'
            and policyname like '%\_discovery\_writer' and cmd = 'ALL'
            and tablename in ('discovery_music_charts', 'discovery_music_chart_entries', 'discovery_music_feed_state')),
          3, 'each chart table has an all-commands policy for tonightly_discovery');
set local role tonightly_discovery;
insert into public.discovery_music_charts (source_id, chart_date, chart_url, country, licence, credit, fetched_at,
                                           entry_count, genre_counts, content_hash)
values ('music:t1:ke', '2026-12-06', 'https://charts.example/ke.json', 'ke', 'test terms note', 'Chart data: test', now(), 1,
        '{"afro": 1}', repeat('c', 64));
insert into public.discovery_music_chart_entries (source_id, chart_date, rank, track_id, track_url, genre)
values ('music:t1:ke', '2026-12-06', 1, '2000000001', 'https://music.example/ke/song/2000000001', 'afro');
update public.discovery_music_feed_state set etag = '"v2"', checked_at = now() where source_id = 'music:t1:ke';
select is((select count(*)::int from public.discovery_music_charts where source_id = 'music:t1:ke' and chart_date = '2026-12-06'),
          1, 'the writer reads back the chart it inserted');
select is((select count(*)::int from public.discovery_music_chart_entries where source_id = 'music:t1:ke' and chart_date = '2026-12-06'),
          1, 'the writer reads back the entry it inserted');
select is((select etag from public.discovery_music_feed_state where source_id = 'music:t1:ke'), '"v2"',
          'the writer reads and updates the feed state');
select is((select entry_count from public.discovery_music_charts where source_id = 'music:t1:ke' and chart_date < '2026-12-07'
            order by chart_date desc limit 1), 1, 'the writer reads the last count');
reset role;
-- A paused source is refused for the writer too (guard, error 55000).
update public.sources set paused = true where key = 'music:t1:ke';
set local role tonightly_discovery;
select throws_ok($$insert into public.discovery_music_charts (source_id, chart_date, chart_url, country, licence, credit,
                     fetched_at, entry_count, genre_counts, content_hash)
                   values ('music:t1:ke', '2026-12-05', 'https://charts.example/ke.json', 'ke', 'n', 'c', now(), 1,
                           '{"afro": 1}', repeat('d', 64))$$, '55000', null, 'the writer is refused for a paused source');
reset role;
update public.sources set paused = false where key = 'music:t1:ke';

-- 2. Shape: no artist column; one chart per source and date; genres from the short list --------------
select is((select count(*)::int from information_schema.columns where table_schema = 'public'
            and table_name like 'discovery_music_%' and column_name ~ '(artist|title|name|artwork|listener|user)'),
          0, 'no column for artist names, titles, artwork or listeners');
select throws_ok($$select pg_temp.add_chart('music:t1:ke', '2026-12-07')$$, '23505', null,
                 'the same chart date is stored once');
select throws_ok($$insert into public.discovery_music_chart_entries (source_id, chart_date, rank, track_id, track_url, genre)
                   values ('music:t1:ke', '2026-12-07', 3, '1000000003', 'https://music.example/x', 'polka')$$,
                 '23514', null, 'a genre outside the short list is refused');

-- 3. Switches: a paused or opted-out source cannot write ----------------------------------------------
update public.sources set paused = true where key = 'music:t1:ke';
select throws_ok($$select pg_temp.add_chart('music:t1:ke', '2026-12-08')$$, '55000', null, 'a paused source writes nothing');
update public.sources set paused = false where key = 'music:t1:ke';
select lives_ok($$select pg_temp.add_chart('music:t1:ke', '2026-12-08')$$, 'unpaused, it writes again');

-- 4. Purge by the database purge (private.purge_source) -------------------------------------------------
select private.purge_source((select id from public.sources where key = 'music:t1:ke'));
select is((select count(*)::int from public.discovery_music_charts where source_id = 'music:t1:ke'), 0, 'the purge removes every chart');
select is((select count(*)::int from public.discovery_music_chart_entries where source_id = 'music:t1:ke'), 0, 'and every entry');
select is((select count(*)::int from public.discovery_music_feed_state where source_id = 'music:t1:ke'), 0, 'and the feed state');
select is((select count(*)::int from public.discovery_music_charts where source_id = 'music:t2:ke'), 1, 'other sources keep theirs');
select throws_ok($$select pg_temp.add_chart('music:t1:ke', '2026-12-09')$$, '55000', null,
                 'a later run of the purged source cannot bring rows back');

-- 5. Purge by the discovery store (purge-source sets discovery_sources.opted_out) --------------------
update public.discovery_sources set opted_out = true where id = 'music:t2:ke';
select is((select count(*)::int from public.discovery_music_charts where source_id = 'music:t2:ke'), 0,
          'opting the discovery source out removes its charts');
select is((select count(*)::int from public.discovery_music_chart_entries where source_id = 'music:t2:ke'), 0, 'and its entries');
select throws_ok($$select pg_temp.add_chart('music:t2:ke', '2026-12-09')$$, '55000', null, 'and nothing new is written');

select * from finish();
rollback;
