-- pt38: a guest's limits (diet, allergies, spend, areas) are service-only, go when the guest gives up
-- their link, and go 30 days after the plan date. Made-up data only.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.plans (id, organiser_id, title, plan_date) values
  ('00000000-0000-4000-8000-000000000a38', pg_temp.uid('alice'), 'Old plan for limits', current_date - 40);
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash) values
  ('00000000-0000-4000-8000-0000000038a1', pg_temp.id('plan'), 'light', 'Test Guest', repeat('a', 64)),
  ('00000000-0000-4000-8000-0000000038a2', '00000000-0000-4000-8000-000000000a38', 'light', 'Test Guest Old', repeat('b', 64));
insert into public.plan_guest_limits (guest_id, plan_id, allergies, diet) values
  ('00000000-0000-4000-8000-0000000038a1', pg_temp.id('plan'), array['test-allergy'], array['test-diet']),
  ('00000000-0000-4000-8000-0000000038a2', '00000000-0000-4000-8000-000000000a38', array['test-allergy'], '{}');

select is((select relrowsecurity from pg_class where oid = 'public.plan_guest_limits'::regclass), true, 'RLS is on for plan_guest_limits');
select is((select count(*)::int from pg_policies where tablename = 'plan_guest_limits'), 0, '...and there is no policy');

select is(pg_temp.try('anon', 'select * from public.plan_guest_limits'), '42501', 'anon cannot read guest limits');
select is(pg_temp.try('anon', 'insert into public.plan_guest_limits (guest_id, plan_id) values (gen_random_uuid(), gen_random_uuid())'),
          '42501', 'anon cannot write guest limits');
select is(pg_temp.try('alice', 'select * from public.plan_guest_limits'), '42501', 'the organiser cannot read guest limits');
select is(pg_temp.try('bob', 'select * from public.plan_guest_limits'), '42501', 'a member cannot read guest limits');
select is(pg_temp.try('bob', 'delete from public.plan_guest_limits'), '42501', 'a signed-in person cannot delete them');

-- The guest gives up their link: the limits go with it.
update public.plan_guests set token_hash = null, kind = 'named', they_know = true where id = '00000000-0000-4000-8000-0000000038a1';
select is((select count(*)::int from public.plan_guest_limits where guest_id = '00000000-0000-4000-8000-0000000038a1'), 0,
          'unclaiming a guest deletes their limits');
select is((select count(*)::int from public.plan_guest_limits where guest_id = '00000000-0000-4000-8000-0000000038a2'), 1,
          '...and only theirs');

-- Retention: 30 days after the plan date.
create temp table sweep as select private.retention_sweep() as r;
select is((select count(*)::int from public.plan_guest_limits where plan_id = '00000000-0000-4000-8000-000000000a38'), 0,
          'guest limits go 30 days after the plan date');
select is((select count(*)::int from jsonb_each_text((select r from sweep)) e where e.value like 'failed:%'), 0, 'no sweep step failed');

-- The worker runs the sweep as service_role and nobody else may (the superuser run above would not notice).
select ok(has_function_privilege('service_role', 'private.retention_sweep()', 'EXECUTE'), 'the worker (service_role) can run the retention sweep');
select ok(not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.retention_sweep()', 'EXECUTE'), '...and signed-in and signed-out people cannot');

select * from finish();
rollback;
