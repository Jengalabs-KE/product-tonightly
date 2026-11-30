-- B27 vendor import: rights on the run log and rating holds, the purge hook, the stopped-source
-- check on holds, and the API's read of the Google tile with every switch applied.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('vendor.t27', 'vendor', 'Test vendor (B27)', 'vendor.t27.example', 'vendor');
update public.places set country = 'KE' where id = pg_temp.id('P1');
insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P1'), 'vendor.t27', 'ChIJt27');
insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
values (pg_temp.id('P1'), (select id from public.sources where key = 'vendor.t27'), 4.4, 1210, '2026-11-12');
insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
select pg_temp.id('P1'), (select id from public.sources where key = 'vendor.t27'), 'Test excerpt ' || n, 4, date '2026-11-01' + n, 'KE'
from generate_series(1, 6) n;
insert into public.vendor_import_runs (source_id, mode) values ((select id from public.sources where key = 'vendor.t27'), 'import');
insert into public.vendor_rating_holds (place_id, source_id, old_rating, old_count, new_rating, new_count, new_as_of, reasons)
values (pg_temp.id('P1'), (select id from public.sources where key = 'vendor.t27'), 4.4, 1210, 3.1, 4000, '2026-12-12',
        array['rating_jump', 'count_jump']);

-- 1. Rights ---------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.vendor_import_runs'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.vendor_rating_holds'::regclass),
          'row-level security is on for the run log and the holds');
select is(pg_temp.rows('anon', 'select 1 from public.vendor_import_runs'), -1::bigint, 'signed-out visitors cannot read import runs');
select is(pg_temp.rows('anon', 'select 1 from public.vendor_rating_holds'), -1::bigint, 'signed-out visitors cannot read holds');
select is(pg_temp.rows('carol', 'select 1 from public.vendor_import_runs'), 0::bigint, 'a signed-in stranger sees no run');
select is(pg_temp.rows('carol', 'select 1 from public.vendor_rating_holds'), 0::bigint, 'a signed-in stranger sees no hold');
select is(pg_temp.rows('vince', 'select 1 from public.vendor_rating_holds'), 0::bigint, 'venue staff do not see the vendor''s holds');
select is(pg_temp.rows('sam', 'select 1 from public.vendor_import_runs'), 1::bigint, 'the curator sees the runs');
select is(pg_temp.rows('fran', 'select 1 from public.vendor_rating_holds'), 1::bigint, 'the founder sees the holds');
select is(pg_temp.try('fran', 'update public.vendor_rating_holds set state = ''accepted'''), '42501',
          'staff settle holds through the importer, not by writing the table');
select ok(not has_function_privilege('anon', 'private.place_vendor_ratings(uuid, character)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.place_vendor_ratings(uuid, character)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.place_vendor_ratings(uuid, character)', 'EXECUTE'),
          'only the service key reads the Google tile through the function');
select ok(not has_function_privilege('service_role', 'private.b27_on_purge_started()', 'EXECUTE'),
          'the purge hook is not callable');

-- 2. Seeds --------------------------------------------------------------------------------------
select ok(exists (select 1 from public.sources s join public.vendor_flag_paused f on f.source_id = s.id
                  where s.key = 'vendor.apify' and s.type = 'vendor' and s.licence_class = 'vendor' and s.paused),
          'the Apify vendor source exists, paused by the vendor switch (off by default, plan/10)');
select is(pg_temp.rows('anon', 'select 1 from public.vendor_switched_off_places'), -1::bigint, 'signed-out visitors cannot read the switch''s list');
select is(pg_temp.rows('carol', 'select 1 from public.vendor_flag_paused'), 0::bigint, 'a signed-in stranger sees nothing of it');
select is((select value -> 'KE' -> 0 ->> 'from' from public.app_config where key = 'vendor_review_text.plan'), '2027-03-01',
          'review text in Kenya turns on for the closed beta (DECISIONS 25)');
select is((select value -> 'KE' -> 1 ->> 'on' from public.app_config where key = 'vendor_review_text.plan'), 'false',
          'and off at public launch');
select is((select value from public.app_config where scope = 'country:KE' and key = 'vendor_review_text'), 'false'::jsonb,
          'until then it stays off');

select is((select value from public.app_config where scope = 'global' and key = 'vendor_sources'), 'false'::jsonb,
          'vendor data is off by default (plan/10)');
select is(private.vendor_source_on(), false, 'so start-up checks see the vendor source off');
select is(private.place_vendor_ratings(pg_temp.id('P1')), '[]'::jsonb, 'off: no Google tile is served');
select ok(has_function_privilege('service_role', 'private.vendor_source_on()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.vendor_source_on()', 'EXECUTE'),
          'the start-up check is for the service key');

-- 3. The API's read (vendor data switched on, as the founder may after the coverage test) ---------
update public.app_config set value = 'true' where scope = 'global' and key = 'vendor_sources';
select is(private.vendor_source_on(), true, 'switched on: start-up checks see it');
select is((select paused from public.sources where key = 'vendor.apify'), false, 'and the switch let the Apify source go');
select is((private.place_vendor_ratings(pg_temp.id('P1')) -> 0 ->> 'line'),
          'Google rating 4.4 (1,210), via third-party data, checked 12 Nov', 'the data plan''s label');
select is((private.place_vendor_ratings(pg_temp.id('P1')) -> 0 ->> 'moreUrl'),
          'https://www.google.com/maps/place/?q=place_id:ChIJt27', 'a link to read more on Google Maps');
select is(jsonb_array_length(private.place_vendor_ratings(pg_temp.id('P1')) -> 0 -> 'excerpts'), 0,
          'review text off: no excerpt is served');
update public.app_config set value = 'true' where scope = 'country:KE' and key = 'vendor_review_text';
select is(jsonb_array_length(private.place_vendor_ratings(pg_temp.id('P1')) -> 0 -> 'excerpts'), 5,
          'review text on: at most five excerpts');
select is((private.place_vendor_ratings(pg_temp.id('P1')) -> 0 -> 'excerpts' -> 0 ->> 'author'), 'A Google Maps reviewer',
          'never a reviewer''s name');
select is((private.place_vendor_ratings(pg_temp.id('P1')) -> 0 -> 'excerpts' -> 0 ->> 'text'), 'Test excerpt 6',
          'newest first');
insert into public.app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', 'false');
select is(private.place_vendor_ratings(pg_temp.id('P1')), '[]'::jsonb, 'vendor sources off for the city: nothing served');
delete from public.app_config where scope = 'city:nairobi' and key = 'vendor_sources';
select is(private.place_vendor_ratings(pg_temp.id('P2')), '[]'::jsonb, 'a hidden place serves nothing');

-- 3b. The switch hides a place only the vendor knew, and brings it back ---------------------------
insert into public.places (id, name, category, location, listing_status, source_ids)
values ('00000000-0000-4000-8000-0000000027e1', 'Test Vendor Only Bar', 'drinks',
        extensions.st_setsrid(extensions.st_makepoint(36.81, -1.27), 4326)::extensions.geography, 'live', '{}');
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
values ('00000000-0000-4000-8000-0000000027e1', 'name', '"Test Vendor Only Bar"', (select id from public.sources where key = 'vendor.t27'), 'vendor', true);
update public.app_config set value = 'false' where scope = 'global' and key = 'vendor_sources';
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000027e1'), 'hidden',
          'vendor data off: a place only the vendor knew is hidden at once');
select is((select listing_status from public.places where id = pg_temp.id('P1')), 'live', 'a place with no vendor-only values stays');
update public.app_config set value = 'true' where scope = 'global' and key = 'vendor_sources';
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000027e1'), 'live',
          'on again: it comes back');

-- 4. A stopped source writes no hold ---------------------------------------------------------------
update public.sources set paused = true where key = 'vendor.t27';
select is(private.place_vendor_ratings(pg_temp.id('P1')), '[]'::jsonb, 'paused: nothing served at once');
select throws_ok(
  $$ insert into public.vendor_rating_holds (place_id, source_id, new_rating, new_count, new_as_of, reasons)
     values (pg_temp.id('P2'), (select id from public.sources where key = 'vendor.t27'), 4, 1, current_date, array['count_drop']) $$,
  '55000', null, 'a paused source cannot write a hold');
update public.sources set paused = false where key = 'vendor.t27';

-- 5. The purge hook -------------------------------------------------------------------------------
insert into public.candidates (id, kind, fields, source_id, decision)
values ('00000000-0000-4000-8000-0000000027c1', 'place', '{"signal": "match", "vendor_id": "ChIJt27b"}',
        (select id from public.sources where key = 'vendor.t27'), 'queued');
insert into public.verification_queue (id, candidate_id, reason_codes, due_by)
values ('00000000-0000-4000-8000-0000000027a1', '00000000-0000-4000-8000-0000000027c1', array['mid_confidence'], now() + interval '3 days');
-- P1 is also known from open data, so it must stay listed.
insert into public.place_sources (place_id, source, source_id, licence) values (pg_temp.id('P1'), 'overture', 'ov-t27', 'CDLA-Permissive-2.0');
select lives_ok($$ select private.purge_source((select id from public.sources where key = 'vendor.t27')) $$, 'the purge runs');
select is((select count(*)::int from public.vendor_rating_holds h join public.sources s on s.id = h.source_id where s.key = 'vendor.t27'),
          0, 'the purge removes the vendor''s held ratings');
select is((select state || ':' || decision from public.verification_queue where id = '00000000-0000-4000-8000-0000000027a1'),
          'decided:reject', 'and closes its open queue rows, so none waits with nothing behind it');
select is((select count(*)::int from public.place_review_excerpts e join public.sources s on s.id = e.source_id where s.key = 'vendor.t27'),
          0, 'no excerpt from the vendor is left');
select is((select count(*)::int from public.vendor_import_runs r join public.sources s on s.id = r.source_id where s.key = 'vendor.t27'),
          1, 'the run log stays: it holds counts, not vendor content');
select is((select listing_status from public.places where id = pg_temp.id('P1')), 'live', 'the place page still stands');
select is((select name || '|' || listing_status from public.places where id = '00000000-0000-4000-8000-0000000027e1'),
          'Listing removed|hidden', 'a place only the vendor knew keeps its row but none of the vendor''s content');

select * from finish();
rollback;
