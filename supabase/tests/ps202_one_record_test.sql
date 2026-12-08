-- ps202: one record per place. The automatic merge (private.auto_merge_places), its refusals, its
-- rights, the exact split with admin_merge_undo, and the credit list across merged records.
-- Made-up places only.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table t (name text primary key, id uuid);
create or replace function pg_temp.place(p_name text, p_ids jsonb, p_status text default 'live') returns uuid
language sql as $$
  insert into public.places (name, category, location, listing_status, source_ids)
  values (p_name, 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.29), 4326)::extensions.geography,
          p_status, p_ids)
  returning id
$$;
create or replace function pg_temp.p(n text) returns uuid language sql stable as $$ select id from t where name = n $$;

insert into t values
  ('ov',   pg_temp.place('Test Merge Bar', '{"overture":"ps202-ov-1"}')),
  ('osm',  pg_temp.place('Test Merge Bar', '{"osm":"node/ps202-1"}')),
  ('used', pg_temp.place('Test Used Bar',  '{"osm":"node/ps202-2"}')),
  ('k2',   pg_temp.place('Test Used Bar',  '{"overture":"ps202-ov-2"}')),
  ('rm',   pg_temp.place('Test Gone Bar',  '{"osm":"node/ps202-3"}', 'removed')),
  ('k3',   pg_temp.place('Test Gone Bar',  '{"overture":"ps202-ov-3"}')),
  ('held', pg_temp.place('Test Held Bar',  '{"osm":"node/ps202-4"}')),
  ('k4',   pg_temp.place('Test Held Bar',  '{"overture":"ps202-ov-4"}')),
  ('hid',  pg_temp.place('Test Hidden Two', '{"osm":"node/ps202-5"}', 'hidden'));
insert into public.place_sources (place_id, source, source_id, licence, attribution) values
  (pg_temp.p('ov'), 'overture', 'ps202-ov-1', 'CDLA-Permissive-2.0', 'Overture Maps Foundation'),
  (pg_temp.p('osm'), 'osm', 'node/ps202-1', 'ODbL-1.0', '© OpenStreetMap contributors (ODbL 1.0)');
insert into public.saves (user_id, place_id) values (pg_temp.uid('bob'), pg_temp.p('used'));
insert into public.takedown_requests (channel, scope, targets, due_at)
values ('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', pg_temp.p('held')::text)), now() + interval '1 day');

-- 1. Rights: the service key only ------------------------------------------------------------------
select is(pg_temp.try('anon', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '42501', 'anon cannot merge');
select is(pg_temp.try('alice', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '42501', 'a signed-in user cannot merge');
select is(pg_temp.try('sam', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '42501', 'a signed-in staff member cannot call the automatic merge either');
select is(pg_temp.try('alice', format('select private.place_credit_ids(%L)', pg_temp.p('ov'))), '42501',
          'a signed-in user cannot read the merge family');
select is(pg_temp.try('service', format('select private.place_in_use(%L)', pg_temp.p('ov'))), '42501',
          'the use check is internal');

-- 2. A merge, as the service key -------------------------------------------------------------------
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ov'), pg_temp.p('osm'))),
          'ok', 'the service key merges two live copies of one venue');
select is((select listing_status from public.places where id = pg_temp.p('osm')), 'hidden', 'the merged record is hidden, not deleted');
select is((select count(*)::int from public.merges where kept_id = pg_temp.p('ov') and merged_id = pg_temp.p('osm')
            and by_staff is null and score = 0.97::real and undone_at is null), 1, 'one automatic merge row, with its score');
select is((select place_id from public.place_external_ids where system = 'osm' and external_id = 'node/ps202-1'), pg_temp.p('ov'),
          'the OSM ID moved to the kept place (it had none)');
select is((select place_id from public.place_sources where source = 'osm' and source_id = 'node/ps202-1'), pg_temp.p('osm'),
          'place_sources rows stay put (a reload would move them back)');
select is((select detail ->> 'staff_role' from public.audit_log where action = 'admin.merge.create'
            and target_id = (select id::text from public.merges where merged_id = pg_temp.p('osm'))), 'automatic',
          'audited as a merge, by no staff member');
select is((select array_agg(x order by x) from unnest(private.place_credit_ids(pg_temp.p('ov'))) x),
          (select array_agg(x order by x) from unnest(array[pg_temp.p('ov'), pg_temp.p('osm')]) x),
          'credits cover the kept place and the merged one');

-- 3. Refusals ---------------------------------------------------------------------------------------
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '55000', 'a merged record is not merged again');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('osm'), pg_temp.p('k2'))),
          '55000', 'nothing is kept on a hidden record');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('k2'), pg_temp.p('used'))),
          '55000', 'a used record (saves, Takes, pitches, bookings, claim, staff) is never hidden automatically');
select is((select listing_status from public.places where id = pg_temp.p('used')), 'live', 'it stays live');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('k3'), pg_temp.p('rm'))),
          '55000', 'a removed place is left alone');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('k4'), pg_temp.p('held'))),
          '55000', 'a place under a takedown is left alone');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('k4'), pg_temp.p('hid'))),
          '55000', 'only live places merge automatically');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.9)', pg_temp.p('k2'), pg_temp.p('ov'))),
          '55000', 'a place that holds merged records is not hidden (no chains)');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 1.5)', pg_temp.p('k2'), pg_temp.p('k3'))),
          '22023', 'the score is checked');

-- 4. The split restores it exactly, and the pair is never merged again automatically ------------------
create temp table before_ids as select system, external_id, place_id from public.place_external_ids
  where place_id in (pg_temp.p('ov'), pg_temp.p('osm'));
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('osm')),
           'two venues after all') ->> 'undone')::boolean, 'staff split the automatic merge');
select is((select listing_status from public.places where id = pg_temp.p('osm')), 'live', 'the merged record is live again');
select is((select place_id from public.place_external_ids where system = 'osm' and external_id = 'node/ps202-1'), pg_temp.p('osm'),
          'the OSM ID went back');
select is((select count(*)::int from public.place_field_values v where v.place_id = pg_temp.p('ov')
            and v.id in (select x::uuid from public.audit_log a, jsonb_array_elements_text(a.detail -> 'copied_value_ids') x
                          where a.action = 'admin.merge.create'
                            and a.target_id = (select id::text from public.merges where merged_id = pg_temp.p('osm'))))),
          0, 'the copied values are gone from the kept place');
select is((select detail ->> 'automatic_merge' from public.audit_log where action = 'admin.merge.undo'
            and target_id = (select id::text from public.merges where merged_id = pg_temp.p('osm'))), 'true',
          'the split log says it was an automatic merge');
select is(private.place_credit_ids(pg_temp.p('ov')), array[pg_temp.p('ov')], 'a split takes the added credit off');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '55000', 'a split pair is never merged again automatically');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('osm'), pg_temp.p('ov'))),
          '55000', 'in either order');

select * from finish();
rollback;
