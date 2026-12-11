-- ps203: Plansy kinds. A new place is pending; the job's decisions move the category as our value,
-- so a source reload does not undo an everyday ruling and a venue's own answer still wins; a
-- person's decision is never overwritten; the staff action takes only the fixed values and staff
-- roles, and writes an audit row. Made-up places only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.k(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000203000' || lpad(n, 2, '0'))::uuid $$;
create or replace function pg_temp.pt() returns extensions.geography language sql immutable as $$
  select extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography $$;
create or replace function pg_temp.rec(p uuid, verdict text, method text default 'mapped', conf real default 0.95,
                                        suggested text default null) returns text language sql as $$
  select private.place_kind_record(p, verdict, method, conf, 'test', array['test_word'], suggested) $$;
create or replace function pg_temp.cat(p uuid) returns text language sql as $$
  select category from public.places where id = p $$;
create or replace function pg_temp.pending(p uuid) returns boolean language sql as $$
  select exists (select 1 from private.place_kind_pending(null, null, null, null, 100000) x where x.place_id = p) $$;
create temp table ve as select id from public.sources where key = 'venue';
create temp table st as select id from public.sources where key = 'staff';

-- Places as the Overture loader writes them (one source each).
insert into public.places (id, name, category, subcategory, location, source_ids, listing_status) values
  (pg_temp.k('1'), 'Test Cowork Hub', 'business', 'coworking_space', pg_temp.pt(), '{"overture":"ps203-1"}', 'live'),
  (pg_temp.k('2'), 'Test Unknown Spot', 'other', null, pg_temp.pt(), '{"overture":"ps203-2"}', 'live'),
  (pg_temp.k('3'), 'Test Venue Bar', 'drinks', 'bar', pg_temp.pt(), '{"overture":"ps203-3"}', 'live'),
  (pg_temp.k('4'), 'Test Museum', 'culture', 'museum', pg_temp.pt(), '{"overture":"ps203-4"}', 'live'),
  (pg_temp.k('5'), 'Test Edited Place', 'food', 'restaurant', pg_temp.pt(), '{"overture":"ps203-5"}', 'live'),
  (pg_temp.k('6'), 'Test Other Gallery', 'other', null, pg_temp.pt(), '{"overture":"ps203-6"}', 'live');

-- 1. A new place with no row is pending ------------------------------------------------------------
select ok(pg_temp.pending(pg_temp.k('1')) and pg_temp.pending(pg_temp.k('2')),
  'a new place from any loader, with no kind row, is picked up by the next run');
select is((select overture_nodes from private.place_kind_pending(null, null, null, null, 100000) where place_id = pg_temp.k('1')),
  null::text[], 'the pending list carries category words only (no hierarchy here)');

-- 2. Everyday moves the category to other, as our value --------------------------------------------
select is(pg_temp.rec(pg_temp.k('1'), 'everyday'), 'sorted', 'the job sorts an office as everyday');
select is(pg_temp.cat(pg_temp.k('1')), 'other', 'an everyday place gets category other (hidden in the app)');
select is((select count(*)::int from public.place_field_values
            where place_id = pg_temp.k('1') and field = 'category' and source_id = (select id from st)
              and licence_class = 'ours' and value = '"other"'), 1,
  '...written as our value (source staff, licence ours)');
select ok(not pg_temp.pending(pg_temp.k('1')), 'a sorted place is not pending');

-- A source reload writes its category again: the recompute puts ours back.
update public.places set category = 'business', last_seen = now() where id = pg_temp.k('1');
select is(pg_temp.cat(pg_temp.k('1')), 'other', 'a source reload does not undo an everyday ruling');
update public.places set category = 'business', last_seen = now() where id = pg_temp.k('1');
select is(pg_temp.cat(pg_temp.k('1')), 'other', '...nor does the reload after that');

-- A source that changes its own category word makes the place pending again.
-- This whole test is one transaction, so now() never moves: without the next line the old and new
-- values tie on fetched_at, and on a tie either row may win (the recompute has no tie-break). So the
-- earlier load is dated a day back to make the new value newer.
-- Known gap, not covered here: the recompute ranks by licence, then confidence, then fetched_at. A
-- reload at a LOWER confidence can still lose to the older value. These places have no confidence, so
-- this test cannot show it. It needs its own migration and tests.
update public.place_field_values set fetched_at = now() - interval '1 day' where place_id = pg_temp.k('1');
update public.places set subcategory = 'event_venue' where id = pg_temp.k('1');
select ok(pg_temp.pending(pg_temp.k('1')), 'a place whose source category changed is sorted again');
select is(pg_temp.rec(pg_temp.k('1'), 'event_venue'), 'sorted', 'the new kind is recorded');
select is(pg_temp.cat(pg_temp.k('1')), 'business', 'our earlier everyday value is taken back: the source category returns');

-- 3. A venue's own answer still wins ---------------------------------------------------------------
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.k('3'), 'category', '"drinks"', (select id from ve), 'venue');
select private.recompute_place_fields(pg_temp.k('3'));
select is(pg_temp.rec(pg_temp.k('3'), 'everyday', 'model', 0.9), 'sorted', 'a sure model answer is recorded');
select is(pg_temp.cat(pg_temp.k('3')), 'drinks', 'a venue''s own category beats our everyday value');

-- 4. Outside the list: no kind, category kept ------------------------------------------------------
select is(pg_temp.rec(pg_temp.k('4'), 'outside'), 'outside', 'a museum is marked outside the list');
select is(pg_temp.cat(pg_temp.k('4')), 'culture', '...and keeps its category');
select is((select kind from public.place_kinds where place_id = pg_temp.k('4')), null, '...with no kind');
select is(pg_temp.rec(pg_temp.k('6'), 'outside', 'model', 0.9), 'review',
  'outside on a place in other goes to review (nothing says which of the 10 it is)');

-- 5. A going-out kind on a place in other gives it the matching category ----------------------------
select is(pg_temp.rec(pg_temp.k('2'), 'review', 'model', 0.4, 'bar'), 'review', 'an unsure answer goes to review');
select is(pg_temp.cat(pg_temp.k('2')), 'other', '...and changes nothing');
select is((select suggested from public.place_kinds where place_id = pg_temp.k('2')), 'bar', '...with its suggestion');

-- 6. The staff action -------------------------------------------------------------------------------
select is(pg_temp.try('mo', format($$select private.admin_place_kind_set(%L, %L, 'bar')$$, pg_temp.uid('mo'), pg_temp.k('2'))),
  '42501', 'a signed-in user cannot call the action');
select is(pg_temp.try('service', format($$select private.admin_place_kind_set(%L, %L, 'bar')$$, pg_temp.uid('mo'), pg_temp.k('2'))),
  '42501', 'a moderator may not set kinds');
select is(pg_temp.try('service', format($$select private.admin_place_kind_set(%L, %L, 'nightclub')$$, pg_temp.uid('sam'), pg_temp.k('2'))),
  '22023', 'a value off the list is refused');
select is(pg_temp.try('service', format($$select private.admin_place_kind_set(%L, %L, 'outside')$$, pg_temp.uid('sam'), pg_temp.k('2'))),
  '22023', 'outside on a place in other is refused (set its category first)');
select is(pg_temp.try('service', format($$select private.admin_place_kind_set(%L, %L, 'bar', 'checked the photos')$$,
                                         pg_temp.uid('sam'), pg_temp.k('2'))),
  'ok', 'a curator accepts the suggestion');
select is(pg_temp.cat(pg_temp.k('2')), 'drinks', 'a bar in other moves to drinks');
select is((select (state, kind, method, decided_by)::text from public.place_kinds where place_id = pg_temp.k('2')),
  (select ('sorted', 'bar', 'person', pg_temp.uid('sam'))::text), 'the row names the person');
select is((select count(*)::int from public.audit_log where action = 'admin.place_kind.set' and target_id = pg_temp.k('2')::text
            and detail ->> 'kind' = 'bar' and detail -> 'before' ->> 'suggested' = 'bar'), 1,
  'the action writes one audit row with the before and after');

-- 7. A person's decision is never overwritten ------------------------------------------------------
select is(pg_temp.rec(pg_temp.k('2'), 'everyday'), 'kept', 'the job leaves a person''s decision alone');
select is(pg_temp.cat(pg_temp.k('2')), 'drinks', '...and its category');
update public.places set subcategory = 'office' where id = pg_temp.k('2');
select ok(not pg_temp.pending(pg_temp.k('2')), 'a person''s decision is not re-sorted when the source changes');
update public.place_kinds set method = 'mapped', kind = 'everyday' where place_id = pg_temp.k('2');
select is((select method from public.place_kinds where place_id = pg_temp.k('2')), 'person',
  'even a direct update cannot replace a person''s row with a job''s');
select is(pg_temp.try('service', format($$select private.place_kind_record(%L, 'bar', 'person', 1, 'x')$$, pg_temp.k('5'))),
  '22023', 'the job cannot record a person''s decision');

-- A category set by a person on the Places screen is not moved by the job.
select private.admin_place_edit(pg_temp.uid('sam'), pg_temp.k('5'), '{"category":"food"}'::jsonb, 'checked');
select is(pg_temp.rec(pg_temp.k('5'), 'everyday'), 'review', 'the job does not override a person''s category edit');
select is(pg_temp.cat(pg_temp.k('5')), 'food', '...the category stays');

-- 7b. Foursquare labels, as the open places loader (ps201) writes them -----------------------------
-- The loader's own migration adds the 'fsq' source row; the test adds it so it runs without that file.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule)
values ('fsq', 'dataset', 'Foursquare Open Source Places', 'https://opensource.foursquare.com/os-places/',
        'open', 1, 0.75, 'weekly')
on conflict (key) do nothing;
-- That migration ships the source paused; switched on here, inside this rolled-back test.
update public.sources set paused = false, opted_out = false where key = 'fsq';
insert into public.places (id, name, category, subcategory, location, source_ids, listing_status) values
  (pg_temp.k('7'), 'Test Donut House', 'other', null, pg_temp.pt(), '{"fsq":"ps203-7"}', 'live'),
  (pg_temp.k('8'), 'Test Old Key Spot', 'other', null, pg_temp.pt(), '{"fsq":"ps203-8"}', 'live'),
  (pg_temp.k('9'), 'Test Older Key Spot', 'other', null, pg_temp.pt(), '{"fsq":"ps203-9"}', 'live');
insert into public.place_sources (place_id, source, source_id, licence, raw_facts) values
  (pg_temp.k('7'), 'fsq', 'ps203-7', 'Apache-2.0',
   '{"version":"1","category_ids":["a","b"],"category_labels":["Dining and Drinking > Bakery > Donut Shop","Dining and Drinking > Bar > Cocktail Bar"],"matched_label":null}'),
  (pg_temp.k('8'), 'fsq', 'ps203-8', 'Apache-2.0', '{"categories":[{"name":"Retail > Clothing Store"}]}'),
  (pg_temp.k('9'), 'fsq', 'ps203-9', 'Apache-2.0', '{"fsq_category_labels":["Nightlife Spot > Lounge"]}');
select is((select foursquare from private.place_kind_pending(null, null, null, null, 100000) where place_id = pg_temp.k('7')),
  array['Dining and Drinking > Bakery > Donut Shop', 'Dining and Drinking > Bar > Cocktail Bar'],
  'a Foursquare row gives its category_labels, whole paths, to the sorting job');
select is((select foursquare from private.place_kind_pending(null, null, null, null, 100000) where place_id = pg_temp.k('8')),
  array['Retail > Clothing Store'], 'the older "categories" key still works');
select is((select foursquare from private.place_kind_pending(null, null, null, null, 100000) where place_id = pg_temp.k('9')),
  array['Nightlife Spot > Lounge'], 'the older "fsq_category_labels" key still works');

-- 8. Who reads ------------------------------------------------------------------------------------
select is(pg_temp.rows('carol', 'select * from public.place_kinds'), 0::bigint, 'a user reads no kinds');
select is(pg_temp.rows('anon', 'select * from public.place_kinds'), -1::bigint, 'signed-out visitors cannot read kinds');
select ok(pg_temp.rows('sam', 'select * from public.place_kinds') >= 6, 'staff read kinds');
select is(pg_temp.rows('carol', 'select * from public.admin_place_kind_queue'), 0::bigint, 'a user sees no review queue');
select ok(pg_temp.rows('sam', format('select * from public.admin_place_kind_queue where place_id in (%L, %L)',
                                     pg_temp.k('5'), pg_temp.k('6'))) = 2, 'a curator sees the review queue');
select is(pg_temp.try('carol', format($$select private.place_kind_record(%L, 'bar', 'mapped', 1, 'x')$$, pg_temp.k('4'))),
  '42501', 'users cannot record kinds');
select is(pg_temp.try('carol', $$insert into public.place_kinds (place_id, state, kind, method) values
  ('00000000-0000-4000-8000-000020300004', 'sorted', 'bar', 'person')$$), '42501', 'users cannot write the table');

select * from finish();
rollback;
