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

-- Guests with only a plan link -------------------------------------------------------------------
select ok(not has_table_privilege('anon', 'private.guest_deletion_list', 'SELECT')
          and not has_table_privilege('authenticated', 'private.guest_deletion_list', 'SELECT')
          and not has_table_privilege('service_role', 'private.guest_deletion_list', 'INSERT, UPDATE, DELETE'),
  'the guests'' list: the app roles cannot read it, the API cannot write it by hand');
select is((select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns
            where table_schema = 'private' and table_name = 'guest_deletion_list'), 'guest_id,plan_id,join_id,changed_at',
  'it holds three IDs and a date, nothing else');

select to_regprocedure('private.delete_guest(uuid, uuid)') is not null as has_guest_deletion \gset
\if :has_guest_deletion
create function pg_temp.g(n text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
create function pg_temp.token(n text) returns text language sql immutable as $$ select encode(sha256(n::bytea), 'hex') $$;
create function pg_temp.guest(n text, k text, nm text) returns void language sql as $$
  insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state)
  values (pg_temp.g(n), pg_temp.id('plan'), k, nm, pg_temp.token(n), k = 'named', 'in') $$;
create function pg_temp.noted(n text) returns int language sql as $$ select count(*)::int from private.guest_deletion_list where guest_id = pg_temp.g(n) $$;
select pg_temp.guest('c01', 'light', 'Zuri'), pg_temp.guest('c02', 'named', 'Baraka'), pg_temp.guest('c03', 'light', 'Removed'),
       pg_temp.guest('c04', 'named', 'Let go'), pg_temp.guest('c05', 'light', 'Stays');

select is(private.delete_guest(pg_temp.id('party'), pg_temp.g('c01')), null, 'a guest of another Plan: nothing happens');
select is(pg_temp.noted('c01'), 0, '...and nothing is noted');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('c01')), 'deleted', 'a guest who joined by the link deletes their data');
select is((select plan_id || ' ' || join_id from private.guest_deletion_list where guest_id = pg_temp.g('c01')),
          pg_temp.id('plan') || ' ' || md5(pg_temp.token('c01'))::uuid, '...and is noted, with the Plan and the join');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('c02')), 'name_stays', 'a guest on a name the organiser added does too');
select is(pg_temp.noted('c02'), 1, '...and is noted');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('c02')), null, 'a name nobody has joined with: nothing happens');
select is(pg_temp.noted('c02'), 1, '...and nothing more is noted');
update public.plan_guests set token_hash = pg_temp.token('next person'), first_name = 'Bee' where id = pg_temp.g('c02');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('c02')), 'name_stays', 'the next person on the same name deletes theirs');
select is(pg_temp.noted('c02'), 2, '...and is noted as somebody else');

-- What the organiser does (apps/api/src/modules/plans/guests-admin.ts) is not a guest's own deletion.
delete from public.plan_guests where id = pg_temp.g('c03');
update public.plan_guests set token_hash = null, joined_via = 'added_by_organiser' where id = pg_temp.g('c04');
select is(pg_temp.noted('c03') + pg_temp.noted('c04'), 0, 'a guest the organiser removes or lets go is not noted');

select ok(has_function_privilege('service_role', 'private.delete_guest(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.delete_guest_data(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.delete_guest_data(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.delete_guest(uuid, uuid)', 'EXECUTE'),
  'the API can delete a guest only the way that is noted');
\else
select skip('guest deletion (private.delete_guest) is not in this tree: the guest cases need it', 12);
\endif

select * from finish();
rollback;
