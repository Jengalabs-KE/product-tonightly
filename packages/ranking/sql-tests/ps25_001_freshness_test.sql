-- ps25 (docs/product/23): events drop at start time in feeds and search, Takes older than 90 days
-- leave the feeds (but stay in the table: the place page and ratings read them), and feeds take an
-- optional area_id. Made-up city, areas, places, events and people only; everything is rolled back.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9250-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.feed_has(f text, req jsonb, item uuid) returns boolean language sql stable as $$
  select exists (select 1 from ranking.feed(null, f, req) x where x.id = item) $$;
create or replace function pg_temp.search_has(req jsonb, item uuid) returns boolean language sql stable as $$
  select exists (select 1 from ranking.search(null, req) x where x.id = item) $$;

-- A made-up city with two areas, and a third area in another city (Nairobi).
insert into public.cities (id, slug, name, country, time_zone, currency, centre)
values (pg_temp.tid('1'), 'ps25-test', 'Test Fresh City', 'KE', 'Africa/Nairobi', 'KES',
        extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography);
insert into public.areas (id, city_id, slug, name) values
  (pg_temp.tid('11'), pg_temp.tid('1'), 'test-north', 'Test North'),
  (pg_temp.tid('12'), pg_temp.tid('1'), 'test-south', 'Test South');

insert into public.places (id, name, category, location, listing_status, status, source_ids, city_id, area_id) values
  (pg_temp.tid('21'), 'Test North Hall', 'food', extensions.st_setsrid(extensions.st_makepoint(36.800, -1.260), 4326)::extensions.geography, 'live', 'open', '{}', pg_temp.tid('1'), pg_temp.tid('11')),
  (pg_temp.tid('22'), 'Test South Hall', 'food', extensions.st_setsrid(extensions.st_makepoint(36.801, -1.261), 4326)::extensions.geography, 'live', 'open', '{}', pg_temp.tid('1'), pg_temp.tid('12'));
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status, city_id, label) values
  (pg_temp.tid('31'), pg_temp.tid('21'), 'Test Started Forum', 'business', now() - interval '1 minute', now() + interval '3 hours', 'scheduled', 'live', pg_temp.tid('1'), 'verified'),
  (pg_temp.tid('32'), pg_temp.tid('21'), 'Test Soon Forum', 'business', now() + interval '1 minute', now() + interval '3 hours', 'scheduled', 'live', pg_temp.tid('1'), 'verified'),
  (pg_temp.tid('33'), pg_temp.tid('22'), 'Test South Forum', 'business', now() + interval '2 hours', now() + interval '5 hours', 'scheduled', 'live', pg_temp.tid('1'), 'verified');
select ok(ranking.refresh_places(array[pg_temp.tid('21'), pg_temp.tid('22')]) >= 2, 'place documents written');
select ok(ranking.refresh_events(array[pg_temp.tid('31'), pg_temp.tid('32'), pg_temp.tid('33')]) >= 3, 'event documents written');

-- 1. The numbers ---------------------------------------------------------------------------------------------
select is(ranking.take_max_age(), interval '90 days', 'Takes and user photos: 90 days');
select is(ranking.in_area(pg_temp.tid('11'), null), true, 'no area asked for: every area');
select is(ranking.feed_areas(ranking.context(null, '{"city":"ps25-test"}'), '{}'), null::uuid[], 'no area_id: no narrowing');
select is(ranking.feed_areas(ranking.context(null, '{"city":"ps25-test"}'),
          jsonb_build_object('area_id', (select id from public.areas where slug = 'westlands' limit 1))), '{}'::uuid[],
          'an area of another city matches nothing');

-- 2. Events drop at start time (feeds read ranking.event_pool) ------------------------------------------------
select is((select count(*)::int from ranking.event_pool(ranking.context(null, '{"city":"ps25-test"}'), now(), now() + interval '1 day') x
            where (x.e).id = pg_temp.tid('31')), 0, 'event_pool: an event that started a minute ago is gone');
select is((select count(*)::int from ranking.event_pool(ranking.context(null, '{"city":"ps25-test"}'), now(), now() + interval '1 day') x
            where (x.e).id = pg_temp.tid('32')), 1, 'event_pool: an event starting in a minute is there');
select ok(not pg_temp.feed_has('business_this_month', '{"city":"ps25-test"}', pg_temp.tid('31')), 'feed: a started event is not shown');
select ok(pg_temp.feed_has('business_this_month', '{"city":"ps25-test"}', pg_temp.tid('32')), 'feed: an event about to start is shown');

-- 3. Search: the start-time rule by default; an explicit range is honoured ----------------------------------------
select ok(not pg_temp.search_has('{"city":"ps25-test","kinds":["event"]}', pg_temp.tid('31')), 'search: a started event is not shown');
select ok(pg_temp.search_has('{"city":"ps25-test","kinds":["event"]}', pg_temp.tid('32')), 'search: an event about to start is shown');
select ok(pg_temp.search_has(jsonb_build_object('city', 'ps25-test', 'kinds', '["event"]'::jsonb,
            'filters', jsonb_build_object('from', now() - interval '1 hour', 'to', now() + interval '1 day')), pg_temp.tid('31')),
          'search: a caller''s explicit range still gets an event on during it');
select ok(not pg_temp.search_has('{"city":"ps25-test","q":"started forum","kinds":["event"]}', pg_temp.tid('31')),
          'search by words: a started event is not shown');

-- 4. Area narrows feeds; leaving it out changes nothing -------------------------------------------------------
select ok(pg_temp.feed_has('business_this_month', jsonb_build_object('city', 'ps25-test', 'area_id', pg_temp.tid('11')), pg_temp.tid('32')),
          'events in the area are kept');
select ok(not pg_temp.feed_has('business_this_month', jsonb_build_object('city', 'ps25-test', 'area_id', pg_temp.tid('11')), pg_temp.tid('33')),
          'events in another area are left out');
select ok(pg_temp.feed_has('business_this_month', '{"city":"ps25-test"}', pg_temp.tid('33')), 'no area: every event');
select is((select count(*)::int from ranking.feed(null, 'business_this_month',
            jsonb_build_object('city', 'ps25-test', 'area_id', (select id from public.areas where slug = 'westlands' limit 1)))), 0,
          'an area of another city gives an empty feed');
select ok(pg_temp.feed_has('nearby', jsonb_build_object('city', 'ps25-test', 'lat', -1.26, 'lng', 36.80, 'radius_km', 5, 'area_id', pg_temp.tid('11')), pg_temp.tid('21')),
          'nearby: a place in the area is kept');
select ok(not pg_temp.feed_has('nearby', jsonb_build_object('city', 'ps25-test', 'lat', -1.26, 'lng', 36.80, 'radius_km', 5, 'area_id', pg_temp.tid('11')), pg_temp.tid('22')),
          'nearby: a place in another area is left out');
select ok(pg_temp.feed_has('nearby', '{"city":"ps25-test","lat":-1.26,"lng":36.80,"radius_km":5}', pg_temp.tid('22')),
          'nearby with no area: every place');

-- 4b. For You with an area far from the person (review finding 4) --------------------------------------------------
-- A third area about 44 km east of the person, with one old place (not new, not picked, not rising).
insert into public.areas (id, city_id, slug, name) values (pg_temp.tid('13'), pg_temp.tid('1'), 'test-far', 'Test Far');
insert into public.places (id, name, category, location, listing_status, status, source_ids, city_id, area_id, first_seen) values
  (pg_temp.tid('23'), 'Test Far Hall', 'food', extensions.st_setsrid(extensions.st_makepoint(37.20, -1.26), 4326)::extensions.geography, 'live', 'open', '{}', pg_temp.tid('1'), pg_temp.tid('13'), now() - interval '300 days');
select ok(ranking.refresh_places(array[pg_temp.tid('23')]) >= 1, 'the far place document is written');
select ok(pg_temp.feed_has('for_you', jsonb_build_object('city', 'ps25-test', 'lat', -1.26, 'lng', 36.80, 'area_id', pg_temp.tid('13')), pg_temp.tid('23')),
          'For You with an area over 20 km away: the area''s place is there');
select ok(not pg_temp.feed_has('for_you', jsonb_build_object('city', 'ps25-test', 'lat', -1.26, 'lng', 36.80, 'area_id', pg_temp.tid('13')), pg_temp.tid('21')),
          'For You with that area: places of other areas are left out');
select ok(not pg_temp.feed_has('for_you', '{"city":"ps25-test","lat":-1.26,"lng":36.80}', pg_temp.tid('23')),
          'For You with no area: the candidates are as before (the far old place is not one)');
select ok(pg_temp.feed_has('for_you', '{"city":"ps25-test","lat":-1.26,"lng":36.80}', pg_temp.tid('21')),
          'For You with no area: a place near the person is still there');

-- 5. Takes older than 90 days leave the feeds, and stay in the table ------------------------------------------
insert into public.user_profiles (user_id) values (pg_temp.uid('alice')), (pg_temp.uid('bob')), (pg_temp.uid('carol'))
on conflict (user_id) do nothing;
update public.user_profiles set privacy = '{"visits":"everyone","takes":"everyone","plans":"friends","hide_from_search":false}'
 where user_id in (pg_temp.uid('alice'), pg_temp.uid('bob'), pg_temp.uid('carol'));
insert into public.follows (follower_id, followed_id) values
  (pg_temp.uid('bob'), pg_temp.uid('alice')), (pg_temp.uid('bob'), pg_temp.uid('carol'))
on conflict do nothing;
insert into public.takes (id, author_id, place_id, overall, body, status, created_at) values
  (pg_temp.tid('41'), pg_temp.uid('alice'), pg_temp.tid('21'), 5, 'Lovely made-up hall', 'live', now() - interval '89 days'),
  (pg_temp.tid('42'), pg_temp.uid('alice'), pg_temp.tid('21'), 4, 'Still lovely, long ago', 'live', now() - interval '91 days');
-- A friend's recent reaction used to lift any Take into the Friends feed, whatever its age.
insert into public.take_reactions (take_id, user_id, kind) values
  (pg_temp.tid('41'), pg_temp.uid('carol'), 'helpful'), (pg_temp.tid('42'), pg_temp.uid('carol'), 'helpful');
select ok(exists (select 1 from ranking.feed(pg_temp.uid('bob'), 'friends', '{}') x where x.id = pg_temp.tid('41')),
          'Friends: a Take of 89 days is shown');
select ok(not exists (select 1 from ranking.feed(pg_temp.uid('bob'), 'friends', '{}') x where x.id = pg_temp.tid('42')),
          'Friends: a Take of 91 days is not');
select is((select count(*)::int from public.takes where place_id = pg_temp.tid('21') and status = 'live'), 2,
          'nothing is deleted: the place page still has both Takes');
select ok(exists (select 1 from ranking.feed(pg_temp.uid('bob'), 'friends', jsonb_build_object('city', 'ps25-test', 'area_id', pg_temp.tid('11'))) x where x.id = pg_temp.tid('41')),
          'Friends with an area: a Take on a place in it is kept');
select ok(not exists (select 1 from ranking.feed(pg_temp.uid('bob'), 'friends', jsonb_build_object('city', 'ps25-test', 'area_id', pg_temp.tid('12'))) x where x.id = pg_temp.tid('41')),
          'Friends with another area: it is left out');
select ok(not exists (select 1 from ranking.feed(pg_temp.uid('bob'), 'friends', jsonb_build_object('area_id', pg_temp.tid('11'))) x where x.id = pg_temp.tid('41')),
          'Friends with an area of another city than the one asked for: nothing');

-- 6. Search keeps the going-out rule: an everyday place comes back only when 'other' is asked --------------------
insert into public.places (id, name, category, subcategory, location, listing_status, status, source_ids, city_id, area_id) values
  (pg_temp.tid('24'), 'Test Corner Grocer', 'other', 'supermarket', extensions.st_setsrid(extensions.st_makepoint(36.800, -1.260), 4326)::extensions.geography, 'live', 'open', '{}', pg_temp.tid('1'), pg_temp.tid('11'));
select ok(ranking.refresh_places(array[pg_temp.tid('24')]) >= 1, 'the everyday place document is written');
select ok(pg_temp.search_has('{"city":"ps25-test","kinds":["place"]}', pg_temp.tid('21')), 'search: a going-out place is shown');
select ok(not pg_temp.search_has('{"city":"ps25-test","kinds":["place"]}', pg_temp.tid('24')), 'search: an everyday place is not shown');
select ok(not pg_temp.search_has('{"city":"ps25-test","kinds":["place"],"q":"corner grocer"}', pg_temp.tid('24')),
          'search by its name: an everyday place is not shown');
select ok(not pg_temp.search_has('{"city":"ps25-test","kinds":["place"],"filters":{"categories":["food"]}}', pg_temp.tid('24')),
          'search with a going-out category: an everyday place is not shown');
select ok(pg_temp.search_has('{"city":"ps25-test","kinds":["place"],"filters":{"categories":["other"]}}', pg_temp.tid('24')),
          'search for ''other'': the everyday place is shown');
select ok(pg_temp.search_has('{"city":"ps25-test","kinds":["place"],"q":"corner grocer","filters":{"categories":["other"]}}', pg_temp.tid('24')),
          'search for ''other'' by its name: the everyday place is shown');

select * from finish();
rollback;
