-- Final review, fix 3: a purged or paused source cannot come back.
-- plan/03 11.5: "One flag per source in `sources` stops all reads at once." Before this fix the flag
-- only hid values at read time. A vendor load that was still running when the purge ran, or the
-- vendor's next scheduled run, put its places straight back on the public map.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.sources (id, key, type, name, url_or_handle, licence_class)
values ('00000000-0000-4000-8000-00000000aa01', 'vendor_guard', 'vendor', 'Guard vendor', 'vendor-guard', 'vendor');
create or replace function pg_temp.v() returns uuid language sql immutable as $$ select '00000000-0000-4000-8000-00000000aa01'::uuid $$;
create or replace function pg_temp.place_sql(id text, name text, src text) returns text language sql as $f$
  select format($$insert into public.places (id, name, category, location, source_ids)
                  values (%L, %L, 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, %L)$$,
                '00000000-0000-4000-8000-00000000bb' || id, name, jsonb_build_object(src, 'x' || id))
$f$;

-- The vendor loads a place, then the source is purged.
select is(pg_temp.try('service', pg_temp.place_sql('01', 'Guard Place One', 'vendor_guard')), 'ok', 'before the purge the vendor can load a place');
insert into public.place_sources (place_id, source, source_id, licence) values ('00000000-0000-4000-8000-00000000bb01', 'vendor_guard', 'x01', 'vendor');
insert into public.events (id, title, starts_at, venue_text, listing_status)
values ('00000000-0000-4000-8000-00000000ee01', 'Guard Night', now() + interval '3 days', 'Somewhere', 'live');
select private.purge_source(pg_temp.v());
select is(pg_temp.rows('anon', $$select 1 from public.places where name like 'Guard Place%'$$), 0::bigint, 'after the purge the vendor''s place is off the map');

-- The vendor's next run (or a load that was still in flight) tries to write again.
select is(pg_temp.try('service', pg_temp.place_sql('02', 'Guard Place Two', 'vendor_guard')), '55000',
          'a loader cannot add a place from the purged source');
select is((select count(*)::int from public.places where name = 'Guard Place Two'), 0, '...no row is left behind');
select is(pg_temp.rows('anon', $$select 1 from public.places where name like 'Guard Place%'$$), 0::bigint, '...and nothing comes back on the map');
select is(pg_temp.try('service', $$insert into public.place_sources (place_id, source, source_id, licence)
            values ('00000000-0000-4000-8000-0000000000e1', 'vendor_guard', 'late', 'vendor')$$), '55000', 'no source record');
select is(pg_temp.try('service', format($$insert into public.place_field_values (place_id, field, value, source_id, licence_class)
            values (%L, 'phone', '"+000"', %L, 'vendor')$$, pg_temp.id('P1'), pg_temp.v())), '55000', 'no field value');
select is(pg_temp.try('service', format($$insert into public.place_ratings_external (place_id, source_id, rating, as_of)
            values (%L, %L, 4.5, current_date)$$, pg_temp.id('P1'), pg_temp.v())), '55000', 'no rating');
select is(pg_temp.try('service', format($$insert into public.place_review_excerpts (place_id, source_id, body, market)
            values (%L, %L, 'late excerpt', 'KE')$$, pg_temp.id('P1'), pg_temp.v())), '55000', 'no review excerpt');
select is(pg_temp.try('service', format($$insert into public.place_photos (place_id, outside_url, origin, source_id)
            values (%L, 'https://photos.example/x', 'link_only', %L)$$, pg_temp.id('P1'), pg_temp.v())), '55000', 'no photo link');
select is(pg_temp.try('service', format($$insert into public.event_sources (event_id, source_id, url)
            values ('00000000-0000-4000-8000-00000000ee01', %L, 'https://vendor.example/late')$$, pg_temp.v())), '55000', 'no event sighting');
select is(pg_temp.try('service', format($$insert into public.deals (place_id, title, terms, source_id)
            values (%L, 'Late deal', 'terms', %L)$$, pg_temp.id('P1'), pg_temp.v())), '55000', 'no deal');
select is(pg_temp.try('service', format($$insert into public.candidates (kind, fields, source_id) values ('place', '{}', %L)$$, pg_temp.v())),
          '55000', 'no candidate');
select is(pg_temp.try('service', format($$insert into public.venue_changes (place_id, type, source_id) values (%L, 'new_menu', %L)$$,
          pg_temp.id('P1'), pg_temp.v())), '55000', 'no venue change');
select is(pg_temp.try('service', format($$insert into public.page_cache (url_hash, source_id) values ('late-hash', %L)$$, pg_temp.v())),
          '55000', 'no cached page');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P1'), 'website', '"https://ours.example"', (select id from public.sources where key = 'staff'), 'ours');
select is(pg_temp.try('service', format($$update public.place_field_values set source_id = %L where place_id = %L and field = 'website'$$,
          pg_temp.v(), pg_temp.id('P1'))), '55000', 'and an existing value cannot be re-labelled as the purged source''s');

-- Pausing alone does the same, and unpausing lifts it.
insert into public.sources (id, key, type, name, url_or_handle, licence_class)
values ('00000000-0000-4000-8000-00000000aa02', 'vendor_pause2', 'vendor', 'Pause vendor', 'vendor-pause2', 'vendor');
update public.sources set paused = true where key = 'vendor_pause2';
select is(pg_temp.try('service', pg_temp.place_sql('03', 'Guard Place Three', 'vendor_pause2')), '55000', 'a paused source stores nothing new');
update public.sources set paused = false where key = 'vendor_pause2';
select is(pg_temp.try('service', pg_temp.place_sql('03', 'Guard Place Three', 'vendor_pause2')), 'ok', 'unpaused, it loads again');
update public.sources set opted_out = true where key = 'vendor_pause2';
select is(pg_temp.try('service', pg_temp.place_sql('04', 'Guard Place Four', 'vendor_pause2')), '55000', 'an opted-out source stores nothing new');
-- A place whose only source is paused: an unnamed edit would be recorded as that source's value.
select is(pg_temp.try('service', $$update public.places set phone = '+000 edit' where name = 'Guard Place Three'$$), '55000',
          'an unnamed edit to a place whose only source is paused is refused (name the real writer)');
select set_config('tonightly.source', 'staff', true);
select is(pg_temp.try('service', $$update public.places set phone = '+000 edit' where name = 'Guard Place Three'$$), 'ok',
          '...a writer that names itself can still edit it');
select set_config('tonightly.source', '', true);

-- Other sources carry on.
select is(pg_temp.try('service', pg_temp.place_sql('05', 'Guard Place Five', 'overture')), 'ok', 'other sources are not affected');

-- B02's discovery store follows the same switch.
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref) values
  ('vendor:guard', 'vendor', 'vendor', 'vendor-test', pg_temp.v()),
  ('feed:optout', 'ical', 'organiser', 'public', null),
  ('feed:fine', 'ical', 'organiser', 'public', null);
update public.discovery_sources set opted_out = true where id = 'feed:optout';
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen, last_checked)
values ('evt_guard', 'event', 'Guard Gig', 'nightlife', 'scheduled', 0.9, 'queue', 'pending', '{}', now(), now());
create or replace function pg_temp.sighting_sql(src text) returns text language sql as $f$
  select format($$insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
                  values ('evt_guard', %L, 'm1', 'https://x.example/e', 'test', now(), '{}')$$, src)
$f$;
select is(pg_temp.try('service', pg_temp.sighting_sql('vendor:guard')), '55000', 'discovery: no sighting from a source whose plan/02 source is paused');
select is(pg_temp.try('service', pg_temp.sighting_sql('feed:optout')), '55000', 'discovery: no sighting from an opted-out source');
select is(pg_temp.try('service', pg_temp.sighting_sql('feed:fine')), 'ok', 'discovery: other sources carry on');

select * from finish();
rollback;
