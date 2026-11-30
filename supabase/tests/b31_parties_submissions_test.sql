-- B31 parties and submissions (migrations b31_01, b31_02): who may read a party, the sealed
-- address, the warehouse filter, place submissions, the queue decision coming back, the poster bucket.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Party Q (alice hosts; bob accepted, dave waiting). Seal a real address through the API's function.
select pg_temp.service();
select lives_ok($$ select private.seal_party_address('00000000-0000-4000-8000-000000000a02', 'Test House 1, Made-up Road') $$,
  'the service key seals a party address');
select throws_ok($$ select private.seal_party_address('00000000-0000-4000-8000-000000000a02', 'abc') $$, '23514', null,
  'an address under 5 characters is refused');
reset role;
select ok((select private_address_enc::text not like '%Made-up%' from public.party_details where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid),
  'the stored address is not plain text');

-- 1. The address: host and accepted guests who are coming, nobody else ----------------------------
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-00000000a11c'::uuid), 'Test House 1, Made-up Road', 'the host sees the address');
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), 'Test House 1, Made-up Road', 'an accepted guest sees it');
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000dae'::uuid), null, 'a waiting guest does not');
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-0000000ca201'::uuid), null, 'a stranger does not');
update public.party_rsvps set answer = 'cant' where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid and user_id = '00000000-0000-4000-8000-000000000b0b'::uuid;
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), null, 'an accepted guest who can''t go does not');
update public.party_rsvps set answer = 'maybe' where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid and user_id = '00000000-0000-4000-8000-000000000b0b'::uuid;
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), 'Test House 1, Made-up Road', 'maybe counts as coming');
update public.plans set status = 'cancelled' where id = '00000000-0000-4000-8000-000000000a02'::uuid;
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), null, 'nobody but the host after the party is called off');
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-00000000a11c'::uuid), 'Test House 1, Made-up Road', 'the host still does');
update public.plans set status = 'gathering' where id = '00000000-0000-4000-8000-000000000a02'::uuid;

select ok(not has_function_privilege('authenticated', 'private.party_address_for(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.party_address_for(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.seal_party_address(uuid, text)', 'EXECUTE'),
  'the app roles cannot read or seal an address');
select ok(has_function_privilege('service_role', 'private.party_address_for(uuid, uuid)', 'EXECUTE'), 'the API can');

-- 2. Reading the party row --------------------------------------------------------------------------
select pg_temp.login('bob');
select is((select count(*)::int from public.party_details where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 1, 'an accepted guest who is coming reads the party');
reset role;
update public.party_rsvps set declined = true, accepted = false where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid and user_id = '00000000-0000-4000-8000-000000000b0b'::uuid;
select pg_temp.login('bob');
select is((select count(*)::int from public.party_details where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'a declined guest does not');
reset role;
select throws_ok($$ update public.party_rsvps set accepted = true, declined = true where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid and user_id = '00000000-0000-4000-8000-000000000b0b'::uuid $$,
  '23514', null, 'a guest is never accepted and declined at once');
select pg_temp.login('dave');
select is((select count(*)::int from public.party_details where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'a waiting guest does not');
select is((select array_agg(user_id) from public.party_rsvps where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), array['00000000-0000-4000-8000-000000000dae'::uuid], 'a guest reads only their own answer');
select throws_ok($$ select private_address_enc from public.party_details $$, '42501', null, 'the sealed address column is never readable');
reset role;

-- 3. The warehouse leaves parties out --------------------------------------------------------------
insert into pseudo.pseudonym_keys (user_id) values ('00000000-0000-4000-8000-00000000a11c'::uuid) on conflict do nothing;
select is((select count(*)::int from wh_export.plans where id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'no party Plan in the export');
select ok((select count(*) from wh_export.plans) > 0, 'other Plans are still exported');
select is((select count(*)::int from wh_export.plan_members where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'no party members in the export');
insert into public.events_raw (name, occurred_at, plan_id) values ('plan_created', now(), '00000000-0000-4000-8000-000000000a02'::uuid);
select is((select count(*)::int from wh_export.events_raw where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'a tracked event loses the party''s ID');

-- 4. Place submissions: the submitter and staff only -------------------------------------------------
insert into public.place_submissions (id, submitter_id, channel, payload)
values ('00000000-0000-4000-8000-0000000b3101', '00000000-0000-4000-8000-0000000ca201'::uuid, 'app', '{"fields": {"name": "Test Spot"}}');
select pg_temp.login('carol');
select is((select count(*)::int from public.place_submissions), 1, 'the submitter reads their place submission');
select throws_ok($$ insert into public.place_submissions (submitter_id, channel) values ('00000000-0000-4000-8000-0000000ca201'::uuid, 'app') $$,
  '42501', null, 'and cannot write one directly');
reset role;
select pg_temp.login('bob');
select is((select count(*)::int from public.place_submissions), 0, 'another user reads nothing');
reset role;
select pg_temp.login('sam');
select is((select count(*)::int from public.place_submissions), 1, 'staff read it');
reset role;
select pg_temp.anon();
select throws_ok($$ select 1 from public.place_submissions $$, '42501', null, 'visitors cannot read it');
reset role;
select is((select count(*)::int from private.user_columns() where table_name = 'place_submissions'), 1,
  'place submissions are in the personal data map');

-- 5. The queue decision comes back -------------------------------------------------------------------
select is((select human_only from public.sources where key = 'submissions'), true, 'every submission goes to a person');
insert into public.candidates (id, kind, fields, source_id, decision)
values ('00000000-0000-4000-8000-0000000b3102', 'place', '{"name": "Test Spot"}', (select id from public.sources where key = 'submissions'), 'queued');
insert into public.verification_queue (id, candidate_id, reason_codes, due_by)
values ('00000000-0000-4000-8000-0000000b3103', '00000000-0000-4000-8000-0000000b3102', array['new_venue'], now() + interval '1 day');
update public.place_submissions set status = 'reviewing', candidate_id = '00000000-0000-4000-8000-0000000b3102'
 where id = '00000000-0000-4000-8000-0000000b3101';
update public.verification_queue set state = 'decided', decision = 'hold' where id = '00000000-0000-4000-8000-0000000b3103';
update public.candidates set decision = 'held' where id = '00000000-0000-4000-8000-0000000b3102';
select is((select status from public.place_submissions where id = '00000000-0000-4000-8000-0000000b3101'), 'reviewing', 'hold keeps it in review');
-- The nightly sweep drops a held candidate after 7 days: the submission is closed and the person told.
delete from public.candidates where id = '00000000-0000-4000-8000-0000000b3102';
select is((select status from public.place_submissions where id = '00000000-0000-4000-8000-0000000b3101'), 'rejected', 'a dropped hold closes the submission');
select ok((select decided_at is not null from public.place_submissions where id = '00000000-0000-4000-8000-0000000b3101'), 'with a decision time');
select is((select payload from public.notifications where user_id = '00000000-0000-4000-8000-0000000ca201'::uuid and type = 'submission_decided'),
  jsonb_build_object('submissionId', '00000000-0000-4000-8000-0000000b3101', 'kind', 'place', 'outcome', 'rejected'),
  'the submitter is told, with IDs only');
select ok(not has_function_privilege('service_role', 'private.submission_decided()', 'EXECUTE'), 'the trigger function is not callable');

-- 6. Blocks, a host who leaves, and the other export views ------------------------------------------
update public.party_rsvps set declined = false, accepted = true, answer = 'going' where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid and user_id = '00000000-0000-4000-8000-000000000b0b'::uuid;
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), 'Test House 1, Made-up Road', 'set-up: bob sees the address');
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-4000-8000-00000000a11c', '00000000-0000-4000-8000-000000000b0b');
select is(private.party_address_for('00000000-0000-4000-8000-000000000a02'::uuid, '00000000-0000-4000-8000-000000000b0b'::uuid), null, 'a guest the host blocked does not');
select pg_temp.login('bob');
select is((select count(*)::int from public.party_details where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'nor can read the party row');
reset role;
delete from public.blocks where blocker_id = '00000000-0000-4000-8000-00000000a11c';
insert into public.pitches (plan_id, place_id, pitched_by) values ('00000000-0000-4000-8000-000000000a02', pg_temp.id('P1'), '00000000-0000-4000-8000-00000000a11c');
select is((select count(*)::int from wh_export.pitches where plan_id = '00000000-0000-4000-8000-000000000a02'::uuid), 0, 'no pitch in a party reaches the export');
update public.plans set organiser_id = null where id = '00000000-0000-4000-8000-000000000a02'::uuid;
select is((select status from public.plans where id = '00000000-0000-4000-8000-000000000a02'::uuid), 'cancelled', 'a party whose host left is called off');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-4000-8000-000000000b0b'::uuid and type = 'party_cancelled'), 'and its guests are told');
-- A past party whose host leaves is left as it was.
update public.plans set status = 'gathering', organiser_id = '00000000-0000-4000-8000-00000000a11c',
       proposed_window = tstzrange(now() - interval '3 days', now() - interval '2 days', '[)')
 where id = '00000000-0000-4000-8000-000000000a02'::uuid;
delete from public.notifications where type = 'party_cancelled';
update public.plans set organiser_id = null where id = '00000000-0000-4000-8000-000000000a02'::uuid;
select is((select status from public.plans where id = '00000000-0000-4000-8000-000000000a02'::uuid), 'gathering', 'a past party is not called off when its host leaves');
select ok(not exists (select 1 from public.notifications where type = 'party_cancelled'), 'and nobody is told it was');
select ok(private.licence_rank((select licence_class from public.sources where key = 'submissions')) > private.licence_rank('open'),
  'a user submission ranks below open data when a field is chosen');

-- 7. Posters --------------------------------------------------------------------------------------
-- storage.buckets is absent where Storage is not installed (the warehouse job's database); the migration skips it too.
select is(coalesce(case when to_regclass('storage.buckets') is not null then (xpath('/row/public/text()', query_to_xml($$select public from storage.buckets where id = 'posters'$$, false, true, '')))[1]::text end, 'false'), 'false', 'the posters bucket is private');
select is(coalesce(case when to_regclass('storage.buckets') is not null then (xpath('/row/file_size_limit/text()', query_to_xml($$select file_size_limit from storage.buckets where id = 'posters'$$, false, true, '')))[1]::text end, '5242880'), '5242880', 'posters are at most 5 MB');

select * from finish();
rollback;
