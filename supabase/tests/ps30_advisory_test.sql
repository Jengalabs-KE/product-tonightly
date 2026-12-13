-- Area advisories (ps30): the table's rights, the raise and lift functions, their checks and audit
-- rows, and that an advisory changes no place, plan, pitch, vote or booking. Made-up people only.
-- Everything rolls back. Run: pnpm exec supabase test db (needs the local stack).
begin;
select * from no_plan();
\ir _fixtures.psql

-- An ops staff member (the fixture has a curator, a moderator and the founder).
insert into auth.users (id, email) values ('00000000-0000-4000-9300-000000000001', 'opal@example.test');
insert into public.users (id, handle, first_name, city_id)
values ('00000000-0000-4000-9300-000000000001', 'test_opal', 'Test Opal', (select id from public.cities where slug = 'nairobi'));
insert into public.staff_roles (user_id, role) values ('00000000-0000-4000-9300-000000000001', 'ops');

create or replace function pg_temp.ops() returns uuid language sql immutable as $$ select '00000000-0000-4000-9300-000000000001'::uuid $$;
create or replace function pg_temp.area() returns uuid language sql stable as $$
  select a.id from public.areas a join public.cities c on c.id = a.city_id where c.slug = 'nairobi' order by a.slug limit 1 $$;
create or replace function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Africa/Nairobi')::date $$;
-- Raise as the service key (what the console's action does), returning 'ok' or the SQLSTATE.
create or replace function pg_temp.raise(p_actor uuid, p_first date, p_last date, p_level text, p_msg text, p_area uuid default null)
returns text language sql as $$
  select pg_temp.try('service', format('select private.admin_advisory_raise(%L, %L, %L, %L, %L, %L)',
                     p_actor, coalesce(p_area, pg_temp.area()), p_first, p_last, p_level, p_msg)) $$;

-- 1. Rights ---------------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.area_advisories'::regclass), 'row-level security is on');
select ok(not has_table_privilege('anon', 'public.area_advisories', 'SELECT'), 'signed-out visitors cannot read advisories');
select ok(not has_table_privilege('authenticated', 'public.area_advisories', 'INSERT')
          and not has_table_privilege('authenticated', 'public.area_advisories', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.area_advisories', 'DELETE'),
  'no app role writes advisories directly');
select ok(not has_function_privilege('authenticated', 'private.admin_advisory_raise(uuid, uuid, date, date, text, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.admin_advisory_raise(uuid, uuid, date, date, text, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.admin_advisory_lift(uuid, uuid, text)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.admin_advisory_raise(uuid, uuid, date, date, text, text)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.admin_advisory_lift(uuid, uuid, text)', 'EXECUTE'),
  'raise and lift are for the service key only');
select is(pg_temp.try('fran', format($$insert into public.area_advisories (area_id, first_day, last_day, level, message)
                                      values (%L, current_date, current_date, 'hide', 'Made-up closure for a test')$$, pg_temp.area())),
  '42501', 'even the founder cannot insert a row directly');

-- 2. Who may raise -------------------------------------------------------------------------------------
select is(pg_temp.raise(pg_temp.uid('sam'), pg_temp.today(), pg_temp.today(), 'hide', 'Made-up road closure for a test'), '42501', 'a curator cannot raise');
select is(pg_temp.raise(pg_temp.uid('mo'), pg_temp.today(), pg_temp.today(), 'hide', 'Made-up road closure for a test'), '42501', 'a moderator cannot raise');
select is(pg_temp.raise(pg_temp.uid('carol'), pg_temp.today(), pg_temp.today(), 'hide', 'Made-up road closure for a test'), '42501', 'a member cannot raise');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today() + 1, 'hide', 'Made-up road closure for a test'), 'ok', 'ops can raise a hide');
select is(pg_temp.raise(pg_temp.uid('fran'), pg_temp.today() + 2, pg_temp.today() + 15, 'warn', 'Made-up march: expect slow traffic'), 'ok', 'the founder can raise a 14-day warn');
select is((select count(*)::int from public.audit_log where action = 'admin.advisory.raise'), 2, 'each raise writes one audit row');
select is((select detail ->> 'staff_role' from public.audit_log where action = 'admin.advisory.raise' and actor = pg_temp.ops()), 'ops',
  'the audit row names the role');
select is((select raised_by from public.area_advisories where level = 'hide'), pg_temp.ops(), 'the row names who raised it');

-- 3. Checks ---------------------------------------------------------------------------------------------
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today() + 3, pg_temp.today() + 2, 'hide', 'Made-up road closure for a test'), '22023', 'a last day before the first is refused');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today() + 14, 'hide', 'Made-up road closure for a test'), '22023', 'more than 14 days is refused');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today() - 3, pg_temp.today() - 1, 'hide', 'Made-up road closure for a test'), '22023', 'days already over are refused');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today(), 'hide', 'Too short'), '22023', 'a message under 10 characters is refused');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today(), 'hide', repeat('x', 201)), '22023', 'a message over 200 characters is refused');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today(), 'close', 'Made-up road closure for a test'), '22023', 'only warn or hide');
select is(pg_temp.raise(pg_temp.ops(), pg_temp.today(), pg_temp.today(), 'hide', 'Made-up road closure for a test', '00000000-0000-4000-9300-00000000dead'),
  'P0002', 'an unknown area is not found');
select is(pg_temp.try('service', format($$insert into public.area_advisories (area_id, first_day, last_day, level, message)
                                         values (%L, current_date + 1, current_date, 'hide', 'Made-up closure for a test')$$, pg_temp.area())),
  '23514', 'the table itself refuses a last day before the first');

-- 4. Who reads the rows -----------------------------------------------------------------------------------
select is(pg_temp.rows('fran', 'select 1 from public.area_advisories'), 2::bigint, 'the founder reads them in the console');
select is(pg_temp.rows('carol', 'select 1 from public.area_advisories'), 0::bigint, 'a member reads none (the API serves the public list)');
select is(pg_temp.rows('sam', 'select 1 from public.area_advisories'), 0::bigint, 'a curator reads none');
select is(pg_temp.rows('anon', 'select 1 from public.area_advisories'), -1::bigint, 'signed out: refused');

-- 5. Nothing else changes ---------------------------------------------------------------------------------
create temp table before_counts as
  select (select count(*) from public.plans) as plans, (select count(*) from public.pitches) as pitches,
         (select count(*) from public.votes) as votes, (select count(*) from public.bookings) as bookings,
         (select listing_status from public.places where id = pg_temp.id('P1')) as p1;
update public.places set area_id = pg_temp.area() where id = pg_temp.id('P1');
select is(pg_temp.raise(pg_temp.uid('fran'), pg_temp.today(), pg_temp.today(), 'hide', 'Made-up closure over the place for a test'), 'ok', 'a hide over P1''s area');
select is((select count(*) from public.plans), (select plans from before_counts), 'no plan is removed');
select is((select count(*) from public.pitches), (select pitches from before_counts), 'no pitch is removed');
select is((select count(*) from public.votes), (select votes from before_counts), 'no vote is removed');
select is((select count(*) from public.bookings), (select bookings from before_counts), 'no booking is removed');
select is((select listing_status from public.places where id = pg_temp.id('P1')), (select p1 from before_counts), 'the place stays listed');
select ok((select private.place_is_live(pg_temp.id('P1'))), 'the place page still opens (place_is_live)');
select is(pg_temp.rows('carol', format('select 1 from public.places where id = %L', pg_temp.id('P1'))), 1::bigint, 'a member still reads the place');

-- 6. Lifting ----------------------------------------------------------------------------------------------
create temp table adv as select id from public.area_advisories where level = 'hide' and raised_by = pg_temp.ops();
select is(pg_temp.try('service', format('select private.admin_advisory_lift(%L, %L, %L)', pg_temp.uid('sam'), (select id from adv), 'Roads open again')),
  '42501', 'a curator cannot lift');
select is(pg_temp.try('service', format('select private.admin_advisory_lift(%L, %L, %L)', pg_temp.ops(), (select id from adv), '')),
  '22023', 'a lift needs a reason');
select is(pg_temp.try('service', format('select private.admin_advisory_lift(%L, %L, %L)', pg_temp.ops(), (select id from adv), 'Roads open again')),
  'ok', 'ops can lift');
select ok((select lifted_at is not null and lifted_by = pg_temp.ops() from public.area_advisories where id = (select id from adv)), 'the row says when and who');
select is((select count(*)::int from public.audit_log where action = 'admin.advisory.lift' and target_id = (select id from adv)::text), 1, 'the lift writes one audit row');
select is(pg_temp.try('service', format('select private.admin_advisory_lift(%L, %L, %L)', pg_temp.uid('fran'), (select id from adv), 'Again')),
  '55000', 'a lifted advisory cannot be lifted again');
select is(pg_temp.try('service', format('select private.admin_advisory_lift(%L, %L, %L)', pg_temp.uid('fran'), '00000000-0000-4000-9300-00000000dead', 'Nothing')),
  'P0002', 'an unknown advisory is not found');

select * from finish();
rollback;
