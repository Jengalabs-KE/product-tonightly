-- The purge drill (plan/02 section 14, plan/03 11.5): purge a vendor source and show that no
-- place page breaks. Made-up places and a made-up vendor.
--   A  open data (Overture) + vendor: keeps its open values, loses vendor-only fields
--   B  vendor only: hidden, not broken
--   C  open data only: untouched
--   E  event seen by vendor and a partner: stays live      F  event from the vendor only: hidden
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.p(name text) returns uuid language sql immutable as $$
  select case name when 'A' then '00000000-0000-4000-8000-0000000d0a0a'::uuid
                   when 'B' then '00000000-0000-4000-8000-0000000d0b0b'::uuid
                   when 'C' then '00000000-0000-4000-8000-0000000d0c0c'::uuid
                   when 'E' then '00000000-0000-4000-8000-0000000d0e0e'::uuid
                   when 'F' then '00000000-0000-4000-8000-0000000d0f0f'::uuid end
$$;

insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('vendor_drill', 'vendor', 'Drill vendor', 'vendor-drill', 'vendor');
create temp table v as select id from public.sources where key = 'vendor_drill';
create temp table o as select id from public.sources where key = 'overture';
create temp table pa as select id from public.sources where key = 'partner';

insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.p('A'), 'Drill Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.79, -1.29), 4326)::extensions.geography, 'live',
   '{"overture":"drill-ov-a","vendor_drill":"drill-v-a"}'),
  (pg_temp.p('B'), 'Drill Lounge', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.78, -1.28), 4326)::extensions.geography, 'live',
   '{"vendor_drill":"drill-v-b"}'),
  (pg_temp.p('C'), 'Drill Park', 'family', extensions.st_setsrid(extensions.st_makepoint(36.77, -1.27), 4326)::extensions.geography, 'live',
   '{"overture":"drill-ov-c"}');
insert into public.place_sources (place_id, source, source_id, licence, raw_facts) values
  (pg_temp.p('A'), 'overture', 'drill-ov-a', 'CDLA-Permissive-2.0', '{"name":"Drill Cafe"}'),
  (pg_temp.p('A'), 'vendor_drill', 'drill-v-a', 'vendor', '{"phone":"+000 vendor"}'),
  (pg_temp.p('B'), 'vendor_drill', 'drill-v-b', 'vendor', '{}'),
  (pg_temp.p('C'), 'overture', 'drill-ov-c', 'CDLA-Permissive-2.0', '{}');

-- Per-field values. A: name and phone from open data, a competing vendor phone, vendor-only hours
-- and website. B: everything from the vendor.
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence) values
  (pg_temp.p('A'), 'name', '"Drill Cafe"', (select id from o), 'open', 0.8),
  (pg_temp.p('A'), 'phone', '"+000 open"', (select id from o), 'open', 0.6),
  (pg_temp.p('A'), 'phone', '"+000 vendor"', (select id from v), 'vendor', 0.9),
  (pg_temp.p('A'), 'hours', '{"0":["09:00-17:00"]}', (select id from v), 'vendor', 0.9),
  (pg_temp.p('A'), 'website', '"https://drill.example"', (select id from v), 'vendor', 0.9),
  (pg_temp.p('B'), 'name', '"Drill Lounge"', (select id from v), 'vendor', 0.9),
  (pg_temp.p('B'), 'category', '"drinks"', (select id from v), 'vendor', 0.9),
  (pg_temp.p('B'), 'phone', '"+000 lounge"', (select id from v), 'vendor', 0.9);
select private.recompute_place_fields(pg_temp.p('A'));
select private.recompute_place_fields(pg_temp.p('B'));

insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of) values
  (pg_temp.p('A'), (select id from v), 4.4, 120, current_date), (pg_temp.p('B'), (select id from v), 4.1, 40, current_date);
insert into public.place_review_excerpts (place_id, source_id, body, rating, market) values
  (pg_temp.p('A'), (select id from v), 'Drill excerpt', 4, 'KE');
insert into public.place_photos (place_id, outside_url, origin, source_id) values
  (pg_temp.p('A'), 'https://photos.example/drill', 'link_only', (select id from v));
insert into public.deals (place_id, title, terms, source_id, listing_status) values
  (pg_temp.p('A'), 'Drill happy hour', 'Test terms', (select id from v), 'live');

insert into public.events (id, title, starts_at, place_id, listing_status) values
  (pg_temp.p('E'), 'Drill Night', now() + interval '5 days', pg_temp.p('A'), 'live'),
  (pg_temp.p('F'), 'Drill Gig', now() + interval '6 days', pg_temp.p('B'), 'live');
insert into public.event_sources (event_id, source_id, url) values
  (pg_temp.p('E'), (select id from v), 'https://vendor.example/e'),
  (pg_temp.p('E'), (select id from pa), 'https://partner.example/e'),
  (pg_temp.p('F'), (select id from v), 'https://vendor.example/f');
insert into public.candidates (kind, fields, source_id) values ('place', '{}', (select id from v));
insert into public.page_cache (url_hash, source_id) values ('drill-hash', (select id from v));
insert into public.answer_cache (key, result_ids, expires_at) values
  ('drill-answer', array[pg_temp.p('B'), pg_temp.p('C')], now() + interval '1 day'),
  ('other-answer', array[pg_temp.p('C')], now() + interval '1 day');
update public.places set embedding = '[1,0,0]' where id in (pg_temp.p('A'), pg_temp.p('B'));

-- Before ------------------------------------------------------------------------------------------
select is((select phone from public.places where id = pg_temp.p('A')), '+000 open',
          'before: open data beats the vendor for A''s phone, though the vendor is more confident');
select is((select website from public.places where id = pg_temp.p('A')), 'https://drill.example', 'before: A shows the vendor-only website');
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.85, -1.2))'), 4::bigint,
          'before: the map shows P1, A, B and C');

-- Purge -----------------------------------------------------------------------------------------
create temp table report as select private.purge_source((select id from v)) as r;

select is((select (r ->> 'place_field_values')::int from report), 6, 'report: 6 field values removed');
select is((select (r ->> 'place_sources')::int from report), 2, 'report: 2 source records removed');
select is((select (r ->> 'event_sources')::int from report), 2, 'report: 2 event sightings removed');
select is((select (r ->> 'places_hidden')::int from report), 1, 'report: 1 place hidden');
select is((select (r ->> 'events_hidden')::int from report), 1, 'report: 1 event hidden');
select ok((select r ? 'seconds' from report), 'report: time taken is recorded');

-- Nothing from the vendor is left anywhere.
select is((select count(*)::int from public.place_field_values where source_id = (select id from v)), 0, 'no vendor field values left');
select is((select count(*)::int from public.place_ratings_external where source_id = (select id from v)), 0, 'no vendor ratings left');
select is((select count(*)::int from public.place_review_excerpts where source_id = (select id from v)), 0, 'no vendor excerpts left');
select is((select count(*)::int from public.event_sources where source_id = (select id from v)), 0, 'no vendor event sightings left');
select is((select count(*)::int from public.place_sources where source = 'vendor_drill'), 0, 'no vendor source records left');
select is((select count(*)::int from public.place_photos where source_id = (select id from v)), 0, 'no vendor photo links left');
select is((select count(*)::int from public.place_external_ids where system = 'vendor_drill'), 0, 'no vendor IDs left');
select is((select count(*)::int from public.places where source_ids ? 'vendor_drill'), 0, 'no vendor IDs in places.source_ids');
select is((select count(*)::int from public.candidates where source_id = (select id from v)), 0, 'no vendor candidates left');
select is((select count(*)::int from public.page_cache where source_id = (select id from v)), 0, 'no cached vendor pages left');
select is((select listing_status from public.deals where title = 'Drill happy hour'), 'removed', 'the vendor''s deal is removed');
select ok((select paused from public.sources where key = 'vendor_drill'), 'the source is paused, so no adapter reads it again');

-- A keeps its page with its other values; B is hidden, not broken; C is untouched.
select is((select listing_status from public.places where id = pg_temp.p('A')), 'live', 'A is still live');
select is((select phone from public.places where id = pg_temp.p('A')), '+000 open', 'A keeps its open-data phone');
select is((select hours from public.places where id = pg_temp.p('A')), null, 'A''s vendor-only hours are cleared');
select is((select website from public.places where id = pg_temp.p('A')), null, 'A''s vendor-only website is cleared');
select is((select name from public.places where id = pg_temp.p('A')), 'Drill Cafe', 'A keeps its name');
select is((select listing_status from public.places where id = pg_temp.p('B')), 'hidden', 'B, vendor only, is hidden');
select is((select listing_status from public.places where id = pg_temp.p('C')), 'live', 'C is untouched');
select is((select listing_status from public.events where id = pg_temp.p('E')), 'live', 'E keeps its partner sighting and stays live');
select is((select listing_status from public.events where id = pg_temp.p('F')), 'hidden', 'F, vendor only, is hidden');
select is((select count(*)::int from public.places where id in (pg_temp.p('A'), pg_temp.p('B')) and embedding is not null), 0,
          'embeddings of touched places are cleared for re-embedding');
select ok((select search_text @@ to_tsquery('simple', 'drill') from public.places where id = pg_temp.p('A')), 'A''s search text still works');
select is((select count(*)::int from public.answer_cache where key = 'drill-answer'), 0, 'cached answers that showed a touched place are cleared');
select is((select count(*)::int from public.answer_cache where key = 'other-answer'), 1, 'other cached answers stay');

-- Pages still work for the public.
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.85, -1.2))'), 3::bigint,
          'after: the map shows P1, A and C, and no error');
select is(pg_temp.rows('anon', format('select name, category, location, phone, hours from public.places where id = %L', pg_temp.p('A'))), 1::bigint,
          'after: A''s place page reads fine signed out');
select is(pg_temp.rows('anon', format('select 1 from public.places where id = %L', pg_temp.p('B'))), 0::bigint,
          'after: B''s page shows as not found, not as a broken page');
select is(pg_temp.rows('anon', format('select 1 from public.events where id = %L', pg_temp.p('E'))), 1::bigint, 'after: E''s page reads fine');

-- Proof kept.
select is((select count(*)::int from public.purge_runs where source_id = (select id from v) and finished_at is not null), 1,
          'a purge run is recorded with its report');
select is((select count(*)::int from public.audit_log where action = 'purge_source' and target_id = (select id::text from v)), 1,
          'the purge is in the audit log');
select is((select count(*)::int from public.warehouse_tombstones where source_id = (select id from v)), 4,
          'the warehouse is told to tombstone the 4 touched items');
select is(private.verify_chain('audit_log'), null, 'the audit chain still checks out');

-- A second run is harmless.
select is((private.purge_source((select id from v)) ->> 'place_field_values')::int, 0, 'running the purge again removes nothing more');

-- Opt-outs: nothing live comes from an opted-out pattern.
insert into public.source_optouts (pattern, scope) values ('partner.example', 'domain');
select is((select count(*)::int from private.optout_violations()), 1, 'the nightly opt-out check finds E (still read from partner.example)');

select * from finish();
rollback;
