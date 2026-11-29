-- Final review, fix 4: field provenance when a loader writes places columns directly.
-- Two faults in the capture trigger:
--   * a bulk reload that sent the same value as last time overwrote a venue's own answer on the
--     page (the README says "a venue's own answer beats a bulk reload");
--   * an update that touched no listing field at all (last_seen, an embedding) copied values that
--     came from another source and stored them as the bulk source's own, so purging or taking down
--     the real source left its value behind under another name.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.l() returns uuid language sql immutable as $$ select '00000000-0000-4000-8000-0000000d2222'::uuid $$;
create temp table o as select id from public.sources where key = 'overture';
create temp table ve as select id from public.sources where key = 'venue';

-- Overture loads a place; later the venue gives its own phone and a website Overture never had.
insert into public.places (id, name, category, location, phone, source_ids) values
  (pg_temp.l(), 'Provenance Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.76, -1.26), 4326)::extensions.geography,
   '+000 overture phone', '{"overture":"prov-ov-1"}');
update public.place_field_values set fetched_at = now() - interval '7 days' where place_id = pg_temp.l();
insert into public.place_field_values (place_id, field, value, source_id, licence_class) values
  (pg_temp.l(), 'phone', '"+000 venue phone"', (select id from ve), 'venue'),
  (pg_temp.l(), 'website', '"https://venue.example"', (select id from ve), 'venue');
select private.recompute_place_fields(pg_temp.l());
select is((select phone from public.places where id = pg_temp.l()), '+000 venue phone', 'the venue''s own phone is shown');

-- The next Overture reload sends the same phone as before (the usual case).
update public.places set phone = '+000 overture phone', last_seen = now() where id = pg_temp.l();
select is((select phone from public.places where id = pg_temp.l()), '+000 venue phone',
          'a bulk reload with an unchanged value does not overwrite the venue''s own phone');
update public.places set phone = '+000 overture phone', last_seen = now() where id = pg_temp.l();
select is((select phone from public.places where id = pg_temp.l()), '+000 venue phone', '...nor does the reload after that');

-- A change that is not a listing field (what a re-import, an embedding job or a status flip does).
update public.places set last_seen = now(), last_verified = now() where id = pg_temp.l();
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.l() and source_id = (select id from o)
           and value in ('"+000 venue phone"', '"https://venue.example"')), 0,
          'an update that touches no listing field does not re-label the venue''s values as Overture''s');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.l() and field = 'website'), 1,
          '...the website still has one owner: the venue');

-- The source stops giving a field: its value goes, the venue's stays on the page.
update public.places set phone = null where id = pg_temp.l();
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.l() and field = 'phone' and source_id = (select id from o)), 0,
          'a value the bulk source dropped is removed from its record');
select is((select phone from public.places where id = pg_temp.l()), '+000 venue phone', '...and the venue''s phone is still shown');

-- Taking the venue's values away really removes them.
select private.purge_source((select id from ve));
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.l()
           and value in ('"+000 venue phone"', '"https://venue.example"')), 0,
          'after purging the venue source, none of its values is left under another source''s name');
select is((select website from public.places where id = pg_temp.l()), null, '...its website is off the page');
select is((select phone from public.places where id = pg_temp.l()), null, '...and so is its phone');
select is((select name from public.places where id = pg_temp.l()), 'Provenance Cafe', 'the place keeps its Overture name');

-- A paused single source: changes that are not source facts still go through.
update public.sources set paused = true where key = 'overture';
select is(pg_temp.try('service', format('update public.places set last_seen = now() where id = %L', pg_temp.l())), 'ok',
          'with its only source paused, a place can still have non-listing columns updated');
update public.sources set paused = false where key = 'overture';

-- A loader that really changes its value is still recorded, and still loses to nobody when alone.
update public.places set phone = '+000 overture new' where id = pg_temp.l();
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.l() and field = 'phone'
           and value = '"+000 overture new"' and source_id = (select id from o) and is_current), 1,
          'a real change from the loader is recorded as its value and shown when no better source exists');

select * from finish();
rollback;
