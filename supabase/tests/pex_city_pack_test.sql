-- City pack (pex25 fix1): city boxes never overlap, and a point always gets the same city.
-- Nairobi's seeded box is 36.65, -1.45, 37.10, -1.16 (west, south, east, north).
-- Other cities here are made up and sit far from every real box.
begin;
select * from no_plan();

-- Overlap with Nairobi is refused, and no row is added ------------------------------------------
select throws_ok(
  $$select * from private.city_pack_register('zz-partial', 'ZZ Partial', 'KE', 'Africa/Nairobi', 'KES', -1.30, 36.90, -1.00, 37.30)$$,
  '23P01', null, 'a box that partly overlaps Nairobi is refused');
select is((select count(*) from public.cities where slug = 'zz-partial'), 0::bigint, 'and no row is added');

select throws_ok(
  $$select * from private.city_pack_register('zz-inside', 'ZZ Inside', 'KE', 'Africa/Nairobi', 'KES', -1.30, 36.80, -1.20, 36.90)$$,
  '23P01', null, 'a box fully inside another city''s box is refused');
select throws_ok(
  $$select * from private.city_pack_register('zz-around', 'ZZ Around', 'KE', 'Africa/Nairobi', 'KES', -2.00, 36.00, 0.00, 38.00)$$,
  '23P01', null, 'a box that fully contains another city''s box is refused');
select throws_ok(
  $$select * from private.city_pack_register('zz-edge', 'ZZ Edge', 'KE', 'Africa/Nairobi', 'KES', -1.45, 37.10, -1.16, 37.30)$$,
  '23P01', null, 'a box that shares an edge with another city''s box is refused');
select is((select count(*) from public.cities where slug in ('zz-inside', 'zz-around', 'zz-edge')), 0::bigint, 'none of those left a row');

-- A direct insert is refused too -----------------------------------------------------------------
select throws_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-direct', 'ZZ Direct', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(36.90, -1.30, 37.30, -1.00, 4326)::extensions.geography, false)$$,
  '23P01', null, 'a direct insert with an overlapping box is refused');

-- A clear box registers as a draft, and a second call is a no-op --------------------------------
create temp table zz_first as
  select * from private.city_pack_register('zz-one', 'ZZ One', 'KE', 'Africa/Nairobi', 'KES', 10.00, 10.00, 11.00, 11.00);
select is((select created from zz_first), true, 'a clear box is registered');
select is((select launched from public.cities where slug = 'zz-one'), false, 'as a draft (launched = false)');
select is((select count(*) from private.city_pack_register('zz-one', 'ZZ One', 'KE', 'Africa/Nairobi', 'KES', 10.00, 10.00, 11.00, 11.00)
            where created = false and city_id = (select city_id from zz_first)),
          1::bigint, 'a second call returns created = false with the same city id and no error');
select is((select count(*) from public.cities where slug = 'zz-one'), 1::bigint, 'and still one row');

-- Changing a box so that it overlaps is refused ---------------------------------------------------
select lives_ok($$select * from private.city_pack_register('zz-two', 'ZZ Two', 'KE', 'Africa/Nairobi', 'KES', 20.00, 20.00, 21.00, 21.00)$$,
                'a second clear box is registered');
select throws_ok(
  $$update public.cities set bbox = extensions.st_makeenvelope(10.50, 10.50, 11.50, 11.50, 4326)::extensions.geography
    where slug = 'zz-two'$$,
  '23P01', null, 'moving a city box onto another city is refused');
select lives_ok(
  $$update public.cities set bbox = extensions.st_makeenvelope(20.00, 20.00, 22.00, 22.00, 4326)::extensions.geography
    where slug = 'zz-two'$$,
  'a change that overlaps no other city is fine (the row does not clash with itself)');

-- The place trigger is deterministic --------------------------------------------------------------
-- Force two overlapping boxes in, the city whose slug sorts last first.
alter table public.cities disable trigger cities_bbox_no_overlap;
insert into public.cities (slug, name, country, time_zone, currency, bbox, launched) values
  ('zz-b-late', 'ZZ B Late', 'KE', 'Africa/Nairobi', 'KES',
   extensions.st_makeenvelope(30.20, 30.20, 31.20, 31.20, 4326)::extensions.geography, false),
  ('zz-a-early', 'ZZ A Early', 'KE', 'Africa/Nairobi', 'KES',
   extensions.st_makeenvelope(30.00, 30.00, 31.00, 31.00, 4326)::extensions.geography, false);
alter table public.cities enable trigger cities_bbox_no_overlap;

insert into public.places (id, name, category, location, listing_status, source_ids)
values ('00000000-0000-4000-8000-0000000c1701', 'Test Overlap Spot', 'food',
        extensions.st_setsrid(extensions.st_makepoint(30.50, 30.50), 4326)::extensions.geography, 'hidden', '{}');
select is((select c.slug from public.places p join public.cities c on c.id = p.city_id
            where p.id = '00000000-0000-4000-8000-0000000c1701'),
          'zz-a-early', 'a new place in the overlap gets the city whose slug sorts first');

select * from finish();
rollback;
