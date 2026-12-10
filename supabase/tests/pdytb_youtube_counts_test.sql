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

-- 6b. Every takedown path deletes counts in the same transaction ------------------------------------
create or replace function pg_temp.put(k text, i uuid) returns void language sql as $$
  insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                      fetched_at, expires_at)
  values (k, i, current_date, pg_temp.yt(), 1, 5, 'q', 'search.list+videos.list', now(), now() + interval '29 days')
$$;
create or replace function pg_temp.n(i uuid) returns bigint language sql as $$
  select count(*) from ranking.youtube_counts where item_id = i
$$;
insert into public.places (id, name, category, location, listing_status, source_ids)
select ('00000000-0000-4000-8000-00000000e0' || n)::uuid, 'Pdytb Takedown Place ' || n, 'drinks',
       extensions.st_setsrid(extensions.st_makepoint(36.8101, -1.2671), 4326)::extensions.geography, 'live', '{}'
  from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09']) n;
-- every event has a venue (events_has_venue): a place, or a venue_text
insert into public.events (id, title, category, starts_at, place_id, venue_text, organiser_name, listing_status)
values ('00000000-0000-4000-8000-00000000e101', 'Pdytb Removed Event', 'events', now() + interval '2 days', null,
        'Pdytb Test Venue', null, 'live'),
       ('00000000-0000-4000-8000-00000000e102', 'Pdytb Organiser Event', 'events', now() + interval '2 days', null,
        'Pdytb Test Venue', 'Pdytb Org Ltd', 'live'),
       -- 08: venue_text only; 09: at a place that is removed; 0a: at a place under a takedown hold
       ('00000000-0000-4000-8000-00000000e108', 'Pdytb Jazz Night at Pdytb Kiza Lounge', 'events',
        now() + interval '2 days', null, ' Pdytb Kiza Lounge ', null, 'live'),
       ('00000000-0000-4000-8000-00000000e109', 'Pdytb Removed Place Night', 'events', now() + interval '2 days',
        '00000000-0000-4000-8000-00000000e008', null, null, 'live'),
       ('00000000-0000-4000-8000-00000000e10a', 'Pdytb Held Place Night', 'events', now() + interval '2 days',
        '00000000-0000-4000-8000-00000000e009', null, null, 'live');
select pg_temp.put('place', ('00000000-0000-4000-8000-00000000e0' || n)::uuid)
  from unnest(array['01', '02', '03', '04', '05', '06', '07']) n;
select pg_temp.put('event', '00000000-0000-4000-8000-00000000e101');
select pg_temp.put('event', '00000000-0000-4000-8000-00000000e102');
select pg_temp.put('event', '00000000-0000-4000-8000-00000000e108');
select pg_temp.put('event', '00000000-0000-4000-8000-00000000e109');
select pg_temp.put('event', '00000000-0000-4000-8000-00000000e10a');
select is(ranking.youtube_item_blocked('place', '00000000-0000-4000-8000-00000000e001'), false,
          'an ordinary place is not blocked');

select lives_ok($$select private.admin_remove_listing('places', '00000000-0000-4000-8000-00000000e001', 'takedown')$$,
                'the console removes a place');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e001'), 0::bigint,
          'removing a place through admin_remove_listing deletes its counts at once');
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-00000000e101';
select is(pg_temp.n('00000000-0000-4000-8000-00000000e101'), 0::bigint,
          'an event moved to removed loses its counts at once');

insert into ranking.buzz_optouts (kind, id) values ('place', '00000000-0000-4000-8000-00000000e002');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e002'), 0::bigint, 'a buzz opt-out deletes the counts at once');

insert into public.takedown_requests (channel, scope, targets)
values ('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', '00000000-0000-4000-8000-00000000e003')));
select is(pg_temp.n('00000000-0000-4000-8000-00000000e003'), 0::bigint,
          'an open takedown request deletes the counts of the items it names at once');

-- a venue opt-out as private.admin_add_optout stores it: lower-cased, trimmed venue NAME
select lives_ok($$select private.admin_add_optout('  Pdytb Takedown Place 04 ', 'venue', null)$$, 'a venue opt-out is added');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e004'), 0::bigint,
          'a venue opt-out (stored as a lower-cased name) deletes the place''s counts at once');
select is(ranking.youtube_item_blocked('place', '00000000-0000-4000-8000-00000000e004'), true,
          'the shared rule sees a venue-name opt-out');

insert into public.discovery_optouts (kind, value) values ('place_ids', '00000000-0000-4000-8000-00000000e005');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e005'), 0::bigint, 'a place_ids opt-out deletes the counts at once');
insert into public.discovery_optouts (kind, value) values ('venues', 'pdytb takedown place 06');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e006'), 0::bigint, 'a venues opt-out deletes the counts at once');
insert into public.discovery_optouts (kind, value) values ('organisers', 'pdytb org ltd');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e102'), 0::bigint,
          'an organisers opt-out deletes an event''s counts at once');

-- An event follows its venue. (a) venue_text only: a venue opt-out of that name blocks it.
select is(ranking.youtube_item_blocked('event', '00000000-0000-4000-8000-00000000e108'), false,
          'setup: an event with only venue_text is not blocked yet');
select lives_ok($$select private.admin_add_optout('Pdytb Kiza Lounge', 'venue', null)$$,
                'the venue Pdytb Kiza Lounge opts out');
select is(ranking.youtube_item_blocked('event', '00000000-0000-4000-8000-00000000e108'), true,
          'an event with only venue_text follows its venue''s opt-out');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e108'), 0::bigint,
          'and its counts are deleted at once');
-- (b) a removed place takes the counts of its events with it.
select lives_ok($$select private.admin_remove_listing('places', '00000000-0000-4000-8000-00000000e008', 'takedown')$$,
                'the console removes the place of an event');
select is(ranking.youtube_item_blocked('event', '00000000-0000-4000-8000-00000000e109'), true,
          'an event at a removed place is blocked');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e109'), 0::bigint,
          'and its counts are deleted at once');
-- (c) an open takedown hold on the place.
insert into public.takedown_requests (channel, scope, targets)
values ('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', '00000000-0000-4000-8000-00000000e009')));
select is(ranking.youtube_item_blocked('event', '00000000-0000-4000-8000-00000000e10a'), true,
          'an event at a place under a takedown hold is blocked');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e10a'), 0::bigint,
          'and its counts are deleted at once');

-- The job's own sweep (every run): rows stored before a block still go.
alter table ranking.buzz_optouts disable trigger user;
insert into ranking.buzz_optouts (kind, id) values ('place', '00000000-0000-4000-8000-00000000e007');
alter table ranking.buzz_optouts enable trigger user;
select is(pg_temp.n('00000000-0000-4000-8000-00000000e007'), 1::bigint, 'setup: the count is still there');
select is(ranking.youtube_delete_blocked(), 1::bigint, 'the job''s sweep deletes counts of blocked items');
select is(pg_temp.n('00000000-0000-4000-8000-00000000e007'), 0::bigint, 'and the count is gone');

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
