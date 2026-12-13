-- pdgmp: the google_maps_web source. Starts paused and refuses writes; its values never beat our own;
-- visitors never read its ratings or outside IDs; the purge removes only this source; a taken-down place
-- gets nothing from it again, under any Google ID.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.gm() returns uuid language sql immutable as $$
  select '5e0d0000-0000-4000-8000-0000000000a1'::uuid $$;
create or replace function pg_temp.staff_src() returns uuid language sql stable as $$
  select id from public.sources where key = 'staff' $$;

-- 1. The source row -------------------------------------------------------------------------------
select ok(exists (select 1 from public.sources where key = 'google_maps_web' and id = pg_temp.gm()
                  and paused and not opted_out and licence_class = 'public_page' and type = 'site'),
          'google_maps_web exists, paused, licence class public_page');

-- 2. Paused: no write ------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.place_field_values (place_id, field, value, source_id, licence_class)
     values (pg_temp.id('P1'), 'website', '"https://test.example"', pg_temp.gm(), 'public_page') $$,
  '55000', null, 'a paused google_maps_web refuses field values');
select throws_ok(
  $$ insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
     values (pg_temp.id('P1'), pg_temp.gm(), 4.2, 10, current_date) $$,
  '55000', null, 'a paused google_maps_web refuses ratings');

-- 3. Switched on (inside this test only): its values rank below our own --------------------------
update public.sources set paused = false where id = pg_temp.gm();
insert into public.place_field_values (place_id, field, value, source_id, licence_class) values
  (pg_temp.id('P1'), 'name', '"Test Grill"', pg_temp.staff_src(), 'ours'),
  (pg_temp.id('P1'), 'website', '"https://ours.example"', pg_temp.staff_src(), 'ours'),
  (pg_temp.id('P1'), 'website', '"https://google-copy.example"', pg_temp.gm(), 'public_page'),
  (pg_temp.id('P1'), 'subcategory', '"grill"', pg_temp.gm(), 'public_page');
insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
values (pg_temp.id('P1'), pg_temp.gm(), 4.2, 10, current_date);
insert into public.place_sources (place_id, source, source_id, licence, attribution, raw_facts)
values (pg_temp.id('P1'), 'google_maps_web', 'ChIJTestGrill01', 'Google Maps public page', 'Google Maps', '{}');
insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P1'), 'google_maps_web', 'ChIJTestGrill01');
select private.recompute_place_fields(pg_temp.id('P1'), '{}', false);

select is((select website from public.places where id = pg_temp.id('P1')), 'https://ours.example',
          'our own website value wins over the google_maps_web one');
select is((select subcategory from public.places where id = pg_temp.id('P1')), 'grill',
          'a google_maps_web value fills a field no better source has');

-- 4. plan/18: visitors and app users never read this source's ratings or outside IDs -------------
select is(pg_temp.rows('anon', $$ select 1 from public.place_ratings_external where source_id = '5e0d0000-0000-4000-8000-0000000000a1' $$),
          0::bigint, 'signed-out visitors read no google_maps_web rating');
select is(pg_temp.rows('carol', $$ select 1 from public.place_ratings_external where source_id = '5e0d0000-0000-4000-8000-0000000000a1' $$),
          0::bigint, 'signed-in users read no google_maps_web rating');
select is(pg_temp.rows('anon', $$ select 1 from public.place_external_ids where system = 'google_maps_web' $$),
          0::bigint, 'signed-out visitors read no google_maps_web outside ID');
select is(pg_temp.rows('anon', 'select 1 from public.gmaps_web_takedowns'), -1::bigint,
          'signed-out visitors cannot read the takedown list');

-- 5. Purge removes this source only ----------------------------------------------------------------
select private.purge_source(pg_temp.gm());
select is((select count(*) from public.place_field_values where source_id = pg_temp.gm()), 0::bigint,
          'purge: no google_maps_web field value left');
select is((select count(*) from public.place_ratings_external where source_id = pg_temp.gm())
          + (select count(*) from public.place_sources where source = 'google_maps_web')
          + (select count(*) from public.place_external_ids where system = 'google_maps_web'), 0::bigint,
          'purge: no google_maps_web rating, source link or outside ID left');
select is((select count(*) from public.place_field_values where source_id = pg_temp.staff_src() and place_id = pg_temp.id('P1')),
          2::bigint, 'purge: our own values stay');
select is((select website from public.places where id = pg_temp.id('P1')), 'https://ours.example', 'purge: the place still shows our value');
select ok((select paused from public.sources where id = pg_temp.gm()), 'purge: the source stays paused');

-- 6. Takedown of one place --------------------------------------------------------------------------
update public.sources set paused = false where id = pg_temp.gm();
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P1'), 'subcategory', '"grill"', pg_temp.gm(), 'public_page');
insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P1'), 'google_maps_web', 'ChIJTestGrill01');
select private.gmaps_web_takedown(pg_temp.id('P1'), 'ChIJTestGrill01', null);

select is((select count(*) from public.place_field_values where source_id = pg_temp.gm() and place_id = pg_temp.id('P1')),
          0::bigint, 'takedown: the place''s google_maps_web values are gone');
select is((select count(*) from public.place_field_values where source_id = pg_temp.staff_src() and place_id = pg_temp.id('P1')),
          2::bigint, 'takedown: other sources'' values stay');
select is((select listing_status from public.places where id = pg_temp.id('P1')), 'live', 'takedown: the place stays listed');
select ok(exists (select 1 from public.gmaps_web_takedowns where place_id = pg_temp.id('P1') and google_place_id = 'ChIJTestGrill01'
                  and name_key = 'test grill' and lat is not null),
          'takedown: the place is on the list with its name and location');
select throws_ok(
  $$ insert into public.place_field_values (place_id, field, value, source_id, licence_class)
     values (pg_temp.id('P1'), 'subcategory', '"grill"', pg_temp.gm(), 'public_page') $$,
  '55000', null, 'takedown: no new field value for the place');
select throws_ok(
  $$ insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P1'), 'google_maps_web', 'ChIJNewIdSamePlace') $$,
  '55000', null, 'takedown: the place is not re-linked under a new Google ID');
select throws_ok(
  $$ insert into public.place_sources (place_id, source, source_id, licence, raw_facts)
     values (pg_temp.id('P2'), 'google_maps_web', 'ChIJTestGrill01', 'x', '{}') $$,
  '55000', null, 'takedown: the old Google ID is not linked to another place');
select throws_ok(
  $$ insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
     values (pg_temp.id('P1'), pg_temp.gm(), 4.0, 5, current_date) $$,
  '55000', null, 'takedown: no new rating for the place');
select lives_ok(
  $$ insert into public.place_field_values (place_id, field, value, source_id, licence_class)
     values (pg_temp.id('P1'), 'subcategory', '"grill"', pg_temp.staff_src(), 'ours') $$,
  'takedown: other sources can still write the place');
select lives_ok(
  $$ insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P2'), 'google_maps_web', 'ChIJOtherPlace01') $$,
  'takedown: a place not on the list can still be linked');

-- A block added straight to the list (rows not yet deleted) does not break recomputing the place.
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P2'), 'subcategory', '"bar"', pg_temp.gm(), 'public_page');
insert into public.gmaps_web_takedowns (place_id) values (pg_temp.id('P2'));
select lives_ok($$ select private.recompute_place_fields('00000000-0000-4000-8000-0000000000e2'::uuid, '{}', false) $$,
                'takedown: recompute still runs on a listed place');

-- A takedown that names only the place keeps the Google ID we hold; one with no ID known stays a
-- valid row when the place is later deleted (place_id is set null).
select private.gmaps_web_takedown(pg_temp.id('P2'));
select ok(exists (select 1 from public.gmaps_web_takedowns where place_id = pg_temp.id('P2') and google_place_id = 'ChIJOtherPlace01'),
          'takedown by place stores its Google ID');
select private.gmaps_web_takedown(pg_temp.id('P2'));
select lives_ok($$ update public.gmaps_web_takedowns set place_id = null
                    where place_id = pg_temp.id('P2') and google_place_id is null and name_key is not null $$,
                'a listed place with no Google ID can lose its place link');

-- 7. Rights on the takedown step -------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'private.gmaps_web_takedown(uuid, text, uuid)', 'execute')
          and not has_function_privilege('authenticated', 'private.gmaps_web_takedown(uuid, text, uuid)', 'execute')
          and has_function_privilege('service_role', 'private.gmaps_web_takedown(uuid, text, uuid)', 'execute'),
          'only the service runs a takedown');

select * from finish();
rollback;
