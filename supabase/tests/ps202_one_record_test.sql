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
          '55000', 'a used record (here, saved) is never hidden automatically');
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
                            and a.target_id = (select id::text from public.merges where merged_id = pg_temp.p('osm')))),
          0, 'the copied values are gone from the kept place');
select is((select detail ->> 'automatic_merge' from public.audit_log where action = 'admin.merge.undo'
            and target_id = (select id::text from public.merges where merged_id = pg_temp.p('osm'))), 'true',
          'the split log says it was an automatic merge');
select is(private.place_credit_ids(pg_temp.p('ov')), array[pg_temp.p('ov')], 'a split takes the added credit off');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ov'), pg_temp.p('osm'))),
          '55000', 'a split pair is never merged again automatically');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('osm'), pg_temp.p('ov'))),
          '55000', 'in either order');

-- 5. The Overture key follows the kept place, and the split puts it back --------------------------------
insert into t values
  ('ovh',  pg_temp.place('Test Key Bar', '{"overture":"ps202-ov-20"}')),
  ('kosm', pg_temp.place('Test Key Bar', '{"osm":"node/ps202-20"}'));
insert into public.place_sources (place_id, source, source_id, licence, attribution) values
  (pg_temp.p('ovh'), 'overture', 'ps202-ov-20', 'CDLA-Permissive-2.0', 'Overture Maps Foundation');
insert into public.saves (user_id, place_id) values (pg_temp.uid('alice'), pg_temp.p('kosm'));
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('kosm'), pg_temp.p('ovh'))),
          'ok', 'a used OSM-only place keeps, and the Overture record is hidden');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('kosm')), 'ps202-ov-20',
          'the Overture key moved to the kept place');
select is((select source_ids ? 'overture' from public.places where id = pg_temp.p('ovh')), false, 'the hidden place has no Overture key');
select is((select place_id from public.place_external_ids where system = 'overture' and external_id = 'ps202-ov-20'),
          pg_temp.p('kosm'), 'the outside ID row follows');
select is((select place_id from public.place_sources where source = 'overture' and source_id = 'ps202-ov-20'),
          pg_temp.p('kosm'), 'so does the Overture credit row');
-- An Overture reload finds the kept place by the key and updates it (the loader names its source).
select set_config('tonightly.source', 'overture', true);
update public.places set status = 'closed_permanently' where source_ids ->> 'overture' = 'ps202-ov-20';
select set_config('tonightly.source', '', true);
-- The reload's value is newer and surer than the copies (one transaction: now() is the same for all rows).
update public.place_field_values v set confidence = 0.9, created_at = now() + interval '1 hour',
       fetched_at = now() + interval '1 hour'
  from public.sources s
 where s.id = v.source_id and s.key = 'overture' and v.place_id = pg_temp.p('kosm') and v.field = 'status'
   and v.value = '"closed_permanently"'::jsonb;
select private.recompute_place_fields(pg_temp.p('kosm'), '{}', false);
select is((select status from public.places where id = pg_temp.p('kosm')), 'closed_permanently',
          'a reload updates the place people see');
select is((select status from public.places where id = pg_temp.p('ovh')), 'open', 'and not the hidden one');
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('ovh')),
           'two venues after all') ->> 'undone')::boolean, 'staff split it');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('ovh')), 'ps202-ov-20', 'the key went back');
select is((select source_ids ? 'overture' from public.places where id = pg_temp.p('kosm')), false, 'and left the kept place');
select is((select place_id from public.place_sources where source = 'overture' and source_id = 'ps202-ov-20'),
          pg_temp.p('ovh'), 'the Overture credit row went back');
select is((select status from public.places where id = pg_temp.p('kosm')), 'open',
          'the kept place no longer shows the other venue''s status');

-- 6. Merge, OSM reload, split: no OSM value of the other venue stays on the kept place ---------------
insert into t values
  ('ka',  pg_temp.place('Test Reload Bar', '{"overture":"ps202-ov-21"}')),
  ('kb',  pg_temp.place('Test Reload Bar', '{"osm":"node/ps202-21"}'));
insert into public.place_sources (place_id, source, source_id, licence, attribution) values
  (pg_temp.p('ka'), 'overture', 'ps202-ov-21', 'CDLA-Permissive-2.0', 'Overture Maps Foundation'),
  (pg_temp.p('kb'), 'osm', 'node/ps202-21', 'ODbL-1.0', '© OpenStreetMap contributors (ODbL 1.0)');
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
select pg_temp.p('kb'), 'phone', '"0700000021"'::jsonb, id, 'open', true from public.sources where key = 'osm';
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ka'), pg_temp.p('kb'))),
          'ok', 'the OSM-only record is merged into the Overture one');
-- The next OSM run: the OSM ID points at ka, so the run drops ka's OSM values (the copies too),
-- writes the OSM values it has now, and moves the credit row to ka.
delete from public.place_field_values v using public.sources s
 where v.place_id = pg_temp.p('ka') and s.id = v.source_id and s.key = 'osm';
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current, created_at)
select pg_temp.p('ka'), 'instagram', '"test_reload_bar"'::jsonb, id, 'open', false, now() + interval '1 hour'
  from public.sources where key = 'osm';
update public.place_sources set place_id = pg_temp.p('ka') where source = 'osm' and source_id = 'node/ps202-21';
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('kb')),
           'two venues after all') ->> 'undone')::boolean, 'staff split it after the reload');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('ka') and s.key = 'osm'), 0, 'no OSM value is left on the kept place');
select is((select place_id from public.place_sources where source = 'osm' and source_id = 'node/ps202-21'),
          pg_temp.p('kb'), 'the OSM credit row went back with the OSM ID');
select is(private.place_credit_ids(pg_temp.p('ka')), array[pg_temp.p('ka')], 'the kept place no longer carries the OSM credit');
select is((select place_id from public.place_external_ids where system = 'osm' and external_id = 'node/ps202-21'),
          pg_temp.p('kb'), 'and the OSM ID is back');

-- 7. A queue merge on a duplicate question really merges the two places -------------------------------
insert into t values
  ('qa', pg_temp.place('Test Ask Bar One', '{"overture":"ps202-ov-30"}')),
  ('qb', pg_temp.place('Test Ask Bar Two', '{"osm":"node/ps202-30"}')),
  ('qc', pg_temp.place('Test Ask Bar Three', '{"osm":"node/ps202-31"}'));
create temp table ask_items (name text primary key, item uuid);
create or replace function pg_temp.ask(p_name text, p_keep uuid, p_hide uuid) returns uuid language plpgsql as $$
declare cid uuid; qid uuid;
begin
  insert into public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision)
  values ('place', jsonb_build_object('name', 'x / y'),
          jsonb_build_object('text', 'Possible duplicate', 'dedupe_pair', p_keep::text || '|' || p_hide::text,
                             'keep_id', p_keep, 'hide_id', p_hide),
          (select id from public.sources where key = 'staff'), p_keep, 0.9, 'queued')
  returning id into cid;
  insert into public.verification_queue (candidate_id, reason_codes, due_by) values (cid, array['mid_confidence'], now() + interval '7 days')
  returning id into qid;
  insert into ask_items values (p_name, qid);
  return qid;
end $$;
select pg_temp.ask('merge', pg_temp.p('qa'), pg_temp.p('qb'));
select pg_temp.ask('publish', pg_temp.p('qa'), pg_temp.p('qc'));
create or replace function pg_temp.err(p_sql text) returns text language plpgsql as $$
declare st text := 'ok';
begin
  begin execute p_sql; exception when others then st := sqlstate; end;
  return st;
end $$;
select is(pg_temp.err(format('select private.admin_queue_decide(%L, %L, ''publish'')',
          pg_temp.uid('sam'), (select item from ask_items where name = 'publish'))), '22023',
          'Approve is refused on a duplicate question: there is nothing to publish');
select is(pg_temp.err(format('select private.admin_queue_decide(%L, %L, ''merge'', null, %L)',
          pg_temp.uid('sam'), (select item from ask_items where name = 'merge'), pg_temp.p('qc'))), '22023',
          'a merge into a place the item does not name is refused');
select is((select listing_status from public.places where id = pg_temp.p('qb')), 'live', 'and nothing was hidden');
select ok((private.admin_queue_decide(pg_temp.uid('sam'), (select item from ask_items where name = 'merge'), 'merge', null,
           pg_temp.p('qa')) ->> 'decision') = 'merge', 'the merge decision is taken');
select is((select listing_status from public.places where id = pg_temp.p('qb')), 'hidden', 'the other place is hidden: one live record');
select is((select listing_status from public.places where id = pg_temp.p('qa')), 'live', 'the chosen place stays live');
select is((select count(*)::int from public.merges where kept_id = pg_temp.p('qa') and merged_id = pg_temp.p('qb') and undone_at is null),
          1, 'a merge row exists, so staff can split it');
select is((select decision from public.candidates where match_id = pg_temp.p('qa') and evidence ? 'dedupe_pair'
            and evidence ->> 'hide_id' = pg_temp.p('qb')::text), 'merged', 'the item is marked merged');

-- 8. Two merges onto one keeper: splitting the first leaves what the second brought ------------------
-- OSM case: A (Overture) keeps B (its OSM ID moves to A) and then C (its ID stays: A holds one).
insert into t values
  ('ma', pg_temp.place('Test Two Merge Bar', '{"overture":"ps202-ov-50"}')),
  ('mb', pg_temp.place('Test Two Merge Bar', '{"osm":"node/ps202-50"}')),
  ('mc', pg_temp.place('Test Two Merge Bar', '{"osm":"node/ps202-51"}'));
insert into public.place_sources (place_id, source, source_id, licence, attribution) values
  (pg_temp.p('ma'), 'overture', 'ps202-ov-50', 'CDLA-Permissive-2.0', 'Overture Maps Foundation'),
  (pg_temp.p('mb'), 'osm', 'node/ps202-50', 'ODbL-1.0', '© OpenStreetMap contributors (ODbL 1.0)'),
  (pg_temp.p('mc'), 'osm', 'node/ps202-51', 'ODbL-1.0', '© OpenStreetMap contributors (ODbL 1.0)');
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current, created_at)
select pg_temp.p('ma'), 'website', '"https://own.example.test"'::jsonb, id, 'open', true, now() - interval '2 hours'
  from public.sources where key = 'osm';
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
select pg_temp.p('mb'), 'phone', '"0700000030"'::jsonb, id, 'open', true from public.sources where key = 'osm';
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
select pg_temp.p('mc'), 'instagram', '"test_two_merge_c"'::jsonb, id, 'open', true from public.sources where key = 'osm';
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ma'), pg_temp.p('mb'))),
          'ok', 'B is merged into A');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('ma'), pg_temp.p('mc'))),
          'ok', 'C is merged into A as well');
-- One transaction gives every row the same time: the first merge is made older than the second's copies.
update public.merges set created_at = now() - interval '1 hour' where merged_id = pg_temp.p('mb');
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('mb')),
           'two venues after all') ->> 'undone')::boolean, 'staff split the first merge');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('ma') and s.key = 'osm' and v.field = 'instagram'), 1,
          'the second merge''s OSM value stays on the kept place');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('ma') and s.key = 'osm' and v.field = 'phone'), 0,
          'the first merge''s OSM value is gone');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('ma') and s.key = 'osm' and v.field = 'website'), 1,
          'the kept place''s own OSM value, which came without an outside ID, survives the split');
select is((select place_id from public.place_external_ids where system = 'osm' and external_id = 'node/ps202-50'),
          pg_temp.p('mb'), 'the first merge''s OSM ID went back');
select is((select listing_status from public.places where id = pg_temp.p('mc')), 'hidden', 'C stays merged and hidden');

-- Overture case: A (OSM-only, used) keeps B (its Overture key X moves to A) and then C (key Y stays).
insert into t values
  ('oa', pg_temp.place('Test Two Key Bar', '{"osm":"node/ps202-40"}')),
  ('ob', pg_temp.place('Test Two Key Bar', '{"overture":"ps202-ov-41"}')),
  ('oc', pg_temp.place('Test Two Key Bar', '{"overture":"ps202-ov-42"}'));
insert into public.place_sources (place_id, source, source_id, licence, attribution) values
  (pg_temp.p('ob'), 'overture', 'ps202-ov-41', 'CDLA-Permissive-2.0', 'Overture Maps Foundation'),
  (pg_temp.p('oc'), 'overture', 'ps202-ov-42', 'CDLA-Permissive-2.0', 'Overture Maps Foundation');
insert into public.saves (user_id, place_id) values (pg_temp.uid('alice'), pg_temp.p('oa'));
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
select pg_temp.p('ob'), 'phone', '"0700000041"'::jsonb, id, 'open', true from public.sources where key = 'overture';
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
select pg_temp.p('oc'), 'instagram', '"test_two_key_c"'::jsonb, id, 'open', true from public.sources where key = 'overture';
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('oa'), pg_temp.p('ob'))),
          'ok', 'B is merged into the used place A');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('oa'), pg_temp.p('oc'))),
          'ok', 'C is merged into A as well');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('oa')), 'ps202-ov-41',
          'A holds the first Overture key');
update public.merges set created_at = now() - interval '1 hour' where merged_id = pg_temp.p('ob');
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('ob')),
           'two venues after all') ->> 'undone')::boolean, 'staff split the first merge');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('oa') and s.key = 'overture' and v.field = 'instagram'), 1,
          'the second merge''s Overture value stays on the kept place');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('oa') and s.key = 'overture' and v.field = 'phone'), 0,
          'the first merge''s Overture value is gone');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('ob')), 'ps202-ov-41', 'key X went back to B');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('oa')), 'ps202-ov-42',
          'key Y moved to A, so C''s Overture reloads reach the kept place');
select is((select source_ids ? 'overture' from public.places where id = pg_temp.p('oc')), false, 'C no longer holds it');
select is((select place_id from public.place_sources where source = 'overture' and source_id = 'ps202-ov-42'),
          pg_temp.p('oa'), 'the Overture credit row for Y follows');
-- An Overture reload of Y writes on A; splitting C then takes the key, the credit and the values back.
insert into public.place_field_values (place_id, field, value, source_id, licence_class, is_current, created_at)
select pg_temp.p('oa'), 'website', '"https://c.example.test"'::jsonb, id, 'open', true, now() + interval '1 hour'
  from public.sources where key = 'overture';
select ok((private.admin_merge_undo(pg_temp.uid('sam'), (select id from public.merges where merged_id = pg_temp.p('oc')),
           'two venues after all') ->> 'undone')::boolean, 'staff split the second merge too');
select is((select source_ids ->> 'overture' from public.places where id = pg_temp.p('oc')), 'ps202-ov-42', 'key Y went back to C');
select is((select source_ids ? 'overture' from public.places where id = pg_temp.p('oa')), false, 'A holds no Overture key');
select is((select place_id from public.place_external_ids where system = 'overture' and external_id = 'ps202-ov-42'),
          pg_temp.p('oc'), 'the outside ID row for Y is back on C');
select is((select place_id from public.place_sources where source = 'overture' and source_id = 'ps202-ov-42'),
          pg_temp.p('oc'), 'the Overture credit row for Y is back on C');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.p('oa') and s.key = 'overture' and v.field in ('instagram', 'website')), 0,
          'no value of C, copied or reloaded, stays on A');
select is((select website from public.places where id = pg_temp.p('oa')), null, 'A no longer shows C''s website');
select is(private.place_credit_ids(pg_temp.p('oa')), array[pg_temp.p('oa')], 'A no longer carries C''s credit');

-- Use of any kind keeps a record: an event at it, a follow, a menu, a visit ---------------------------
insert into t values
  ('ue',  pg_temp.place('Test Event Bar',  '{"osm":"node/ps202-60"}')),
  ('uf',  pg_temp.place('Test Follow Bar', '{"osm":"node/ps202-61"}')),
  ('um',  pg_temp.place('Test Menu Bar',   '{"osm":"node/ps202-62"}')),
  ('uv',  pg_temp.place('Test Visit Bar',  '{"osm":"node/ps202-63"}')),
  ('uk',  pg_temp.place('Test Kept Bar',   '{"overture":"ps202-ov-60"}'));
insert into public.events (place_id, title, starts_at) values (pg_temp.p('ue'), 'Test Night', now() + interval '1 day');
insert into public.place_follows (user_id, place_id) values (pg_temp.uid('alice'), pg_temp.p('uf'));
insert into public.menus (place_id, source) values (pg_temp.p('um'), 'venue_site');
insert into public.visits (user_id, place_id, visit_date, evidence) values (pg_temp.uid('alice'), pg_temp.p('uv'), current_date, 'self');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('uk'), pg_temp.p('ue'))),
          '55000', 'a record with an event is not hidden');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('uk'), pg_temp.p('uf'))),
          '55000', 'a followed record is not hidden');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('uk'), pg_temp.p('um'))),
          '55000', 'a record with a menu is not hidden');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('uk'), pg_temp.p('uv'))),
          '55000', 'a visited record is not hidden');
select is((select count(*)::int from public.places where id in (pg_temp.p('ue'), pg_temp.p('uf'), pg_temp.p('um'), pg_temp.p('uv'))
            and listing_status = 'live'), 4, 'all four stay live');
delete from public.place_follows where place_id = pg_temp.p('uf');
select is(pg_temp.try('service', format('select private.auto_merge_places(%L, %L, 0.97)', pg_temp.p('uk'), pg_temp.p('uf'))),
          'ok', 'once the follow is gone the same record merges');

select * from finish();
rollback;
