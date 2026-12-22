-- Staging takedown drill, step 1: two made-up venues, one event and one linked photo.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
insert into places (name, category, location, city_id, listing_status)
select n, 'drinks', extensions.st_setsrid(extensions.st_makepoint(x, -1.2655), 4326)::extensions.geography, c.id, 'live'
  from cities c, (values ('Drill Terrace', 36.8051), ('Drill Cafe', 36.8233)) v(n, x) where c.slug = 'nairobi';
insert into events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
select 'Drill Night', 'events', now() + interval '2 days', now() + interval '2 days 4 hours', p.city_id, 'live', 'verified', p.id
  from places p where p.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1);
insert into place_photos (place_id, outside_url, origin, source_id, credit, licence)
select p.id, 'https://example.com/drill-photo-' || extract(epoch from now())::bigint || '.jpg', 'link_only', s.id, 'Drill', 'CC BY 4.0'
  from places p, sources s where p.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1) and s.key = 'staff';
select name, id from places where name like 'Drill %' and listing_status = 'live' order by created_at desc limit 2;
select title, id from events where title = 'Drill Night' and listing_status = 'live' order by created_at desc limit 1;
