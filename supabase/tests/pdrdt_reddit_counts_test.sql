-- pdrdt: Reddit mention counts. Row-level security and grants, the checks that keep text out, the paused-source
-- switch, and that purge, opt-out and takedown remove the counts. Made-up sources and items only. Rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Fixtures: one Reddit counts source (public.sources + discovery_sources) and three discovery items.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability)
values ('reddit:testcity', 'feed', 'Discovery: reddit:testcity', 'discovery:reddit:testcity', 'public_page', 2, 0.5);
create temp table rs as select id from public.sources where key = 'reddit:testcity';
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref)
values ('reddit:testcity', 'reddit_counts', 'curated_social', 'reddit-data-api-terms', (select id from rs));
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen, last_checked)
values ('plc_rc_a', 'place', 'Made Up Lounge', 'nightlife', 'open', 0.9, 'publish', 'live', '{}', now(), now()),
       ('plc_rc_b', 'place', 'Invented Rooftop Bar', 'nightlife', 'open', 0.9, 'publish', 'live', '{}', now(), now()),
       ('evt_rc_c', 'event', 'Fictional Jazz Picnic', 'music', 'scheduled', 0.9, 'publish', 'live', '{}', now(), now());

create or replace function pg_temp.add(p_item text, p_day date, p_n int default 1) returns void language sql as $$
  insert into public.reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions, endpoint,
                                            licence_class, fetched_at)
  values ('reddit:testcity', (select id from rs), case when p_item like 'evt_%' then 'event' else 'place' end, p_item,
          'Nairobi', p_day, p_n, '/r/Nairobi/new', 'public_page', now()) $$;
create or replace function pg_temp.n(p_where text default 'true') returns bigint language plpgsql as $$
declare n bigint;
begin execute 'select count(*) from public.reddit_mention_counts where ' || p_where into n; return n; end $$;

-- 1. Rights ------------------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.reddit_mention_counts'::regclass), 'row-level security is on');
select ok(not has_any_column_privilege('anon', 'public.reddit_mention_counts', 'SELECT')
          and not has_any_column_privilege('authenticated', 'public.reddit_mention_counts', 'SELECT'),
          'no app role can read the counts');
select is(pg_temp.try('carol', $$ insert into public.reddit_mention_counts default values $$), '42501', 'a signed-in user cannot write');
select is(pg_temp.try('anon', $$ delete from public.reddit_mention_counts $$), '42501', 'a visitor cannot delete');
select ok(has_table_privilege('tonightly_discovery', 'public.reddit_mention_counts', 'INSERT')
          and has_table_privilege('tonightly_discovery', 'public.reddit_mention_counts', 'DELETE'),
          'the discovery writer can write and delete counts');
select is((select count(*)::int from pg_policies where tablename = 'reddit_mention_counts' and 'tonightly_discovery' = any (roles)), 1,
          'the writer has its own policy');

-- 2. The writer's role can write a count (as the job does) --------------------------------------------------
set local role tonightly_discovery;
select lives_ok($$ insert into public.reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions,
                   endpoint, licence_class, fetched_at)
                   values ('reddit:testcity', (select id from public.sources where key = 'reddit:testcity'), 'place', 'plc_rc_a',
                           'Nairobi', current_date, 1, '/r/Nairobi/new', 'public_page', now()) $$,
                'the writer role inserts a count');
select lives_ok($$ delete from public.reddit_mention_counts where source_key = 'reddit:testcity' and day = current_date $$,
                'the writer role replaces a day (delete then insert, the re-run rule)');
reset role;

-- 3. Only counts: text, links, ids and unknown items are refused ------------------------------------------------
select throws_ok($$ insert into public.reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions,
                    endpoint, licence_class, fetched_at) values ('reddit:testcity', (select id from rs), 'place', 'plc_unknown',
                    'Nairobi', current_date, 1, '/r/Nairobi/new', 'public_page', now()) $$,
                 '23503', null, 'a count for an item we do not know is refused (nothing new from a mention)');
select throws_ok($$ insert into public.reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions,
                    endpoint, licence_class, fetched_at) values ('reddit:testcity', (select id from rs), 'place', 'plc_rc_a',
                    'Nairobi', current_date, 1, '/r/Nairobi/comments/abc123/some_title/', 'public_page', now()) $$,
                 '23514', null, 'a post link in the endpoint is refused');
select throws_ok($$ insert into public.reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions,
                    endpoint, licence_class, fetched_at) values ('reddit:testcity', (select id from rs), 'place', 'plc_rc_a',
                    'u/someone said hi', current_date, 1, '/r/Nairobi/new', 'public_page', now()) $$,
                 '23514', null, 'text in the subreddit column is refused');
select throws_ok($$ select pg_temp.add('plc_rc_a', current_date, 0) $$, '23514', null, 'a zero count is not stored');
select ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reddit_mention_counts'
                      and column_name ~ '(author|user|title|text|body|url|link|permalink|post|comment)'),
          'no column can hold a person, a post or its text');

-- 4. Takedown of an item removes its counts ------------------------------------------------------------------
select pg_temp.add('plc_rc_a', current_date - 1), pg_temp.add('plc_rc_b', current_date - 1, 3), pg_temp.add('evt_rc_c', current_date, 2);
update public.discovery_items set visibility = 'taken_down' where id = 'plc_rc_a';
select is(pg_temp.n($$ item_id = 'plc_rc_a' $$), 0::bigint, 'a takedown removes the item''s counts');
select is(pg_temp.n(), 2::bigint, 'other items keep theirs');

-- 5. A paused source refuses new counts ----------------------------------------------------------------------
update public.sources set paused = true where id = (select id from rs);
select throws_ok($$ select pg_temp.add('plc_rc_b', current_date) $$, '55000', null, 'a paused source refuses new counts');
update public.sources set paused = false where id = (select id from rs);

-- 6. The CLI's kill switch (discovery_sources.opted_out) removes every count of the source ------------------------
update public.discovery_sources set opted_out = true where id = 'reddit:testcity';
select is(pg_temp.n(), 0::bigint, 'purge-source (opt-out of the discovery source) removes every count');
update public.discovery_sources set opted_out = false where id = 'reddit:testcity';

-- 7. private.purge_source removes every count of the source ----------------------------------------------------
select pg_temp.add('plc_rc_b', current_date - 1, 3), pg_temp.add('evt_rc_c', current_date, 2);
select is(pg_temp.n(), 2::bigint, 'counts are back before the purge');
select lives_ok($$ select private.purge_source((select id from rs)) $$, 'the purge runs');
select is(pg_temp.n(), 0::bigint, 'private.purge_source removes every count of the source');
select throws_ok($$ select pg_temp.add('plc_rc_b', current_date) $$, '55000', null, 'and the purged (paused) source takes no new count');

select * from finish();
rollback;
