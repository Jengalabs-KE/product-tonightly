-- City boxes never overlap, and a point always gets the same city.
-- Nairobi's seeded box is 36.65, -1.45, 37.10, -1.16 (west, south, east, north).
-- Other cities here are made up and sit far from every real box.
-- Adapted from the pex25 fix1 test; the city_pack_register cases belong to the city pack.
begin;
select * from no_plan();

-- Overlap with Nairobi is refused, and no row is added ------------------------------------------
select throws_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-partial', 'ZZ Partial', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(36.90, -1.30, 37.30, -1.00, 4326)::extensions.geography, false)$$,
  '23P01', null, 'a box that partly overlaps Nairobi is refused');
select is((select count(*) from public.cities where slug = 'zz-partial'), 0::bigint, 'and no row is added');

select throws_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-inside', 'ZZ Inside', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(36.80, -1.30, 36.90, -1.20, 4326)::extensions.geography, false)$$,
  '23P01', null, 'a box fully inside another city''s box is refused');
select throws_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-around', 'ZZ Around', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(36.00, -2.00, 38.00, 0.00, 4326)::extensions.geography, false)$$,
  '23P01', null, 'a box that fully contains another city''s box is refused');
select throws_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-edge', 'ZZ Edge', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(37.10, -1.45, 37.30, -1.16, 4326)::extensions.geography, false)$$,
  '23P01', null, 'a box that shares an edge with another city''s box is refused');
select is((select count(*) from public.cities where slug in ('zz-inside', 'zz-around', 'zz-edge')), 0::bigint, 'none of those left a row');

-- A clear box is fine ----------------------------------------------------------------------------
select lives_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-one', 'ZZ One', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(10.00, 10.00, 11.00, 11.00, 4326)::extensions.geography, false)$$,
  'a clear box is accepted');
select lives_ok(
  $$insert into public.cities (slug, name, country, time_zone, currency, bbox, launched)
    values ('zz-two', 'ZZ Two', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_makeenvelope(20.00, 20.00, 21.00, 21.00, 4326)::extensions.geography, false)$$,
  'a second clear box is accepted');

-- Changing a box so that it overlaps is refused ---------------------------------------------------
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
