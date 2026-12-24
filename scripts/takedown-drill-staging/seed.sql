-- Staging takedown drill, step 1: two made-up venues, one event and one linked photo.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
-- It prints three IDs. Every later step takes them (-v terrace=... -v cafe=... -v night=...), never a name.
\set ON_ERROR_STOP on
-- Never on a real database: its name must say staging, test or drill.
select current_database() ~ '(staging|test|drill)' as safe_db \gset
\if :safe_db
\else
  \warn 'REFUSED: the name of this database does not say staging, test or drill. Nothing was done.'
  do $$ begin raise exception 'refused: not a staging, test or drill database'; end $$;
\endif
begin;
insert into places (name, category, location, city_id, listing_status)
select 'Drill Terrace (demo)', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8051, -1.2655), 4326)::extensions.geography, id, 'live'
  from cities where slug = 'nairobi' returning id as terrace \gset
insert into places (name, category, location, city_id, listing_status)
select 'Drill Cafe (demo)', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8233, -1.2655), 4326)::extensions.geography, id, 'live'
  from cities where slug = 'nairobi' returning id as cafe \gset
insert into events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
select 'Drill Night (demo)', 'events', now() + interval '2 days', now() + interval '2 days 4 hours', city_id, 'live', 'verified', id
  from places where id = :'cafe' returning id as night \gset
insert into place_photos (place_id, outside_url, origin, source_id, credit, licence)
select :'cafe', 'https://example.com/drill-photo-' || extract(epoch from now())::bigint || '.jpg', 'link_only', id, 'Drill', 'CC BY 4.0'
  from sources where key = 'staff';
commit;
\echo terrace=:terrace
\echo cafe=:cafe
\echo night=:night
