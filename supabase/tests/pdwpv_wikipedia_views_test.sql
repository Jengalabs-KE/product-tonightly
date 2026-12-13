-- pdwpv Wikipedia pageviews: rights, the source switch, opt-outs and takedowns, the purge hook.
-- All data is made up.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.sources (key, type, name, url_or_handle, licence_class, paused)
values ('wikipedia_pageviews', 'dataset', 'Wikipedia page views (test)', 'https://wikimedia.org/api/rest_v1/metrics/pageviews',
        'open', false);
create or replace function pg_temp.wsrc() returns uuid language sql stable as $$
  select id from public.sources where key = 'wikipedia_pageviews'
$$;

insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, name_score, source_id, fetched_at)
values ('place', pg_temp.id('P1'), 'en', 'Test Grill', 101, 'geo+name', 40, 1, pg_temp.wsrc(), now());
insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
select l.id, date '2026-12-01' + n, 10 + n,
       'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Test_Grill/daily/20261201/20261207',
       pg_temp.wsrc(), now()
  from ranking.wikipedia_article_links l, generate_series(0, 6) n where l.title = 'Test Grill';

-- 1. Rights ---------------------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
            'ranking.wikipedia_article_links'::regclass, 'ranking.wikipedia_views'::regclass,
            'ranking.wikipedia_optouts'::regclass, 'ranking.wikipedia_runs'::regclass)),
          'row-level security is on for all four tables');
select is(pg_temp.rows('anon', 'select 1 from ranking.wikipedia_views'), -1::bigint, 'signed-out visitors cannot read views');
select is(pg_temp.rows('carol', 'select 1 from ranking.wikipedia_article_links'), -1::bigint, 'signed-in users cannot read links');
select is(pg_temp.rows('carol', 'select 1 from ranking.wikipedia_optouts'), -1::bigint, 'signed-in users cannot read opt-outs');
select ok(not has_table_privilege('authenticated', 'ranking.wikipedia_views', 'INSERT')
          and not has_table_privilege('anon', 'ranking.wikipedia_article_links', 'SELECT'),
          'no rights for anon or authenticated');

-- 2. One row per link and day ----------------------------------------------------------------------
select throws_ok($$insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
                   select id, date '2026-12-01', 99,
                     'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Test_Grill/daily/20261201/20261201',
                     pg_temp.wsrc(), now() from ranking.wikipedia_article_links where title = 'Test Grill'$$,
                 '23505', null, 'the same day twice is refused (the job upserts instead)');
select throws_ok($$insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
                   select id, date '2026-11-01', 5,
                     'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/all-agents/Test_Grill/daily/20261101/20261101',
                     pg_temp.wsrc(), now() from ranking.wikipedia_article_links where title = 'Test Grill'$$,
                 '23514', null, 'a count that includes bots (all-agents) cannot be stored');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P2'), 'en', 'Test Grill', 101, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 '23505', null, 'one article belongs to one item');

select lives_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at, active)
                  values ('place', pg_temp.id('P1'), 'en', 'Test Grill Old', 102, 'geo+name', 10, pg_temp.wsrc(), now(), false)$$,
                'an inactive link may sit beside the active one');
select throws_ok($$update ranking.wikipedia_article_links set active = true where page_id = 102$$,
                 '23505', null, 'an item has one active link per language');
delete from ranking.wikipedia_article_links where page_id = 102;

-- 3. The kill switch -------------------------------------------------------------------------------
update public.sources set paused = true where key = 'wikipedia_pageviews';
select throws_ok($$insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
                   select id, date '2026-11-20', 5,
                     'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Test_Grill/daily/20261120/20261120',
                     pg_temp.wsrc(), now() from ranking.wikipedia_article_links where title = 'Test Grill'$$,
                 '55000', null, 'a paused source cannot write views');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P1'), 'sw', 'Test Grill', 202, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 '55000', null, 'a paused source cannot write links');
update public.sources set paused = false, opted_out = true where key = 'wikipedia_pageviews';
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P1'), 'sw', 'Test Grill', 202, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 '55000', null, 'an opted-out source cannot write links');
update public.sources set opted_out = false where key = 'wikipedia_pageviews';

-- 4. Opt-outs: a taken-down item or article never comes back -----------------------------------------
insert into ranking.wikipedia_optouts (kind, item_id, reason) values ('place', pg_temp.id('P2'), 'test');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P2'), 'en', 'Test Hidden Bar', 303, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 'P0001', null, 'an opted-out place is never linked');
insert into ranking.wikipedia_optouts (kind, lang, title, reason) values ('article', 'sw', 'Test Grill', 'test');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P1'), 'sw', 'Test Grill', 202, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 'P0001', null, 'an opted-out article is never linked');
insert into ranking.buzz_optouts (kind, id, reason) values ('place', pg_temp.id('P2'), 'test');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P2'), 'sw', 'Test Hidden Bar', 404, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 'P0001', null, 'a venue buzz opt-out is honoured');
insert into public.source_optouts (pattern, scope) values ('https://en.wikipedia.org/wiki/test_lounge', 'url');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P1'), 'en', 'Test Lounge', 505, 'geo+name', 10, pg_temp.wsrc(), now())$$,
                 'P0001', null, 'a URL opt-out is honoured');

-- What `takedown --place` does: delete the links (views go with them) and record the opt-out.
delete from ranking.wikipedia_article_links where kind = 'place' and item_id = pg_temp.id('P1');
insert into ranking.wikipedia_optouts (kind, item_id, reason) values ('place', pg_temp.id('P1'), 'takedown');
select is((select count(*) from ranking.wikipedia_views), 0::bigint, 'a takedown removes the views with the links');
select throws_ok($$insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                   values ('place', pg_temp.id('P1'), 'en', 'Test Grill', 101, 'geo+name', 40, pg_temp.wsrc(), now())$$,
                 'P0001', null, 'a taken-down place is not re-added by a later run');

-- 5. Purge ---------------------------------------------------------------------------------------
delete from ranking.wikipedia_optouts where kind = 'place' and item_id = pg_temp.id('P1');
insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
values ('place', pg_temp.id('P1'), 'en', 'Test Grill', 101, 'geo+name', 40, pg_temp.wsrc(), now());
insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
select id, date '2026-12-01', 3,
       'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Test_Grill/daily/20261201/20261201',
       pg_temp.wsrc(), now() from ranking.wikipedia_article_links where title = 'Test Grill';
select lives_ok($$select private.purge_source(pg_temp.wsrc())$$, 'the source can be purged');
select is((select count(*) from ranking.wikipedia_article_links where source_id = pg_temp.wsrc()), 0::bigint,
          'a purge deletes the source''s links');
select is((select count(*) from ranking.wikipedia_views where source_id = pg_temp.wsrc()), 0::bigint,
          'a purge deletes the source''s views');
select ok((select paused from public.sources where key = 'wikipedia_pageviews'), 'the source stays paused after a purge');

select * from finish();
rollback;
