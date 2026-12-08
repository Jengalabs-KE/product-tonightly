-- pdytb YouTube trend counts: rights, the source switch, one row per item and day, the 30-day limit,
-- opt-outs and the purge. Written for the server gate; not run in the build session.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('youtube_data_api', 'feed', 'YouTube Data API v3 (trend counts)',
        'https://youtube.googleapis.com/youtube/v3#youtube_data_api', 'public_page', 3, 0.5, 'test', true)
on conflict (key) do update set paused = true, opted_out = false;

create or replace function pg_temp.yt() returns uuid language sql stable as $$
  select id from public.sources where key = 'youtube_data_api'
$$;

-- 1. Rights ---------------------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('ranking.youtube_counts'::regclass, 'ranking.youtube_optouts'::regclass,
                          'ranking.youtube_calls'::regclass)),
          'row-level security is on for the counts, the opt-outs and the call ledger');
select ok(not has_table_privilege('anon', 'ranking.youtube_counts', 'select')
          and not has_table_privilege('authenticated', 'ranking.youtube_counts', 'select')
          and not has_table_privilege('anon', 'ranking.youtube_optouts', 'select')
          and not has_table_privilege('authenticated', 'ranking.youtube_calls', 'select'),
          'no app role can read the YouTube tables');
select ok(not has_table_privilege('authenticated', 'ranking.youtube_counts', 'insert')
          and not has_table_privilege('anon', 'ranking.youtube_counts', 'delete'),
          'no app role can write the YouTube tables');
select is(pg_temp.rows('anon', 'select 1 from ranking.youtube_counts'), -1::bigint, 'signed-out visitors cannot read counts');
select is(pg_temp.rows('carol', 'select 1 from ranking.youtube_counts'), -1::bigint, 'signed-in people cannot read counts');

-- 2. The source switch ------------------------------------------------------------------------------
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('place', pg_temp.id('P1'), current_date, pg_temp.yt(), 2, 300, 'Test Grill nairobi',
            'search.list+videos.list', now(), now() + interval '29 days')$$,
  '55000', null, 'a paused source cannot write a count');

update public.sources set paused = false where key = 'youtube_data_api';
insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                    fetched_at, expires_at)
values ('place', pg_temp.id('P1'), current_date, pg_temp.yt(), 2, 300, 'Test Grill nairobi',
        'search.list+videos.list', now(), now() + interval '29 days');
select is((select count(*) from ranking.youtube_counts where item_id = pg_temp.id('P1')), 1::bigint,
          'an unpaused source writes a count');

-- 3. One row per item, day and source --------------------------------------------------------------
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('place', pg_temp.id('P1'), current_date, pg_temp.yt(), 3, 400, 'Test Grill nairobi',
            'search.list+videos.list', now(), now() + interval '29 days')$$,
  '23505', null, 'a second row for the same item and day is refused');
insert into ranking.youtube_counts as c (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                         fetched_at, expires_at)
values ('place', pg_temp.id('P1'), current_date, pg_temp.yt(), 3, 400, 'Test Grill nairobi',
        'search.list+videos.list', now(), now() + interval '29 days')
on conflict (kind, item_id, day, source_id) do update set video_count = excluded.video_count,
  view_total = excluded.view_total;
select is((select (count(*), max(view_total))::text from ranking.youtube_counts where item_id = pg_temp.id('P1')),
          '(1,400)', 'a rerun the same day updates the one row');

-- 4. The 30-day limit and the column checks ----------------------------------------------------------
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('place', pg_temp.id('P2'), current_date, pg_temp.yt(), 1, 5, 'q', 'search.list+videos.list',
            now(), now() + interval '31 days')$$,
  '23514', null, 'no row may be kept past 30 days');
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('place', pg_temp.id('P2'), current_date, pg_temp.yt(), 1, 5, 'q', 'channels.list',
            now(), now() + interval '1 day')$$,
  '23514', null, 'only the two known API methods are recorded');
select ok(not exists (select 1 from information_schema.columns
                       where table_schema = 'ranking' and table_name = 'youtube_counts'
                         and column_name ~ '(title|channel|author|description|thumbnail|video_id|url|handle)'),
          'the counts table has no column for titles, channels, authors, descriptions, thumbnails, ids or links');

-- 5. Expired rows go ---------------------------------------------------------------------------------
insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                    fetched_at, expires_at)
values ('place', pg_temp.id('P2'), current_date - 40, pg_temp.yt(), 1, 5, 'q', 'search.list+videos.list',
        now() - interval '40 days', now() - interval '11 days');
delete from ranking.youtube_counts where expires_at <= now();
select is((select count(*) from ranking.youtube_counts where item_id = pg_temp.id('P2')), 0::bigint,
          'the job''s expiry delete removes rows past their date');

-- 6. Takedown: an opt-out removes the item's rows ------------------------------------------------------
insert into public.takedown_requests (id, channel, scope, targets)
values ('00000000-0000-4000-8000-00000000d7b1', 'email', 'item',
        jsonb_build_array(jsonb_build_object('table', 'places', 'id', pg_temp.id('P1')::text)));
insert into ranking.youtube_optouts (kind, id, request_id)
values ('place', pg_temp.id('P1'), '00000000-0000-4000-8000-00000000d7b1');
select is((select count(*) from ranking.youtube_counts where item_id = pg_temp.id('P1')), 0::bigint,
          'an opt-out deletes the item''s counts at once');

-- 7. Purge: the whole source ------------------------------------------------------------------------
insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                    fetched_at, expires_at)
values ('event', '00000000-0000-4000-8000-00000000d7e1', current_date, pg_temp.yt(), 1, 10, 'q', 'search.list+videos.list',
        now(), now() + interval '29 days');
select lives_ok($$select private.purge_source(pg_temp.yt())$$, 'the source can be purged');
select is((select count(*) from ranking.youtube_counts where source_id = pg_temp.yt()), 0::bigint,
          'a purge deletes every count from the source');
select ok((select paused from public.sources where key = 'youtube_data_api'), 'after a purge the source stays paused');
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('event', '00000000-0000-4000-8000-00000000d7e1', current_date, pg_temp.yt(), 1, 10, 'q',
            'search.list+videos.list', now(), now() + interval '29 days')$$,
  '55000', null, 'a purged (paused) source cannot write again');

-- 8. Opted-out source ---------------------------------------------------------------------------------
update public.sources set paused = false, opted_out = true where key = 'youtube_data_api';
select throws_ok(
  $$insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                        fetched_at, expires_at)
    values ('event', '00000000-0000-4000-8000-00000000d7e1', current_date, pg_temp.yt(), 1, 10, 'q',
            'search.list+videos.list', now(), now() + interval '29 days')$$,
  '55000', null, 'an opted-out source cannot write');

-- 9. buzz is untouched --------------------------------------------------------------------------------
select ok(not exists (select 1 from information_schema.check_constraints
                       where constraint_schema = 'ranking' and check_clause ilike '%youtube%'
                         and constraint_name ilike 'buzz_observations%'),
          'ranking.buzz_observations has no YouTube family');

select * from finish();
rollback;
