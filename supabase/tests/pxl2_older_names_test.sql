-- pxL2: bookings from before the step do not say whose name they hold. It is worked out once, from what is on record,
-- never from first names. When an account is deleted its name goes, and never the name of somebody who stays.
-- All people and words are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Every case has its own plan and three people of its own: a asks, b and c have the first names given.
create temp table w (n text, who text, id uuid not null default gen_random_uuid(), primary key (n, who));
create temp table k (n text primary key, plan uuid not null default gen_random_uuid(), booking uuid not null default gen_random_uuid());
create sequence pg_temp.codes;
insert into public.places (id, name, category, location, city_id, listing_status, booking_method)
select '00000000-0000-4000-8000-000000000ae1', 'Test Terrace (demo)', 'drinks', p.location, p.city_id, 'live', 'whatsapp' from public.places p where p.id = pg_temp.id('P1');
insert into public.demo_venues (place_id, script, added_by) values ('00000000-0000-4000-8000-000000000ae1', 'silent', 'script');
create or replace function pg_temp.who(p_n text, p_who text) returns uuid language sql as $$ select id from w where n = p_n and who = p_who $$;
create or replace function pg_temp.make(p_n text, a text, b text, c text, p_name text, p_state text default 'declined', p_agent boolean default false) returns void language plpgsql as $$
begin
  insert into w (n, who) select p_n, unnest(array['a', 'b', 'c']);
  insert into k (n) values (p_n);
  insert into auth.users (id, email) select id, id || '@example.test' from w where n = p_n;
  insert into public.users (id, handle, first_name, city_id)
  select id, 't_' || left(replace(id::text, '-', ''), 16), case who when 'a' then a when 'b' then b else c end, (select id from public.cities where slug = 'nairobi') from w where n = p_n;
  insert into public.plans (id, organiser_id, title, status, plan_date) select plan, pg_temp.who(p_n, 'a'), 'Test plan', 'locked', current_date + 3 from k where n = p_n;
  insert into public.plan_members (plan_id, user_id, role, state)
  select k.plan, w.id, case who when 'a' then 'organiser' else 'member' end, 'in' from w join k using (n) where n = p_n on conflict do nothing;
  insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, notes, code, demo, agent_memory)
  select booking, plan, case when p_agent then '00000000-0000-4000-8000-000000000ae1' else pg_temp.id('P1') end, pg_temp.who(p_n, 'a'), 1, case when p_agent then 'whatsapp' else 'self_whatsapp' end, p_state, now() + interval '2 days', 2, p_name, 'Made-up note',
         'TNL-R' || lpad(nextval('pg_temp.codes')::text, 4, '0'), p_agent,
         case when p_agent then jsonb_build_object('state', p_state, 'details', jsonb_build_object('tableName', p_name, 'notes', 'Made-up note')) end from k where n = p_n;
  update public.bookings set name_by = null where id = (select booking from k where n = p_n);
end $$;
create or replace function pg_temp.runs(p_n text, p_who text) returns void language sql as $$
  update public.plans set organiser_id = pg_temp.who(p_n, p_who) where id = (select plan from k where n = p_n) $$;
create or replace function pg_temp.leaves(p_n text, p_who text) returns void language sql as $$
  delete from public.plan_members where plan_id = (select plan from k where n = p_n) and user_id = pg_temp.who(p_n, p_who) $$;
create or replace function pg_temp.told(p_n text, p_who text) returns void language sql as $$
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  select booking, plan, 'declined', 'declined', 'user', jsonb_build_object('what', 'name_change_told', 'by', pg_temp.who(p_n, p_who)::text) from k where n = p_n $$;
create or replace function pg_temp.wrote(p_n text, p_who text, p_action text default 'send:request', p_result text default 'done') returns void language sql as $$
  insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, result)
  select 'booking_agent', pg_temp.who(p_n, p_who), p_action, 'bookings', booking, p_result from k where n = p_n $$;
create or replace function pg_temp.failed(p_n text) returns void language sql as $$
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause) select booking, plan, 'sent', 'send_failed', 'venue' from k where n = p_n $$;
create or replace function pg_temp.due(p_n text) returns void language sql as $$
  insert into public.booking_handoffs (booking_id, name_change_due) select booking, true from k where n = p_n $$;
create or replace function pg_temp.renames(p_n text, p_who text, p_to text) returns void language sql as $$
  update public.users set first_name = p_to where id = pg_temp.who(p_n, p_who) $$;
create or replace function pg_temp.gone(p_n text, p_who text) returns text language sql as $$
  select 'left: ' || (private.delete_account(pg_temp.who(p_n, p_who)) ->> 'booking_names_left') $$;
-- The name, then whose it is; or who it can be. 
create or replace function pg_temp.says(p_n text) returns text language sql as $$
  select concat_ws(' | ', coalesce(b.table_name, '-'), coalesce((select w.who from w where w.id = b.name_by), '-'),
                   'can be: ' || nullif((select string_agg(w.who, ' ' order by w.who) from w where w.id = any (b.name_could_be)), ''))
    from public.bookings b join k on k.booking = b.id where k.n = p_n $$;
-- The step on this one case. Its count of what is known, not known and cleared. 
create or replace function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', r ->> 'known', r ->> 'not_known', r ->> 'never_sent_cleared') from private.name_older_bookings() r $$;

-- Rows of the fixtures and of others are not what is counted here.
select private.name_older_bookings();

-- A person who stays (major 1) --------------------------------------------------------------------------------------------
select pg_temp.make('changed name', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam');
select pg_temp.renames('changed name', 'a', 'Test Ann');
select is(pg_temp.step() || ', ' || pg_temp.says('changed name'), '1 0 0, Test Sam | a', 'who asked still runs the plan: the name is theirs, whatever their first name is now');
select is(pg_temp.gone('changed name', 'b') || ', ' || pg_temp.says('changed name'), 'left: 0, Test Sam | a', '...a member who has that first name is deleted: it stays');
select is(pg_temp.gone('changed name', 'a') || ', ' || pg_temp.says('changed name'), 'left: 0, - | -', '...and it goes with who asked');

select pg_temp.make('typed name', 'Test Ann', 'Test Zoe', 'Test Cleo', 'Test Zoe');
select pg_temp.runs('typed name', 'b');
select is(pg_temp.step() || ', ' || pg_temp.says('typed name'), '1 0 0, Test Zoe | a', 'who asked typed another name, which is the new organiser''s first name: it is who asked''s');
select is(pg_temp.gone('typed name', 'b') || ', ' || pg_temp.says('typed name'), 'left: 0, Test Zoe | a', '...the organiser is deleted: it stays');

select pg_temp.make('told, new name', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.runs('told, new name', 'b');
select pg_temp.told('told, new name', 'b');
select pg_temp.renames('told, new name', 'b', 'Test Bea');
select is(pg_temp.step() || ', ' || pg_temp.says('told, new name'), '1 0 0, Test Ben | b', 'the new organiser told the venue, then changed their first name: the name is theirs');
select is(pg_temp.gone('told, new name', 'a') || ', ' || pg_temp.says('told, new name'), 'left: 0, Test Ben | b', '...who asked is deleted: it stays');

-- Three with one first name (major 2) ---------------------------------------------------------------------------------------
select pg_temp.make('all three', 'Test Sam', 'Test Sam', 'Test Sam', 'Test Sam');
select pg_temp.leaves('all three', 'a');
select pg_temp.runs('all three', 'b');
select pg_temp.told('all three', 'b');
select is(pg_temp.step() || ', ' || pg_temp.says('all three'), '1 0 0, Test Sam | b', 'three with one name: it is of who told the venue');
select is(pg_temp.gone('all three', 'a') || ', ' || pg_temp.says('all three'), 'left: 0, Test Sam | b', '...who asked is deleted: it stays');
select pg_temp.renames('all three', 'b', 'Test Bea');
select pg_temp.renames('all three', 'c', 'Test Cleo');
select is(pg_temp.gone('all three', 'b') || ', ' || pg_temp.says('all three'), 'left: 0, - | -', '...who told changes their name and is deleted: it goes');

-- What goes with somebody who left (major 3) ----------------------------------------------------------------------------------
select pg_temp.make('never sent, over', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'withdrawn', true);
select pg_temp.wrote('never sent, over', 'a', 'send:request', 'refused');
update public.plans set organiser_id = null, status = 'cancelled' where id = (select plan from k where n = 'never sent, over');
select is(pg_temp.step() || ', ' || pg_temp.says('never sent, over'), '0 0 1, - | -', 'a request never sent, and over: it loses its name at once');
select is((select agent_memory #>> '{details,tableName}' from public.bookings b join k on k.booking = b.id where k.n = 'never sent, over'), '', '...and so does the agent''s copy');

select pg_temp.make('told, new name, left', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'counter_offered', true);
select pg_temp.wrote('told, new name, left', 'a');
select pg_temp.told('told, new name, left', 'b');
select pg_temp.renames('told, new name, left', 'b', 'Test Bea');
select pg_temp.runs('told, new name, left', 'c');
select pg_temp.leaves('told, new name, left', 'b');
select pg_temp.due('told, new name, left');
select is(pg_temp.step() || ', ' || pg_temp.says('told, new name, left'), '1 0 0, Test Ben | b', 'they told the venue, changed their name and left: still theirs');
select is(pg_temp.gone('told, new name, left', 'b') || ', ' || pg_temp.says('told, new name, left'), 'left: 0, - | -', '...and it goes with them');

-- The rest of the record --------------------------------------------------------------------------------------------------------
select pg_temp.make('told twice', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Cleo');
select pg_temp.told('told twice', 'b');
select pg_temp.told('told twice', 'c');
select is(pg_temp.step() || ', ' || pg_temp.says('told twice'), '1 0 0, Test Cleo | c', 'the last one who told the venue');

select pg_temp.make('draft', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'draft', true);
select pg_temp.runs('draft', 'b');
select pg_temp.renames('draft', 'b', 'Test Bea');
select is(pg_temp.step() || ', ' || pg_temp.says('draft'), '1 0 0, Test Ben | b', 'a request not sent is under the name of who runs the plan now');

select pg_temp.make('own draft', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ann', 'draft');
select pg_temp.runs('own draft', 'b');
select is(pg_temp.step() || ', ' || pg_temp.says('own draft'), '1 0 0, Test Ann | a', '...but not a table somebody books themselves: no hand-over puts a name there');

select pg_temp.make('sent in the morning', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'waiting', true);
select pg_temp.wrote('sent in the morning', 'b');
select pg_temp.wrote('sent in the morning', 'c', 'send:followup');
select pg_temp.runs('sent in the morning', 'c');
select is(pg_temp.step() || ', ' || pg_temp.says('sent in the morning'), '1 0 0, Test Ben | b', 'the agent sent the request for them: theirs, whoever it wrote for later');

select pg_temp.make('back again', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'declined', true);
select pg_temp.wrote('back again', 'b');
select is(pg_temp.step() || ', ' || pg_temp.says('back again'), '1 0 0, Test Ben | b', '...also when who asked runs the plan again');

select pg_temp.make('they went before', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.told('they went before', 'b');
delete from public.users where id = pg_temp.who('they went before', 'b');
select is(pg_temp.step() || ', ' || pg_temp.says('they went before'), '0 1 0, Test Ben | -', 'the account whose name it is was deleted before the step: nothing changes when it is put in');

-- Nothing on record tells it -----------------------------------------------------------------------------------------------------
select pg_temp.make('failed on the way', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben', 'withdrawn', true);
select pg_temp.wrote('failed on the way', 'a');
select pg_temp.failed('failed on the way');
select pg_temp.runs('failed on the way', 'c');
select pg_temp.leaves('failed on the way', 'b');
insert into public.notifications (user_id, type, payload)
select pg_temp.who(n, 'b'), 'plan_booking_handoff', jsonb_build_object('bookingId', booking, 'handoff', 'you_organise') from k where n = 'failed on the way';
select is(pg_temp.step() || ', ' || pg_temp.says('failed on the way'), '0 1 0, Test Ben | - | can be: a b c', 'a failed request that changed hands: it can be all three, and is counted');
select is(pg_temp.gone('failed on the way', 'b') || ', ' || pg_temp.says('failed on the way'), 'left: 1, Test Ben | - | can be: a c', '...the first is deleted: left, and counted');
select is(pg_temp.gone('failed on the way', 'a') || ', ' || pg_temp.says('failed on the way'), 'left: 1, Test Ben | - | can be: c', '...the second');
select is(pg_temp.gone('failed on the way', 'c') || ', ' || pg_temp.says('failed on the way'), 'left: 0, - | -', '...the last one: it goes');

select pg_temp.make('failed, same organiser', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ann', 'withdrawn', true);
select pg_temp.wrote('failed, same organiser', 'a');
select pg_temp.failed('failed, same organiser');
select is(pg_temp.step() || ', ' || pg_temp.says('failed, same organiser'), '1 0 0, Test Ann | a', 'a failed request that never changed hands is of who asked');

select pg_temp.make('who asked went before', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.runs('who asked went before', 'c');
delete from public.users where id = pg_temp.who('who asked went before', 'a');
select is(pg_temp.step() || ', ' || pg_temp.says('who asked went before'), '0 1 0, Test Ben | - | can be: b c', 'who asked was deleted before the step, and an organiser''s name took the place of theirs: whose is not on record');

-- An open request and a name that can be of several: the API leaves it for who stays, and takes it when none does.
select pg_temp.make('set later', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ann', 'send_failed', true);
select pg_temp.due('set later');
select is(pg_temp.step() || ', ' || pg_temp.says('set later'), '0 1 0, Test Ann | - | can be: a b c', 'a failed request with a hand-over not told');
update public.bookings set table_name = 'Test Ann' where id = (select booking from k where n = 'set later');
select is(pg_temp.says('set later'), 'Test Ann | a', '...a name set later is the organiser''s, and then it is known');

-- Once ------------------------------------------------------------------------------------------------------------------------------
create temp table before as select b.* from public.bookings b;
select is(pg_temp.step(), '0 0 0', 'a second run finds nothing');
select is((select count(*)::int from (select * from public.bookings except select * from before) x), 0, '...and changes nothing');
select is((select count(*)::int from public.audit_log where action = 'booking_names_worked_out' and detail::text like '%Test %'), 0, 'the log has numbers, no name');

-- The night --------------------------------------------------------------------------------------------------------------------------
select pg_temp.make('both tonight', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam', 'withdrawn', true);
select pg_temp.make('one tonight', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam', 'withdrawn', true);
select pg_temp.wrote(n, 'a'), pg_temp.failed(n), pg_temp.runs(n, 'b') from unnest(array['both tonight', 'one tonight']) n;
select pg_temp.step();
select pg_temp.gone(n, 'c') from unnest(array['both tonight', 'one tonight']) n;
update public.users set deleted_at = now() - interval '1 minute'
 where id in (pg_temp.who('both tonight', 'a'), pg_temp.who('both tonight', 'b'), pg_temp.who('one tonight', 'b'));
create temp table night as select private.retention_sweep() as r;
select is((select concat_ws(', ', r ->> 'users.deleted', r ->> 'users.deletion_failed', r -> 'bookings.names_left', r ->> 'bookings.names_of_nobody') from night), '3, 0, 1, 1',
          'the night''s report has the number of names it left, and of names without anybody that went');
select is(pg_temp.says('both tonight') || ', ' || pg_temp.says('one tonight'), '- | -, Test Sam | - | can be: a', 'it can be two people''s and both are deleted: gone. One of them: left');
select is(pg_temp.says('they went before'), '- | -', 'the name of an account deleted before the step is gone after the first night');
select is(private.retention_sweep() -> 'bookings.names_left', '0'::jsonb, 'the next night starts at nought');
select is((select detail -> 'bookings.names_left' from public.audit_log where action = 'retention_sweep' order by seq limit 1), '1'::jsonb, 'the number is in the log');
select is((select count(*)::int from public.audit_log where detail::text like '%Test Sam%' or detail::text like '%Test Ben%'), 0, '...and no name');
select pg_temp.make('removed otherwise', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ann');
select pg_temp.step();
delete from public.users where id = pg_temp.who('removed otherwise', 'a');
select private.retention_sweep();
select is(pg_temp.says('removed otherwise'), '- | -', 'an account removed in any other way: its name goes with the next night');

-- An account that waits can still be kept: it counts as staying until its time has come.
select pg_temp.make('waiting', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam', 'withdrawn', true);
select pg_temp.wrote('waiting', 'a'), pg_temp.failed('waiting'), pg_temp.runs('waiting', 'b'), pg_temp.leaves('waiting', 'c');
select pg_temp.step();
update public.users set deleted_at = now() + interval '3 days' where id = pg_temp.who('waiting', 'a');
select is(pg_temp.gone('waiting', 'b') || ', ' || pg_temp.says('waiting'), 'left: 1, Test Sam | - | can be: a', 'their name is left');

-- The step over an earlier version of itself (minor 5) ---------------------------------------------------------------------------------
-- The earlier version had its mark in the same places, and cleared by who asked.
select pg_temp.make('step again', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.told('step again', 'b');
alter table public.bookings disable trigger bookings_touch;
update public.bookings set updated_at = '2026-12-01 12:00+00' where id = (select booking from k where n = 'step again');
alter table public.bookings enable trigger bookings_touch;
create temp table now_is as select pg_get_functiondef('private.delete_account(uuid,boolean)'::regprocedure) as del, pg_get_functiondef('private.retention_sweep()'::regprocedure) as night;
do $do$ begin
  execute (select replace(del, $x$rep := rep || jsonb_build_object('booking_names_left', private.booking_names_go(p_user));$x$,
                          $x$update public.bookings set table_name = null where requested_by = p_user;$x$) from now_is);
end $do$;
create function private.older_names_of(p_user uuid) returns setof uuid language sql as 'select p_user';
select ok((select position('pxL2' in pg_get_functiondef('private.delete_account(uuid,boolean)'::regprocedure)) > 0
             and del <> pg_get_functiondef('private.delete_account(uuid,boolean)'::regprocedure) from now_is), 'an earlier deletion is there, with the mark');
select unnest(statements) from supabase_migrations.schema_migrations where version = '20261224091000' \gexec
select ok((select del = pg_get_functiondef('private.delete_account(uuid,boolean)'::regprocedure) from now_is), 'the step puts the new deletion in');
select ok((select night = pg_get_functiondef('private.retention_sweep()'::regprocedure) from now_is), '...and leaves the night as it is');
select is(to_regprocedure('private.older_names_of(uuid)'), null, '...and takes out what went by first names');
select is((select tgenabled::text from pg_trigger where tgrelid = 'public.bookings'::regclass and tgname = 'bookings_touch'), 'O', '...and every trigger is on again');
select is(pg_temp.says('step again') || ', ' || (select b.updated_at at time zone 'utc' from public.bookings b join k on k.booking = b.id where k.n = 'step again'), 'Test Ben | b, 2026-12-01 12:00:00',
          'an older booking gets its answer from the step itself, and is not marked as changed');
select is(pg_temp.gone('step again', 'a') || ', ' || pg_temp.says('step again'), 'left: 0, Test Ben | b', 'and the deletion goes by it');

-- Who may read and run what -----------------------------------------------------------------------------------------------------
select ok(not has_column_privilege(r, 'public.bookings', c, 'select'), r || ' cannot read ' || c) from unnest(array['anon', 'authenticated']) r, unnest(array['name_by', 'name_could_be', 'name_taken_over']) c;
select is((select string_agg(a.attname, ', ') from pg_attribute a where a.attrelid = 'public.bookings'::regclass and a.attnum > 0 and not a.attisdropped
             and a.attname not in ('name_by', 'name_could_be', 'name_taken_over') and not has_column_privilege('authenticated', a.attrelid, a.attnum, 'select')), null, 'every other column as before');
select ok(not has_any_column_privilege('authenticated', 'public.bookings', p), 'members still cannot ' || p) from unnest(array['insert', 'update']) p;
select pg_temp.login('bob');
select ok((select count(*) from public.bookings where plan_id = '00000000-0000-4000-8000-000000000a01' and state is not null) > 0, 'a member still reads the plan''s booking');
select throws_ok('select name_by from public.bookings', '42501', null, '...without whose name it is');
select throws_ok('select name_taken_over from public.bookings', '42501', null, '...or that the last organiser went');
reset role;
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['private.name_older_bookings()', 'private.booking_names_go(uuid)']) f;
select is((select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname in ('older_names_of', 'older_name_stays', 'booking_people')), null, 'nothing is left that goes by first names');

select * from finish();
rollback;
