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

-- Set-up writes its own field values below, so the automatic capture is off while the rows go in.
-- A is set up with its own field values below, so the automatic capture is off for its insert.
select set_config('tonightly.recompute', 'on', true);
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.p('A'), 'Drill Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.79, -1.29), 4326)::extensions.geography, 'live',
   '{"overture":"drill-ov-a","vendor_drill":"drill-v-a"}');
select set_config('tonightly.recompute', 'off', true);
insert into public.places (id, name, category, location, listing_status, source_ids) values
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

-- B02's discovery store has the same vendor, linked through source_ref.
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref)
values ('vendor:drill', 'vendor', 'vendor', 'vendor-test', (select id from v));
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen, last_checked)
values ('evt_drill', 'event', 'Drill Gig', 'nightlife', 'scheduled', 0.9, 'publish', 'live', '{"facts":"vendor"}', now(), now());
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
values ('evt_drill', 'vendor:drill', 'v1', 'https://vendor.example/f', 'vendor-test', now(), '{"title":"Drill Gig"}');
insert into public.discovery_history (item_id, action, detail) values ('evt_drill', 'discovered', '{"title":"Drill Gig"}');
insert into public.discovery_sources (id, adapter, source_type, licence) values ('partner:drill', 'ical', 'partner', 'partner');
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen, last_checked)
values ('evt_shared', 'event', 'Drill Night', 'nightlife', 'scheduled', 0.9, 'publish', 'live', '{"price":"VENDOR-PRICE"}', now(), now());
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts) values
  ('evt_shared', 'vendor:drill', 'v2', 'https://vendor.example/e', 'vendor-test', now(), '{"price":"VENDOR-PRICE"}'),
  ('evt_shared', 'partner:drill', 'p2', 'https://partner.example/e', 'partner', now(), '{"title":"Drill Night"}');
insert into public.discovery_history (item_id, action, detail) values ('evt_shared', 'merged', '{"quote":"VENDOR-QUOTE"}');
insert into public.discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at)
values ('url', 'https://x.example', 'test', 'venue', now(), now());
select throws_ok($$ delete from public.discovery_history $$, '42501', null, 'discovery history is append-only');

-- Before ------------------------------------------------------------------------------------------
select is((select phone from public.places where id = pg_temp.p('A')), '+000 open',
          'before: open data beats the vendor for A''s phone, though the vendor is more confident');
select is((select website from public.places where id = pg_temp.p('A')), 'https://drill.example', 'before: A shows the vendor-only website');
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.85, -1.2))'), 4::bigint,
          'before: the map shows P1, A, B and C');

insert into public.venue_changes (place_id, type, source_id, evidence)
values (pg_temp.p('A'), 'new_menu', (select id from v), '{"quote":"Drill vendor quote"}');
update public.events set description = 'Drill vendor blurb' where id = pg_temp.p('F');
create temp table before_counts as
  select (select count(*)::int from public.place_field_values where source_id = (select id from v)) as fv;

-- Purge -----------------------------------------------------------------------------------------
create temp table report as select private.purge_source((select id from v)) as r;

select is((select (r ->> 'place_field_values')::int from report), (select fv from before_counts),
          'report: every field value from the vendor removed (including what B''s direct insert recorded)');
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
select is((select count(*)::int from public.deals where title = 'Drill happy hour'), 0, 'the vendor''s deal is deleted, text and all');
select is((select count(*)::int from public.venue_changes where source_id = (select id from v)), 0,
          'the vendor''s venue-change evidence is deleted (the one exception to append-only)');
select is((select count(*)::int from public.places_history where row_id in (pg_temp.p('A'), pg_temp.p('B'))), 0,
          'no old version of a touched place is left (they held vendor values)');
select is((select count(*)::int from public.events_history where row_id in (pg_temp.p('E'), pg_temp.p('F'))), 0,
          'no old version of a touched event is left');
select is((select count(*)::int from public.deals_history), 0, 'no old version of the deal is left');
select is((select description from public.events where id = pg_temp.p('F')), null,
          'F, hidden, keeps only its bare facts: the vendor''s description is gone');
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

select is((select count(*)::int from public.discovery_item_sources where source_id = 'vendor:drill'), 0,
          'the discovery store keeps no sighting from the vendor');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'evt_drill'), 'taken_down:{}',
          'its vendor-only item is taken down and emptied');
select is((select count(*)::int from public.discovery_history where item_id = 'evt_drill'), 0, '...and its history is gone');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'evt_shared'), 'pending:{}',
          'an item another source also saw is emptied and sent back for a re-merge from what remains');
select is((select count(*)::int from public.discovery_history where detail::text like '%VENDOR-QUOTE%'), 0, 'no history quotes the vendor');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'evt_shared'), 1, 'the partner''s sighting stays');
select is(pg_temp.try('service', 'delete from public.discovery_takedowns'), '42501', 'takedown proof cannot be deleted by the service key');
select set_config('tonightly.purging_source', (select id::text from v), true);
select throws_ok($$ delete from public.discovery_takedowns $$, '42501', null, '...nor by the owner, even posing as a purge');
select set_config('tonightly.purging_source', '', true);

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

-- Pause: a paused source stops being served at once, and comes back when unpaused.
insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('vendor_pause', 'vendor', 'Pause vendor', 'vendor-pause', 'vendor');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.p('C'), 'website', '"https://pause.example"', (select id from public.sources where key = 'vendor_pause'), 'vendor');
select private.recompute_place_fields(pg_temp.p('C'));
select is((select website from public.places where id = pg_temp.p('C')), 'https://pause.example', 'before pausing: the value is served');
update public.sources set paused = true where key = 'vendor_pause';
select is((select website from public.places where id = pg_temp.p('C')), null, 'paused: the value is no longer served');
update public.sources set paused = false where key = 'vendor_pause';
select is((select website from public.places where id = pg_temp.p('C')), 'https://pause.example', 'unpaused: it is back');

-- The real loader's shape: columns written straight into places, the source named only in
-- source_ids. The values are recorded as field values from that source, so they can be purged,
-- and a venue's own answer beats a bulk reload.
insert into public.places (id, name, category, location, phone, website, source_ids) values
  ('00000000-0000-4000-8000-0000000d1111', 'Drill Loaded', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.76, -1.26), 4326)::extensions.geography,
   '+000 overture phone', 'https://overture.example', '{"overture":"drill-ov-l"}');
insert into public.place_sources (place_id, source, source_id, licence) values
  ('00000000-0000-4000-8000-0000000d1111', 'overture', 'drill-ov-l', 'CDLA-Permissive-2.0');
select cmp_ok((select count(*)::int from public.place_field_values where place_id = '00000000-0000-4000-8000-0000000d1111'
               and source_id = (select id from o) and field in ('phone', 'website', 'name')), '=', 3,
              'a direct load records its values as field values from Overture');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values ('00000000-0000-4000-8000-0000000d1111', 'phone', '"+000 venue phone"', (select id from public.sources where key = 'venue'), 'venue');
select private.recompute_place_fields('00000000-0000-4000-8000-0000000d1111');
update public.places set phone = '+000 overture new', last_seen = now() where id = '00000000-0000-4000-8000-0000000d1111';
select is((select phone from public.places where id = '00000000-0000-4000-8000-0000000d1111'), '+000 venue phone',
          'a bulk reload cannot overwrite the venue''s own phone');
select private.purge_source((select id from o));
select is((select phone from public.places where id = '00000000-0000-4000-8000-0000000d1111'), '+000 venue phone',
          'after purging Overture the venue''s phone stays');
select is((select website from public.places where id = '00000000-0000-4000-8000-0000000d1111'), null,
          'and the Overture-only website is gone');
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000d1111'), 'hidden',
          'with no name left from any live source, the place is hidden');
select is((select count(*)::int from public.place_field_values where source_id = (select id from o)), 0, 'no Overture value is left');
select is((select listing_status from public.places where id = pg_temp.p('C')), 'hidden', 'C, Overture only, is hidden too');
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.85, -1.2))'), 1::bigint,
          'the map still loads: only P1 is left');

-- A place with several sources cannot be changed by a writer that does not name itself.
update public.places set source_ids = '{"overture":"drill-ov-p1","google":"drill-g-p1"}' where id = pg_temp.id('P1');
select throws_ok(format($$update public.places set website = 'https://untraced.example' where id = %L$$, pg_temp.id('P1')),
          '23514', null, 'an unnamed writer cannot change a place with several sources (its values could not be purged)');
-- (Overture was purged above and stays paused, so the named writer here is our own check.)
select set_config('tonightly.source', 'staff', true);
update public.places set website = 'https://named.example' where id = pg_temp.id('P1');
select set_config('tonightly.source', '', true);
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P1') and field = 'website'
           and value = '"https://named.example"' and source_id = (select id from public.sources where key = 'staff')), 1,
          'a named writer''s change is recorded');
select set_config('tonightly.source', 'overture', true);
select throws_ok(format($$update public.places set website = 'https://late.example' where id = %L$$, pg_temp.id('P1')),
          '55000', null, 'the purged source itself can no longer write');
select set_config('tonightly.source', '', true);

-- Opt-outs: nothing live comes from an opted-out pattern.
insert into public.source_optouts (pattern, scope) values ('partner.example', 'domain');
select is((select count(*)::int from private.optout_violations()), 1, 'the nightly opt-out check finds E (still read from partner.example)');

select * from finish();
rollback;
