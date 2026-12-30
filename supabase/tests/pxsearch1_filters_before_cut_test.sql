-- pxsearch1: a filtered search is whole, also in a big city. A made-up town with 5,200 places near the
-- centre that miss each filter, and the few that match it 20 km out. Every list must hold exactly those
-- few. Made-up places only; everything rolls back. Run: pnpm exec supabase test db (needs the local stack).
begin;
select * from no_plan();

insert into public.cities (slug, name, country, time_zone, currency, centre)
values ('pxs-town', 'Test Big Town', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography);
insert into public.areas (city_id, slug, name) select id, 'pxs-area', 'Test Big Area' from public.cities where slug = 'pxs-town';

-- grp: near (misses every filter), mid (600 with a price band of 3), far (12 that match everything),
-- and three that nobody may see: hidden, not checked yet, and a made-up venue that was taken away.
create temp table town as
select gen_random_uuid() as id, g.grp, i,
       extensions.st_setsrid(extensions.st_makepoint(35.3 + case g.grp when 'near' then (i % 100) * 0.0002 when 'mid' then 0.10 + (i % 100) * 0.0001 else 0.18 + i * 0.0001 end,
                                                     0.5 + (i / 100) * 0.0002), 4326)::extensions.geography as spot
from (values ('near', 5200), ('mid', 600), ('far', 12), ('hidden', 1), ('candidate', 1), ('demo', 1)) g(grp, n), generate_series(1, g.n) i;
grant select on town to service_role;

insert into public.places (id, name, category, subcategory, location, locality, listing_status, status, source_ids, hours,
                           price_band, price_per_head_minor, currency, booking_method, group_capacity, first_seen)
select id, 'Test ' || initcap(grp) || ' ' || i || case when grp = 'demo' then ' (demo)' else '' end, 'food',
       'cafe', spot,
       case when grp in ('near', 'mid') then null else 'Lantern' end,
       case when grp in ('hidden', 'candidate') then grp else 'live' end, 'open', '{}',
       case when grp not in ('near', 'mid') then '{"0":["00:00-24:00"],"1":["00:00-24:00"],"2":["00:00-24:00"],"3":["00:00-24:00"],"4":["00:00-24:00"],"5":["00:00-24:00"],"6":["00:00-24:00"]}'::jsonb end,
       case grp when 'near' then 4 when 'mid' then 3 else 2 end, case when grp in ('near', 'mid') then 900000 else 100000 end, 'KES',
       case when grp in ('near', 'mid') then 'walk_in' else 'whatsapp' end, case when grp in ('near', 'mid') then 2 else 200 end, now() - interval '100 days'
from town;
update public.places p set city_id = a.city_id, area_id = a.id from public.areas a, town t where a.slug = 'pxs-area' and p.id = t.id;
insert into public.demo_venues (place_id, script, added_by) select id, 'confirms', 'script' from town where grp = 'demo';
update public.places set listing_status = 'hidden' where id = (select id from town where grp = 'demo');
-- Everybody has the tags, so a tag alone does not leave out the near ones; "can book" beside it does.
insert into public.place_tags (place_id, tag_id, origin, count)
select t.id, g.id, case g.slug when 'chill' then 'takes' else 'venue' end, 1 from town t join public.tags g on g.slug in ('chill', 'live-music');
-- Only the near ones are tagged with the word "lantern"; the others are found by their neighbourhood.
insert into public.tags (slug, label, tag_group, status) values ('pxs-lantern', 'Lantern', 'vibe', 'shared');
insert into public.place_tags (place_id, tag_id, origin, count)
select t.id, g.id, 'venue', 1 from town t join public.tags g on g.slug = 'pxs-lantern' where t.grp in ('near', 'mid');
select ranking.refresh_dirty(100000);
update ranking.place_docs d
   set diet_yes = '{halal}', allergen_safe = '{peanut}', diet_no = case when t.grp in ('near', 'mid') then '{vegan}'::text[] else '{}' end,
       own_rating = case when t.grp in ('near', 'mid') then 3 else 4.6 end, own_weight = 9, take_count = 9
  from town t where t.id = d.place_id;
-- Closest in meaning: 100 of the near ones, then the far ones.
create or replace function pg_temp.vec(x real, y real) returns text language sql immutable as $$
  select '[' || x || ',' || y || repeat(',0', 1022) || ']' $$;
update ranking.place_docs d set embedding = pg_temp.vec(1, case when t.grp = 'near' then 0 else 0.4 end)::extensions.vector(1024)
  from town t where t.id = d.place_id and (t.grp not in ('near', 'mid') or (t.grp = 'near' and t.i <= 100));
analyze public.places; analyze ranking.place_docs; analyze public.place_tags;

-- One screenful, as the API asks for it.
create or replace function pg_temp.find(filters jsonb, more jsonb default '{}') returns setof uuid language sql as $$
  select s.id from ranking.search(null, jsonb_build_object('city', 'pxs-town', 'kinds', '["place"]'::jsonb, 'limit', 50, 'filters', filters) || more) s $$;
-- The list is the 12 far ones, no more and no fewer.
create or replace function pg_temp.whole(filters jsonb, what text, more jsonb default '{}') returns text language sql as $$
  select set_eq(format('select * from pg_temp.find(%L, %L)', filters, more), 'select id from town where grp = ''far''', what) $$;
create or replace function pg_temp.area() returns text language sql as $$ select id::text from public.areas where slug = 'pxs-area' $$;

do $$ begin
  if (select count(*) from ranking.place_docs d join town t on t.id = d.place_id) <> 5815 then raise exception 'the made-up town is not ready'; end if;
end $$;

-- 1. Filters the near places miss, each alone ---------------------------------------------------------
select pg_temp.whole('{"bookable": true}', 'can book: every match, however far');
select pg_temp.whole('{"max_price_minor": 150000}', 'price a head: every match');
select pg_temp.whole('{"max_price_band": 2}', 'price band: every match');
select pg_temp.whole('{"min_rating": 4}', 'rating: every match');
select pg_temp.whole('{"open_now": true}', 'open now: every match');
select pg_temp.whole('{}', 'the group''s size: every match', '{"limits": {"group_size": 10}}');
select pg_temp.whole('{}', 'a budget: every match', '{"limits": {"max_price_minor": 200000}}');
select pg_temp.whole('{}', 'a diet: every match', '{"limits": {"diets": ["vegan"]}}');

-- 2. Filters that everybody meets, each beside "can book" ------------------------------------------------
select pg_temp.whole('{"bookable": true, "categories": ["food"]}', 'category and can book');
select pg_temp.whole('{"bookable": true, "tags_all": ["live-music"]}', 'tag and can book');
select pg_temp.whole('{"bookable": true, "vibes": ["chill"]}', 'vibe and can book');
select pg_temp.whole(jsonb_build_object('bookable', true, 'area_ids', jsonb_build_array(pg_temp.area())), 'area and can book');
select pg_temp.whole('{"bookable": true, "radius_km": 40}', 'distance and can book');
select pg_temp.whole('{"bookable": true, "max_travel_min": 500}', 'travel time and can book');
select pg_temp.whole('{"bookable": true, "diets": ["halal"]}', 'diet and can book');
select pg_temp.whole('{"bookable": true, "allergen_free": ["peanut"]}', 'allergen and can book');
select pg_temp.whole('{"bookable": true, "going_out": true}', 'going out and can book');
select pg_temp.whole('{"bookable": true, "subcategories": ["cafe"]}', 'kind of place and can book');
select pg_temp.whole('{"open_now": true, "max_price_band": 2}', 'open now and price band');

-- 3. With words --------------------------------------------------------------------------------------------
-- 5,800 near places match "lantern" better (a tag) than the far ones (their neighbourhood).
select pg_temp.whole('{"bookable": true}', 'words and can book', '{"q": "lantern"}');
select pg_temp.whole('{"min_rating": 4}', 'words and rating', '{"q": "lantern"}');
select pg_temp.whole('{"max_price_band": 2}', 'words and price', '{"q": "lantern"}');
select pg_temp.whole('{"open_now": true, "tags_all": ["live-music"]}', 'words, open now and a tag', '{"q": "lantern"}');
select pg_temp.whole('{"bookable": true}', 'a word that leans to a category, and can book', '{"q": "qwxzv", "boost": {"categories": ["food"]}}');
select pg_temp.whole('{"bookable": true}', 'meaning and can book', jsonb_build_object('q', 'qwxzv', 'q_embedding', pg_temp.vec(1, 0)::jsonb));

-- 4. The count and "more" -----------------------------------------------------------------------------------
create temp table pages as
  select o, id from generate_series(0, 15, 5) o, lateral pg_temp.find('{"bookable": true}', jsonb_build_object('limit', 5, 'offset', o)) id;
select results_eq('select o, count(*)::int from pages group by o order by o', $$values (0, 5), (5, 5), (10, 2)$$, 'pages of five: 5, 5, 2 and no more');
select is((select count(distinct id)::int from pages), 12, 'no place on two pages');
-- 612 match: more than a list can be read to, so the last page is full and has a next row.
select is((select count(*)::int from pg_temp.find('{"max_price_band": 3}', '{"offset": 500}')), 50, '612 matches: the last page still says that there is more');
select is((select count(*)::int from pg_temp.find('{}', '{"q": "qwxzv", "boost": {"categories": ["food"]}, "offset": 500}')), 50,
  'a word that leans to a category with thousands of places: the last page still says that there is more');

-- 5. What nobody may see stays unseen, in a list that is whole ---------------------------------------------
create or replace function pg_temp.seen(which text, filters jsonb, more jsonb default '{}') returns int[] language sql as $$
  select array[count(*) filter (where t.grp = 'far'), count(*) filter (where t.grp = which)]::int[] from pg_temp.find(filters, more) f(id) join town t on t.id = f.id $$;
select is(pg_temp.seen('hidden', '{"bookable": true}'), array[12, 0], 'a hidden place is not in the list');
select is(pg_temp.seen('candidate', '{"min_rating": 4}'), array[12, 0], 'a place nobody has checked yet is not in the list');
select is(pg_temp.seen('demo', '{"bookable": true}'), array[12, 0], 'a made-up venue that was taken away is not in the list');
select is(pg_temp.seen('demo', '{"bookable": true}', '{"q": "lantern"}'), array[12, 0], 'nor is it found by words');
update public.places set status = 'closed_permanently' where id = (select id from town where grp = 'far' and i = 12);
select is((select count(*)::int from pg_temp.find('{"bookable": true}')), 11, 'a place closed for good leaves the list');

-- 6. Events by meaning: the filter first, then the 60 closest ------------------------------------------------
create temp table shows as select gen_random_uuid() as id, i from generate_series(1, 73) i;
insert into public.events (id, title, category, city_id, venue_text, starts_at, ends_at, status, listing_status, label)
select s.id, 'Test show ' || s.i, case when s.i <= 70 then 'culture' else 'nightlife' end, c.id, 'Test hall', now() + interval '2 days', now() + interval '2 days 3 hours', 'scheduled', 'live', 'found'
from shows s, public.cities c where c.slug = 'pxs-town';
select ranking.refresh_events(array(select id from shows));
update ranking.event_docs d set embedding = pg_temp.vec(1, case when s.i <= 70 then 0 else 0.4 end)::extensions.vector(1024) from shows s where s.id = d.event_id;
select set_eq($$select id from ranking.search(null, jsonb_build_object('city', 'pxs-town', 'kinds', '["event"]'::jsonb, 'limit', 50, 'q', 'qwxzv',
                   'q_embedding', pg_temp.vec(1, 0)::jsonb, 'filters', '{"categories": ["nightlife"]}'::jsonb))$$,
  'select id from shows where i > 70', 'events by meaning and a category: every match');

-- 7. Equal word matches: the nearest are kept, then the lowest IDs, the same each time (round 1, minor 1) ----
-- All 5,200 "near" match "lantern" equally well by text rank; the 1,000 nearest of them are kept, then scored.
create or replace function pg_temp.walk(q text) returns table (n int, id uuid) language sql as $$
  select (o + s.ordinality)::int, s.id from generate_series(0, 500, 50) o,
         lateral ranking.search(null, jsonb_build_object('city', 'pxs-town', 'kinds', '["place"]'::jsonb, 'limit', 50, 'offset', o, 'q', q))
         with ordinality s(kind, id, score, relevance, parts, flags, display, ordinality) $$;
select is((select count(*)::int from pg_temp.walk('lantern') w where w.id in (
             select t.id from town t, public.cities c where c.slug = 'pxs-town' and t.grp = 'near'
              order by t.spot operator(extensions.<->) c.centre, t.id limit 1000)), 550, 'equal word matches: every row is one of the nearest 1,000');
-- 1,500 places that differ in nothing but their ID, all on one spot. They are written in no order.
insert into public.tags (slug, label, tag_group, status) values ('pxs-twin', 'Twinword', 'vibe', 'shared');
create temp table twin as select gen_random_uuid() as id from generate_series(1, 1500);
insert into public.places (id, name, category, location, city_id, listing_status, status, source_ids, first_seen)
select t.id, 'Test Same', 'food', c.centre, c.id, 'live', 'open', '{}', now() - interval '100 days' from twin t, public.cities c where c.slug = 'pxs-town';
insert into public.place_tags (place_id, tag_id, origin, count) select t.id, g.id, 'venue', 1 from twin t join public.tags g on g.slug = 'pxs-twin';
select ranking.refresh_dirty(100000);
create temp table first_way as select * from pg_temp.walk('lantern');
set local enable_hashagg = off; set local enable_hashjoin = off; set local enable_bitmapscan = off;
select results_eq($$select id from pg_temp.walk('lantern') order by n$$, 'select id from first_way order by n', 'the same list when the database runs the search another way');
reset enable_hashagg; reset enable_bitmapscan; reset enable_hashjoin;
set local enable_sort = off;  -- so that they do not come in the order of their IDs by chance
select results_eq($$select id from pg_temp.walk('twinword') order by n$$, 'select id from twin order by id limit 550', 'equal in everything: the lowest IDs are kept');
reset enable_sort;

-- 8. Events by meaning: the travel limit first, then the 60 closest (round 1, minor 2) --------------------------
-- The 70 closest in meaning are 40 km away; the 3 others are at the centre, or have no point (kept, as before).
update ranking.event_docs d set location = case when s.i <= 70 then extensions.st_setsrid(extensions.st_makepoint(35.3, 0.86), 4326)::extensions.geography
                                                when s.i <= 72 then extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography end
  from shows s where s.id = d.event_id;
select set_eq($$select id from ranking.search(null, jsonb_build_object('city', 'pxs-town', 'kinds', '["event"]'::jsonb, 'limit', 50, 'q', 'qwxzv',
                   'q_embedding', pg_temp.vec(1, 0)::jsonb, 'filters', '{"max_travel_min": 30}'::jsonb))$$,
  'select id from shows where i > 70', 'events by meaning and a travel limit: every match');
select is((select count(*)::int from ranking.search(null, '{"city": "pxs-town", "kinds": ["event"], "limit": 50, "q": "show", "filters": {"max_travel_min": 30}}')), 3,
  'events by words and a travel limit: as before');

-- 9. Rights and owner as before, on the new body ---------------------------------------------------------------
select ok((select count(*) over () = 1 and p.prosrc like '%ok as materialized%' and p.proowner = 'postgres'::regrole and p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""']
                  and has_function_privilege('service_role', p.oid, 'EXECUTE')
                  and not has_function_privilege('anon', p.oid, 'EXECUTE') and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
             from pg_proc p where p.pronamespace = 'ranking'::regnamespace and p.proname = 'search'), 'only the service key may search; same owner and settings');

select * from finish();
rollback;
