-- pdttc: TikTok Creative Center trend counts (services/ingest/TIKTOK_TRENDS.md).
-- Made-up places, events and counts. Written without a database; owed to the server gate.
--   * a paused source cannot write (55000); a live one can, once per item, hashtag and day
--   * a taken-down item or hashtag is deleted and never stored again
--   * a buzz opt-out, a removed place and a held place are never stored
--   * a purge of the source deletes its rows
--   * no rights for public, anon or authenticated
begin;
select * from no_plan();

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused)
values ('tiktok_creative_center', 'site', 'TikTok Creative Center (public trend pages)',
        'https://ads.tiktok.com/business/creativecenter/#tiktok_creative_center', 'public_page', 4, true)
on conflict do nothing;
create temp table s as select id from public.sources where key = 'tiktok_creative_center';

insert into public.places (id, name, category, location, listing_status) values
  ('00000000-0000-4000-8000-0000000d7a01', 'Testplace Rooftop Lounge', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.79, -1.29), 4326)::extensions.geography, 'live'),
  ('00000000-0000-4000-8000-0000000d7a02', 'Testplace Gone Garden Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.78, -1.28), 4326)::extensions.geography, 'removed'),
  ('00000000-0000-4000-8000-0000000d7a03', 'Testplace Quiet Cafe', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.77, -1.27), 4326)::extensions.geography, 'live'),
  ('00000000-0000-4000-8000-0000000d7a04', 'Testplace Held Pub', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.76, -1.26), 4326)::extensions.geography, 'live');
insert into public.events (id, title, category, starts_at, listing_status, place_id, city_id)
select '00000000-0000-4000-8000-0000000d7e01', 'Testplace Jazz Night', 'events', now() + interval '3 days', 'live',
       '00000000-0000-4000-8000-0000000d7a01', c.id from public.cities c where c.slug = 'nairobi';
insert into public.takedown_requests (channel, scope, targets)
values ('email', 'item', '[{"table": "places", "id": "00000000-0000-4000-8000-0000000d7a04"}]');

create or replace function pg_temp.put(item uuid, k text, tag text, n bigint) returns void language sql as $$
  insert into ranking.tiktok_trend_counts (kind, item_id, hashtag, country, day, posts, rank, page_url, source_id, fetched_at)
  values (k, item, tag, 'KE', current_date, n, 1, 'https://ads.tiktok.com/business/creativecenter/test-page',
          (select id from s), now())
  on conflict (kind, item_id, hashtag, day) do update set posts = excluded.posts, fetched_at = excluded.fetched_at
$$;

-- The source switch.
select throws_ok($$ select pg_temp.put('00000000-0000-4000-8000-0000000d7a01', 'place', 'testplacerooftoplounge', 10) $$,
                 '55000', null, 'a paused source cannot write trend counts');
update public.sources set paused = false where id = (select id from s);

select lives_ok($$ select pg_temp.put('00000000-0000-4000-8000-0000000d7a01', 'place', 'testplacerooftoplounge', 10) $$,
                'a live source writes a row');
select lives_ok($$ select pg_temp.put('00000000-0000-4000-8000-0000000d7a01', 'place', 'testplacerooftoplounge', 12) $$,
                'a rerun updates the row');
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacerooftoplounge'), 1,
          'one row per item, hashtag and day');
select is((select posts from ranking.tiktok_trend_counts where hashtag = 'testplacerooftoplounge'), 12::bigint,
          'the rerun''s count is kept');
select lives_ok($$ select pg_temp.put('00000000-0000-4000-8000-0000000d7e01', 'event', 'testplacejazznight', 5) $$,
                'an upcoming live event is stored');

-- Never stored: removed, held, buzz opt-out.
select pg_temp.put('00000000-0000-4000-8000-0000000d7a02', 'place', 'testplacegonegardenbar', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacegonegardenbar'), 0,
          'a removed place is never stored');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a04', 'place', 'testplaceheldpub', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplaceheldpub'), 0,
          'a place under an open takedown is never stored');
insert into ranking.buzz_optouts (kind, id, reason) values ('place', '00000000-0000-4000-8000-0000000d7a03', 'test');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a03', 'place', 'testplacequietcafe', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacequietcafe'), 0,
          'a venue that opted out of buzz is never stored');

-- Bad values cannot pass.
select throws_ok($$ insert into ranking.tiktok_trend_counts (kind, item_id, hashtag, country, day, posts, page_url, source_id, fetched_at)
                    values ('place', '00000000-0000-4000-8000-0000000d7a01', '@someone', 'KE', current_date, 1,
                            'https://ads.tiktok.com/x', (select id from s), now()) $$,
                 '23514', null, 'a handle cannot be stored as a hashtag');
select throws_ok($$ insert into ranking.tiktok_trend_counts (kind, item_id, hashtag, country, day, posts, page_url, source_id, fetched_at)
                    values ('place', '00000000-0000-4000-8000-0000000d7a01', 'abc', 'KE', current_date, 1,
                            'https://example.com/x', (select id from s), now()) $$,
                 '23514', null, 'the page URL must be on ads.tiktok.com');

-- Takedown: rows go, and never come back.
select is((ranking.tiktok_trend_takedown('place', '00000000-0000-4000-8000-0000000d7a01') ->> 'deleted')::int, 1,
          'takedown of a place deletes its rows');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a01', 'place', 'testplacerooftoplounge', 99);
select is((select count(*)::int from ranking.tiktok_trend_counts where kind = 'place'
             and item_id = '00000000-0000-4000-8000-0000000d7a01'), 0, 'a taken-down place is never added again');
select is((ranking.tiktok_trend_takedown('hashtag', '#TestplaceJazzNight') ->> 'deleted')::int, 1,
          'takedown of a hashtag deletes its rows');
select pg_temp.put('00000000-0000-4000-8000-0000000d7e01', 'event', 'testplacejazznight', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacejazznight'), 0,
          'a taken-down hashtag is never added again');


-- Venue opt-outs of every kind (id, outside id, name, domain, handle; source_optouts and discovery_optouts).
insert into public.places (id, name, category, location, listing_status, website, instagram) values
  ('00000000-0000-4000-8000-0000000d7a05', 'Testplace Name Optout Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.75, -1.25), 4326)::extensions.geography, 'live',
   'https://www.testplace-domain.invalid/x', 'https://instagram.com/testplace_handle'),
  ('00000000-0000-4000-8000-0000000d7a06', 'Testplace Discovery Optout Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.74, -1.24), 4326)::extensions.geography, 'live', null, null),
  ('00000000-0000-4000-8000-0000000d7a07', 'Testplace Domain Optout Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.73, -1.23), 4326)::extensions.geography, 'live',
   'https://www.testplace-domain.invalid/x', null);
select ok(not ranking.tiktok_venue_opted_out('00000000-0000-4000-8000-0000000d7a05'), 'no opt-out yet');
insert into public.source_optouts (pattern, scope) values ('Testplace  NAME optout bar', 'venue');
select ok(ranking.tiktok_venue_opted_out('00000000-0000-4000-8000-0000000d7a05'), 'a name opt-out is found');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a05', 'place', 'testplacenameoptoutbar', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacenameoptoutbar'), 0,
          'a name-opted-out place is never stored');
insert into public.discovery_optouts (kind, value) values ('place_ids', '00000000-0000-4000-8000-0000000d7a06');
select ok(ranking.tiktok_venue_opted_out('00000000-0000-4000-8000-0000000d7a06'), 'a discovery_optouts place id is found');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a06', 'place', 'testplacediscoveryoptoutbar', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacediscoveryoptoutbar'), 0,
          'a discovery-opted-out place is never stored');
select ok(not ranking.tiktok_venue_opted_out('00000000-0000-4000-8000-0000000d7a07'), 'domain not opted out yet');
insert into public.source_optouts (pattern, scope) values ('testplace-domain.invalid', 'domain');
select ok(ranking.tiktok_venue_opted_out('00000000-0000-4000-8000-0000000d7a07'), 'a domain opt-out is found');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a07', 'place', 'testplacedomainoptoutbar', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacedomainoptoutbar'), 0,
          'a domain-opted-out place is never stored');

-- Rows already stored go when the item is removed, held or opts out; other items' rows stay.
insert into public.places (id, name, category, location, listing_status) values
  ('00000000-0000-4000-8000-0000000d7a08', 'Testplace Later Removed Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.72, -1.22), 4326)::extensions.geography, 'live'),
  ('00000000-0000-4000-8000-0000000d7a09', 'Testplace Later Held Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.71, -1.21), 4326)::extensions.geography, 'live'),
  ('00000000-0000-4000-8000-0000000d7a0a', 'Testplace Later Optout Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.70, -1.20), 4326)::extensions.geography, 'live'),
  ('00000000-0000-4000-8000-0000000d7a0b', 'Testplace Stays Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.69, -1.19), 4326)::extensions.geography, 'live');
select pg_temp.put('00000000-0000-4000-8000-0000000d7a08', 'place', 'testplacelaterremovedbar', 5);
select pg_temp.put('00000000-0000-4000-8000-0000000d7a09', 'place', 'testplacelaterheldbar', 5);
select pg_temp.put('00000000-0000-4000-8000-0000000d7a0a', 'place', 'testplacelateroptoutbar', 5);
select pg_temp.put('00000000-0000-4000-8000-0000000d7a0b', 'place', 'testplacestaysbar', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag like 'testplacelater%' or hashtag = 'testplacestaysbar'), 4,
          'four rows before the removals');
update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000d7a08';
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacelaterremovedbar'), 0,
          'removing a place deletes its rows');
insert into public.takedown_requests (channel, scope, targets)
values ('email', 'item', '[{"table": "places", "id": "00000000-0000-4000-8000-0000000d7a09"}]');
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacelaterheldbar'), 0,
          'a takedown request that covers a place deletes its rows');
insert into public.source_optouts (pattern, scope) values ('Testplace Later Optout Bar', 'venue');
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacelateroptoutbar'), 0,
          'a venue opt-out deletes its rows');
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacestaysbar'), 1,
          'other items'' rows stay');
-- A removed event stays removed (events_keep_removed), so this uses a throwaway event; d7e01 is never removed.
insert into public.events (id, title, category, starts_at, listing_status, place_id, city_id)
select '00000000-0000-4000-8000-0000000d7e02', 'Testplace Throwaway Night', 'events', now() + interval '4 days', 'live',
       '00000000-0000-4000-8000-0000000d7a01', c.id from public.cities c where c.slug = 'nairobi';
select pg_temp.put('00000000-0000-4000-8000-0000000d7e02', 'event', 'testplacethrowawaynight', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacethrowawaynight'), 1,
          'the throwaway event has a row before it is removed');
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000d7e02';
select is((select count(*)::int from ranking.tiktok_trend_counts where hashtag = 'testplacethrowawaynight'), 0,
          'removing an event deletes its rows');
delete from ranking.tiktok_trend_counts where hashtag = 'testplacestaysbar';

-- Purge.
select pg_temp.put('00000000-0000-4000-8000-0000000d7e01', 'event', 'testplacejazznightnairobi', 5);
select is((select count(*)::int from ranking.tiktok_trend_counts), 1, 'one row before the purge');
select lives_ok($$ select private.purge_source((select id from s)) $$, 'the source is purged');
select is((select count(*)::int from ranking.tiktok_trend_counts), 0, 'a purge deletes the source''s rows');

-- Rights.
select ok(not has_table_privilege('anon', 'ranking.tiktok_trend_counts', 'select'), 'anon cannot read trend counts');
select ok(not has_table_privilege('authenticated', 'ranking.tiktok_trend_counts', 'select'),
          'signed-in users cannot read trend counts');
select ok(not has_table_privilege('authenticated', 'ranking.tiktok_trend_optouts', 'select'),
          'signed-in users cannot read the opt-outs');
select ok(not has_function_privilege('authenticated', 'ranking.tiktok_trend_takedown(text, text, uuid)', 'execute'),
          'signed-in users cannot run a takedown');
select ok((select relrowsecurity from pg_class where oid = 'ranking.tiktok_trend_counts'::regclass),
          'row-level security is on');

-- The service key has no direct right on either table; it goes through the functions (pxrankreds).
select ok(not has_table_privilege('service_role', 'ranking.tiktok_trend_counts', 'select, insert, update, delete')
          and not has_table_privilege('service_role', 'ranking.tiktok_trend_optouts', 'select, insert, update, delete'),
          'the service key has no direct right on either table');
update public.sources set paused = false where id = (select id from s);
select pg_temp.put('00000000-0000-4000-8000-0000000d7e01', 'event', 'testplaceservicekey', 5);
grant select on s to service_role;
set local role service_role;
select throws_ok($$ select 1 from ranking.tiktok_trend_counts $$, '42501', null,
                 'the service key cannot read trend counts directly');
select is(ranking.tiktok_trend_takedown('hashtag', 'testplaceservicekey') ->> 'deleted', '1',
          'the service key takes a hashtag down through the function');
select lives_ok($$ select private.purge_source((select id from s)) $$, 'the service key can still purge the source');
reset role;

select * from finish();
rollback;
