-- Crew link fix 1 (migration crewlink_02): how a person joined, and the owner's removals.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-0000000c0001', 'Test Crew', pg_temp.uid('alice'));
insert into public.crew_members (crew_id, user_id, role) values ('00000000-0000-4000-8000-0000000c0001', pg_temp.uid('bob'), 'member');

select is((select joined_via from public.crew_members where user_id = pg_temp.uid('bob') and crew_id = '00000000-0000-4000-8000-0000000c0001'), null,
  'a member added the usual way has no join source');
update public.crew_members set joined_via = 'link' where user_id = pg_temp.uid('bob');
select is((select joined_via from public.crew_members where user_id = pg_temp.uid('bob')), 'link', 'a link join is recorded');
select throws_ok($$ update public.crew_members set joined_via = 'other' where user_id = pg_temp.uid('bob') $$, '23514', null, 'any other source is refused');
select is(pg_temp.try('service', $$ insert into public.crew_removals (crew_id, user_id, removed_by) values ('00000000-0000-4000-8000-0000000c0001', '00000000-0000-4000-8000-000000000b0b', '00000000-0000-4000-8000-00000000a11c') $$),
  'ok', 'the service key records a removal');
select is(pg_temp.try('service', $$ insert into public.crew_removals (crew_id, user_id) values ('00000000-0000-4000-8000-0000000c0001', '00000000-0000-4000-8000-000000000b0b') $$),
  '23505', 'one record per person per Crew');
select ok((select relrowsecurity from pg_class where oid = 'public.crew_removals'::regclass), 'row rules are on');
select is(pg_temp.try('alice', 'select * from public.crew_removals'), '42501', 'the owner cannot read removals straight from the database');
select is(pg_temp.try('bob', 'select * from public.crew_removals'), '42501', 'nor the removed person');
select is(pg_temp.try('anon', 'select * from public.crew_removals'), '42501', 'nor a visitor');
select is(pg_temp.try('alice', $$ delete from public.crew_removals $$), '42501', 'nor delete one');
select is(pg_temp.try('service', $$ delete from public.crew_removals where user_id = '00000000-0000-4000-8000-000000000b0b' $$), 'ok', 'the service key clears a record');
select is((select array_agg(confdeltype::text order by conname) from pg_constraint
            where conrelid = 'public.crew_removals'::regclass and contype = 'f'), array['c', 'n', 'c'],
  'records go with the Crew or the account; a deleted remover is cleared (by constraint name)');

-- Account deletion: the removed person's record goes; a record they made stays, without their name.
insert into public.crew_removals (crew_id, user_id, removed_by) values
  ('00000000-0000-4000-8000-0000000c0001', pg_temp.uid('bob'), pg_temp.uid('alice')),
  ('00000000-0000-4000-8000-0000000c0001', pg_temp.uid('carol'), pg_temp.uid('bob'));
select lives_ok(format('select private.delete_account(%L, false)', pg_temp.uid('bob')), 'an account with removal records can be deleted');
select is((select count(*)::int from public.crew_removals where user_id = pg_temp.uid('bob')), 0, 'the deleted person''s removal record is gone');
select is((select removed_by from public.crew_removals where user_id = pg_temp.uid('carol')), null, 'a record they made stays, with no remover');
delete from public.crews where id = '00000000-0000-4000-8000-0000000c0001';
select is((select count(*)::int from public.crew_removals), 0, 'records go with the Crew');

select * from finish();
rollback;
