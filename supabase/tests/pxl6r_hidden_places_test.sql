-- pxl6r: a web address is shown only when somebody vouches for it; a place the reader's rule hid is in no list, its page
-- stays, and each step can be taken back. Made-up places only; everything rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.cities (slug, name, country, time_zone, currency, centre)
values ('pxl6r-town', 'Test Town', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography);
create or replace function pg_temp.p(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000b16e' || lpad(n::text, 4, '0'))::uuid $$;
insert into public.places (id, name, category, subcategory, location, source_ids, listing_status, website, hours, city_id)
select pg_temp.p(n), name, 'events', 'event_venue',
       extensions.st_setsrid(extensions.st_makepoint(35.3 + n * 0.0005, 0.5), 4326)::extensions.geography,
       jsonb_build_object('overture', 'pxl6r-' || n), 'live', 'https://site' || n || '.example/',
       '{"0":["00:00-24:00"],"1":["00:00-24:00"],"2":["00:00-24:00"],"3":["00:00-24:00"],"4":["00:00-24:00"],"5":["00:00-24:00"],"6":["00:00-24:00"]}',
       (select id from public.cities where slug = 'pxl6r-town')
  from (values (1, 'Zanthorp Court'), (2, 'Zanthorp Hall'), (3, 'Zanthorp School'), (4, 'Zanthorp Flats'), (5, 'Zanthorp Gate')) v(n, name);
select ranking.refresh_dirty(100000);
create or replace function pg_temp.src(k text) returns uuid language sql as $$ select id from public.sources where key = k $$;
create or replace function pg_temp.shown(n int) returns text language sql as $$ select private.place_website_shown(pg_temp.p(n)) $$;
create or replace function pg_temp.check_url(n int, own boolean default true, url text default null) returns jsonb language sql as $$
  select private.admin_place_website_check(pg_temp.uid('sam'), pg_temp.p(n), coalesce(url, 'https://site' || n || '.example/'), own, 'I opened it') $$;

-- 1. Web addresses ------------------------------------------------------------------------------------
select is(pg_temp.shown(1), null, 'an address only a source gave is not shown');
select is((select website from public.places where id = pg_temp.p(1)), 'https://site1.example/', '...and stays where the loaders read it');
select is(pg_temp.check_url(1) ->> 'shown', 'true', 'staff open it and mark it');
select is(pg_temp.shown(1), 'https://site1.example/', 'then it is shown');
select is((select checked_by_kind || ' ' || how || ' ' || (checked_by = pg_temp.uid('sam'))::text from public.place_website_checks where place_id = pg_temp.p(1)),
  'person I opened it true', 'the mark says who, how and when');
select is((select count(*)::int from public.audit_log where action = 'admin.place.websiteCheck' and target_id = pg_temp.p(1)::text), 1, 'the step is in the log');
select throws_ok($$ select pg_temp.check_url(2, true, 'https://another.example/') $$, '55000', null, 'an address that changed since cannot be marked');
select throws_ok($$ select pg_temp.check_url(2, false) $$, '55000', null, 'a mark that is not there cannot be taken off');
select throws_ok($$ select private.admin_place_website_check(pg_temp.uid('carol'), pg_temp.p(2), 'https://site2.example/', true, 'I opened it') $$,
  '42501', null, 'only staff mark an address');
select throws_ok($$ select private.admin_place_website_check(pg_temp.uid('sam'), pg_temp.p(2), 'https://site2.example/', true, ' ') $$,
  '22023', null, 'a reason is needed');

-- A loader writes the same row again, or another source's losing value: the winner is put back, the mark stays.
set constraints all immediate; set constraints all deferred;
select is(pg_temp.shown(1), 'https://site1.example/', 'a reload with the same address keeps the mark');
-- A new address takes it away, also when the old one comes back.
update public.places set website = 'https://taken-over.example/' where id = pg_temp.p(1);
select is(pg_temp.shown(1), null, 'a new address from a source is not shown');
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.place_website_checks where place_id = pg_temp.p(1)), 0, '...and the mark is gone when the load is done');
select pg_temp.check_url(4);
select pg_temp.check_url(4, false);
select is(pg_temp.shown(4), null, 'staff can take a mark off');

-- The venue's own word and staff's own typing are shown as before.
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
values (pg_temp.p(2), 'website', '"https://hall.example/"', pg_temp.src('venue'), 'venue', 1),
       (pg_temp.p(3), 'website', '"https://school.example/"', pg_temp.src('staff'), 'ours', 1);
select private.recompute_place_fields(pg_temp.p(n), '{}', false) from generate_series(2, 3) n;
select is(pg_temp.shown(2), 'https://hall.example/', 'an address the venue typed is shown');
select is(pg_temp.shown(3), 'https://school.example/', 'an address staff typed is shown');

-- No list carries an address.
select is((select count(*)::int from ranking.search(null, '{"city":"pxl6r-town","q":"zanthorp","limit":50}') s where s::text like '%.example%'), 0,
  'no search answer carries a web address');
select is((select count(*)::int from ranking.search(null, '{"city":"pxl6r-town","q":"site5.example","kinds":["place"],"limit":50}')), 0,
  'a place is not found by the words of its address');
select ok(public.places_pins(35.2, 0.4, 35.4, 0.6)::text not like '%.example%', 'nor do the map''s pins');

-- 2. Hidden by the rule -------------------------------------------------------------------------------
create or replace function pg_temp.hide(n int, run text default 'run-a', again boolean default false) returns text language sql as $$
  select private.place_rule_hide(pg_temp.p(n), 'home_name', 'court', run, again) $$;
create or replace function pg_temp.found(filters jsonb default '{}') returns setof uuid language sql as $$
  select s.id from ranking.search(null, jsonb_build_object('city', 'pxl6r-town', 'q', 'zanthorp', 'kinds', '["place"]'::jsonb, 'limit', 50, 'filters', filters)) s $$;
create or replace function pg_temp.pins(cats text[] default null) returns setof uuid language sql as $$
  select (e ->> 'id')::uuid from jsonb_array_elements(public.places_pins(35.2, 0.4, 35.4, 0.6, cats)) e $$;
create or replace function pg_temp.pool() returns setof uuid language sql as $$
  select (x.d).place_id from ranking.place_pool(ranking.context(null, '{"city":"pxl6r-town"}'), null) x $$;
create temp table was as select * from public.places where id in (pg_temp.p(1), pg_temp.p(4));

select ok(pg_temp.p(1) in (select * from pg_temp.found()) and pg_temp.p(1) in (select * from pg_temp.pins()) and pg_temp.p(1) in (select * from pg_temp.pool()),
  'before: in the search, on the map and in the pool the feeds and the swipe draw from');
select is(pg_temp.hide(1), 'hidden', 'the rule hides it');
select is(pg_temp.hide(1), 'already', 'a second time changes nothing');
select ranking.refresh_dirty(100000);
select ok(pg_temp.p(1) not in (select * from pg_temp.found()), 'not in the search');
select ok(pg_temp.p(1) not in (select * from pg_temp.found('{"categories":["other"]}')), '...nor when Everyday is asked for');
select ok(pg_temp.p(1) not in (select * from pg_temp.pins()) and pg_temp.p(1) not in (select * from pg_temp.pins(array['other'])), 'not on the map');
select is((select coalesce(sum(count), 0)::int from public.place_category_counts(35.2, 0.4, 35.4, 0.6)), 4, 'not in the counts beside the map');
select ok(pg_temp.p(1) not in (select * from pg_temp.pool()), 'not in the pool the feeds and the swipe draw from');
select is((select count(*)::int from unnest(array['for_you', 'friends', 'nearby', 'trending', 'collections', 'right_now', 'events_tonight', 'new_this_week', 'opening_soon', 'this_weekend', 'business_this_month', 'deals']) f,
             lateral ranking.feed(pg_temp.uid('alice'), f, '{"city":"pxl6r-town","limit":50}') x where x.id = pg_temp.p(1)), 0, 'in no feed');
select is((select count(*)::int from ranking.trending_live('place', (select id from public.cities where slug = 'pxl6r-town'), now()) t where t::text like '%' || pg_temp.p(1) || '%'), 0,
  'not in the trending list');
-- An ordinary everyday place is still found under Everyday.
select private.place_kind_record(pg_temp.p(5), 'everyday', 'mapped', 0.95, 'test');
select ranking.refresh_dirty(100000);
select ok(pg_temp.p(5) in (select * from pg_temp.found('{"categories":["other"]}')) and pg_temp.p(5) in (select * from pg_temp.pins(array['other'])),
  'an everyday place the rule did not hide is under Everyday as before');
select is(pg_temp.hide(5), 'not_shown', '...and the rule leaves a place alone that is not shown anyway');

select is((select listing_status || ' ' || name || ' ' || (subcategory) from public.places where id = pg_temp.p(1)), 'live Zanthorp Court event_venue',
  'the place, its name and its source''s kind stay; it still opens');
select ok(exists (select 1 from public.place_field_values where place_id = pg_temp.p(1) and field = 'category' and value = '"events"' and source_id = pg_temp.src('overture')),
  'the source''s own word stays');
select ok('it is hidden as no place to go out to; show it again on its page first' = any (private.editorial_problems(pg_temp.p(1), null)),
  'the editors cannot pick it');
select ok('it is hidden as no place to go out to; show it again on its page first' = any (private.admin_collection_problems('{}'::jsonb, pg_temp.p(1), null)),
  'nor can it go into a collection');

-- The sorting job leaves it alone, also when a source changes its word.
update public.places set subcategory = 'theatre_venue' where id = pg_temp.p(1);
select ok(not exists (select 1 from private.place_kind_pending(null, null, null, null, 100000) x where x.place_id = pg_temp.p(1)), 'it does not wait for the sorting job');
select is(private.place_kind_record(pg_temp.p(1), 'event_venue', 'mapped', 0.9, 'test'), 'kept', '...which cannot show it');

-- 3. Taking it back -----------------------------------------------------------------------------------
select is(pg_temp.hide(4), 'hidden', 'a second place in the same run');
select is(private.place_rule_undo('run-a'), 2, 'the run is undone: both');
select is(private.place_rule_undo('run-a'), 0, '...once');
select is((select category from public.places where id = pg_temp.p(4)), 'events', 'the place has its kind again');
select is((select count(*)::int from public.place_kinds where place_id = pg_temp.p(4)) + (select count(*)::int from public.place_field_values
             where place_id = pg_temp.p(4) and source_id = pg_temp.src('staff')), 0, 'nothing of ours is left on it');
select is(pg_temp.hide(4, 'run-b'), 'undone', 'what was undone stays shown');
select is(pg_temp.hide(4, 'run-b', true), 'hidden', '...until it is asked for again');
select is(private.place_rule_show(pg_temp.p(4), 'rule', 'run-c'), 'shown', 'a second source brings it back');
select is(private.place_rule_undo('run-b'), 1, 'undoing the older run');
select ok(not private.place_rule_hidden(pg_temp.p(4)), '...does not hide or change it again');
select is(private.place_rule_undo('run-c'), 1, 'undoing the run that brought it back');
select ok(private.place_rule_hidden(pg_temp.p(4)), '...hides it again');

-- A person wins.
select is(pg_temp.hide(2, 'run-d'), 'hidden', 'hidden first');
select lives_ok($$ select private.admin_place_kind_set(pg_temp.uid('sam'), pg_temp.p(2), 'event_venue', 'it is a hall') $$, 'staff say what it is');
select ok(not private.place_rule_hidden(pg_temp.p(2)) and (select category from public.places where id = pg_temp.p(2)) = 'events', 'it is shown');
select is((select shown_why from public.place_rule_hides where place_id = pg_temp.p(2)), 'person', '...because a person said so');
select is(pg_temp.hide(2, 'run-e', true), 'person', 'the rule leaves it from then on');
select is(private.place_rule_undo('run-d'), 1, 'an undo after that');
select is((select kind || ' ' || method from public.place_kinds where place_id = pg_temp.p(2)), 'event_venue person', '...does not touch what the person said');
update public.places set claimed_by = pg_temp.uid('vince') where id = pg_temp.p(3);
select is(pg_temp.hide(3, 'run-e'), 'person', 'a place its venue claimed is left alone');

-- A merge does not take the kept place off the lists with the hidden one's 'other'.
select lives_ok($$ select private.admin_record_merge(pg_temp.uid('sam'), 'place', pg_temp.p(1), pg_temp.p(4), 'the same place twice') $$, 'a hidden place is merged into a shown one');
select is((select category from public.places where id = pg_temp.p(1)), 'events', 'the kept place keeps its kind');

-- 4. Rights -------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.place_website_checks'), -1::bigint, 'signed out: the marks are refused');
select is(pg_temp.rows('anon', 'select 1 from public.place_rule_hides'), -1::bigint, 'signed out: the hidden list is refused');
select is(pg_temp.rows('carol', 'select 1 from public.place_rule_hides union all select 1 from public.place_rule_changes'), 0::bigint, 'signed in: nothing of it');
select ok(pg_temp.rows('sam', 'select 1 from public.place_rule_hides') > 0, 'staff read it');
select ok(not has_function_privilege('authenticated', 'private.place_rule_hide(uuid, text, text, text, boolean)', 'execute')
      and not has_function_privilege('authenticated', 'private.place_rule_undo(text, integer)', 'execute')
      and not has_function_privilege('anon', 'private.admin_place_website_check(uuid, uuid, text, boolean, text)', 'execute'),
  'the steps are for the service key only');

select * from finish();
rollback;
