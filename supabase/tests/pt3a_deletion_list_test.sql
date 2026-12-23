-- pt3a: the deletion list the backups rely on (private.deletion_list). Every way an account goes is
-- noted, a request and its cancellation are noted, and no app role can read or change the list.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.entry(who text) returns text language sql as $$
  select state || ' ' || keep_takes from private.deletion_list where person_id = pg_temp.uid(who)
$$;

select is((select count(*)::int from private.deletion_list), 0, 'nobody is on the list to start with');

-- A request: the API sets the date first and writes the Takes choice after, in one transaction.
update public.users set deleted_at = now() + interval '12 days' where id = pg_temp.uid('carol');
insert into public.data_requests (user_id, type, detail) values (pg_temp.uid('carol'), 'delete', '{"keep_takes": true}');
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.entry('carol'), 'requested true', 'a waiting request is noted, with the choice written after the date');

update public.users set deleted_at = null where id = pg_temp.uid('carol');
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.entry('carol'), 'cancelled true', 'taking it back is noted');

select private.delete_account(pg_temp.uid('bob'), false);
select is(pg_temp.entry('bob'), 'deleted false', 'account deletion is noted');

insert into public.data_requests (user_id, type, detail) values (pg_temp.uid('dave'), 'delete', '{"keep_takes": true}');
select private.delete_account(pg_temp.uid('dave'), true);
select is(pg_temp.entry('dave'), 'deleted true', 'so is the choice to keep Takes');

delete from auth.users where id = pg_temp.uid('carol');
select is(pg_temp.entry('carol'), 'deleted true', 'an account that goes by another route is noted too, and stays deleted');
set constraints all immediate;
select is(pg_temp.entry('carol'), 'deleted true', 'a late request trigger does not undo it');

select ok(not has_table_privilege('anon', 'private.deletion_list', 'SELECT')
          and not has_table_privilege('authenticated', 'private.deletion_list', 'SELECT')
          and not has_table_privilege('authenticated', 'private.deletion_list', 'INSERT, UPDATE, DELETE'),
  'the app roles can neither read nor change the list');
select ok(not has_function_privilege('authenticated', 'private.note_account_deleted()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.note_deletion_request()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.deletion_keep_takes(uuid)', 'EXECUTE'),
  'nor call what writes it');

select * from finish();
rollback;
