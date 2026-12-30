-- pxL2: bookings from before the step do not say whose name they hold. When an account is deleted its name goes, but
-- never the name of somebody who stays; what was left is counted. All people and words are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Every case has its own plan and three people of its own: a asks, b and c have the first names given.
create temp table w (n text, who text, id uuid not null default gen_random_uuid(), primary key (n, who));
create temp table k (n text primary key, plan uuid not null default gen_random_uuid(), booking uuid not null default gen_random_uuid());
create sequence pg_temp.codes;
create or replace function pg_temp.who(p_n text, p_who text) returns uuid language sql as $$ select id from w where n = p_n and who = p_who $$;
create or replace function pg_temp.make(p_n text, a text, b text, c text, p_name text, p_state text default 'declined') returns void language plpgsql as $$
begin
  insert into w (n, who) select p_n, unnest(array['a', 'b', 'c']);
  insert into k (n) values (p_n);
  insert into auth.users (id, email) select id, id || '@example.test' from w where n = p_n;
  insert into public.users (id, handle, first_name, city_id)
  select id, 't_' || left(replace(id::text, '-', ''), 16), case who when 'a' then a when 'b' then b else c end, (select id from public.cities where slug = 'nairobi') from w where n = p_n;
  insert into public.plans (id, organiser_id, title, status, plan_date) select plan, pg_temp.who(p_n, 'a'), 'Test plan', 'locked', current_date + 3 from k where n = p_n;
  insert into public.plan_members (plan_id, user_id, role, state)
  select k.plan, w.id, case who when 'a' then 'organiser' else 'member' end, 'in' from w join k using (n) where n = p_n on conflict do nothing;
  insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, notes, code)
  select booking, plan, pg_temp.id('P1'), pg_temp.who(p_n, 'a'), 1, 'self_whatsapp', p_state, now() + interval '2 days', 2, p_name, 'Made-up note',
         'TNL-R' || lpad(nextval('pg_temp.codes')::text, 4, '0') from k where n = p_n;
  update public.bookings set name_by = null where id = (select booking from k where n = p_n);
end $$;
create or replace function pg_temp.runs(p_n text, p_who text) returns void language sql as $$
  update public.plans set organiser_id = pg_temp.who(p_n, p_who) where id = (select plan from k where n = p_n) $$;
create or replace function pg_temp.leaves(p_n text, p_who text) returns void language sql as $$
  delete from public.plan_members where plan_id = (select plan from k where n = p_n) and user_id = pg_temp.who(p_n, p_who) $$;
create or replace function pg_temp.told(p_n text, p_who text) returns void language sql as $$
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  select booking, plan, 'declined', 'declined', 'user', jsonb_build_object('what', 'name_change_told', 'by', pg_temp.who(p_n, p_who)::text) from k where n = p_n $$;
create or replace function pg_temp.gone(p_n text, p_who text) returns text language sql as $$
  select 'left: ' || (private.delete_account(pg_temp.who(p_n, p_who)) ->> 'booking_names_left') $$;
create or replace function pg_temp.says(p_n text) returns text language sql as $$
  select concat_ws(' | ', coalesce(b.table_name, '-'), coalesce((select w.who from w where w.id = b.name_by), '-'))
    from public.bookings b join k on k.booking = b.id where k.n = p_n $$;

-- Two people with one first name ---------------------------------------------------------------------------------------
select pg_temp.make('asker stays', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam');
select is(pg_temp.gone('asker stays', 'b'), 'left: 1', 'the one who did not book is deleted: the name is left, and counted');
select is(pg_temp.says('asker stays'), 'Test Sam | a', '...it is the name of who asked');
select is(pg_temp.gone('asker stays', 'a'), 'left: 0', 'then who asked is deleted too');
select is(pg_temp.says('asker stays'), '- | -', '...and the name goes');

select pg_temp.make('organiser stays', 'Test Sam', ' Test Sam ', 'Test Cleo', 'Test Sam');
select pg_temp.runs('organiser stays', 'b');
select is(pg_temp.gone('organiser stays', 'a'), 'left: 1', 'who asked is deleted, the organiser has that first name: left');
select pg_temp.runs('organiser stays', 'c');
select pg_temp.leaves('organiser stays', 'b');
select is(pg_temp.gone('organiser stays', 'b'), 'left: 0', 'the organiser hands the plan on, leaves, and is deleted later');
select is(pg_temp.says('organiser stays'), '- | -', '...the name goes, although nothing ties them to the booking any more');

select pg_temp.make('only a member', 'Test Sam', 'Test Bea', 'Test Sam', 'Test Sam');
select is(pg_temp.gone('only a member', 'a') || ', ' || pg_temp.says('only a member'), 'left: 0, - | -', 'a member of that name who never had to do with the booking does not hold it');

select pg_temp.make('all three', 'Test Sam', 'Test Sam', 'Test Sam', 'Test Sam');
select pg_temp.runs('all three', 'b');
select pg_temp.told('all three', 'c');
select is(pg_temp.gone('all three', 'c') || ', ' || pg_temp.says('all three'), 'left: 1, Test Sam | -', 'two others can hold it: left, and nobody is named');
select is(pg_temp.gone('all three', 'b') || ', ' || pg_temp.says('all three'), 'left: 1, Test Sam | a', 'one is left: it is theirs');
select is(pg_temp.gone('all three', 'a') || ', ' || pg_temp.says('all three'), 'left: 0, - | -', 'the last one: gone');

-- The new organiser's name, typed by nobody ------------------------------------------------------------------------------
select pg_temp.make('told, then left', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.told('told, then left', 'b');
select pg_temp.runs('told, then left', 'c');
select pg_temp.leaves('told, then left', 'b');
select is((select count(*)::int from private.older_names_of(pg_temp.who('told, then left', 'b'))), 1, 'who told the venue is found, without an approval of theirs');
select is(pg_temp.gone('told, then left', 'b') || ', ' || pg_temp.says('told, then left'), 'left: 0, - | -', '...and their name goes');

select pg_temp.make('they told and stay', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
select pg_temp.told('they told and stay', 'b');
select pg_temp.runs('they told and stay', 'c');
select is(pg_temp.gone('they told and stay', 'a') || ', ' || pg_temp.says('they told and stay'), 'left: 1, Test Ben | b', 'who asked is deleted: the name of who told the venue is left');

select pg_temp.make('sent in the morning', 'Test Ann', 'Test Ben', 'Test Cleo', 'Test Ben');
insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, result)
select 'booking_agent', pg_temp.who(n, 'b'), 'send:request', 'bookings', booking, 'done' from k where n = 'sent in the morning';
select pg_temp.runs('sent in the morning', 'c');
select pg_temp.leaves('sent in the morning', 'b');
select is(pg_temp.gone('sent in the morning', 'b') || ', ' || pg_temp.says('sent in the morning'), 'left: 0, - | -', 'it went out for them, and they did nothing else: their name goes');

-- Who stays ----------------------------------------------------------------------------------------------------------------
select pg_temp.make('waiting', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam');
update public.users set deleted_at = now() + interval '3 days' where id = pg_temp.who('waiting', 'a');
select is(private.older_name_stays((select booking from k where n = 'waiting'), pg_temp.who('waiting', 'b'), true), array[pg_temp.who('waiting', 'a')], 'an account that waits can still be kept: it counts at a deletion');
select is(private.older_name_stays((select booking from k where n = 'waiting'), pg_temp.who('waiting', 'b'), false), '{}', '...but not for a request that somebody may still approve');
select is(pg_temp.gone('waiting', 'b') || ', ' || pg_temp.says('waiting'), 'left: 1, Test Sam | a', 'their name is left');
select pg_temp.make('both tonight', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam');
select pg_temp.make('one tonight', 'Test Sam', 'Test Sam', 'Test Cleo', 'Test Sam');
update public.users set deleted_at = now() - interval '1 minute'
 where id in (pg_temp.who('both tonight', 'a'), pg_temp.who('both tonight', 'b'), pg_temp.who('one tonight', 'b'));

-- The night -----------------------------------------------------------------------------------------------------------------
create temp table night as select private.retention_sweep() as r;
select is((select concat_ws(', ', r ->> 'users.deleted', r ->> 'users.deletion_failed', r -> 'bookings.names_left') from night), '3, 0, 1', 'the night''s report has the number of names it left');
select is(pg_temp.says('both tonight') || ', ' || pg_temp.says('one tonight'), '- | -, Test Sam | a', 'two of one name, both deleted: gone. One of them: left');
select is(private.retention_sweep() -> 'bookings.names_left', '0'::jsonb, 'the next night starts at nought');
select is((select detail -> 'bookings.names_left' from public.audit_log where action = 'retention_sweep' order by seq limit 1), '1'::jsonb, 'the number is in the log');
select is((select count(*)::int from public.audit_log where detail::text like '%Test Sam%' or detail::text like '%Test Ben%'), 0, '...and no name');

-- Who may read and run what -----------------------------------------------------------------------------------------------------
select ok(not has_column_privilege(r, 'public.bookings', c, 'select'), r || ' cannot read ' || c) from unnest(array['anon', 'authenticated']) r, unnest(array['name_by', 'name_taken_over']) c;
select is((select string_agg(a.attname, ', ') from pg_attribute a where a.attrelid = 'public.bookings'::regclass and a.attnum > 0 and not a.attisdropped
             and a.attname not in ('name_by', 'name_taken_over') and not has_column_privilege('authenticated', a.attrelid, a.attnum, 'select')), null, 'every other column as before');
select ok(not has_any_column_privilege('authenticated', 'public.bookings', p), 'members still cannot ' || p) from unnest(array['insert', 'update']) p;
select pg_temp.login('bob');
select ok((select count(*) from public.bookings where plan_id = '00000000-0000-4000-8000-000000000a01' and state is not null) > 0, 'a member still reads the plan''s booking');
select throws_ok('select name_by from public.bookings', '42501', null, '...without whose name it is');
select throws_ok('select name_taken_over from public.bookings', '42501', null, '...or that the last organiser went');
reset role;
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['private.booking_people(uuid)', 'private.booking_names_go(uuid)']) f;
select ok(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute'), 'the server alone runs ' || f)
  from unnest(array['private.older_names_of(uuid)', 'private.older_name_stays(uuid, uuid, boolean)']) f;

select * from finish();
rollback;
