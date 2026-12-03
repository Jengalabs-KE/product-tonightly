-- G2 review fixes (migration 20261205150000_g2_04): a plan or account with a hold can be deleted;
-- the co-organiser follows the membership; "Deposit paid" stops release, swap cancel and re-pick
-- asks; one live standing approval per tap. Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.z(name text) returns uuid language sql immutable as $$
  select case name
    when 'zed'   then '00000000-0000-4000-8000-0000000b9a01'::uuid
    when 'Z'     then '00000000-0000-4000-8000-0000000b9a11'::uuid   -- zed's plan, a hold, nobody else
    when 'Zhold' then '00000000-0000-4000-8000-0000000b9a21'::uuid
    when 'R'     then '00000000-0000-4000-8000-0000000b9a12'::uuid   -- a plan with a released hold
    when 'Rhold' then '00000000-0000-4000-8000-0000000b9a22'::uuid
    when 'C'     then '00000000-0000-4000-8000-0000000b9a13'::uuid   -- alice organises, bob co-organises
    when 'Chold' then '00000000-0000-4000-8000-0000000b9a23'::uuid
    when 'D'     then '00000000-0000-4000-8000-0000000b9a14'::uuid   -- deposit paid
    when 'Dhold' then '00000000-0000-4000-8000-0000000b9a24'::uuid
  end
$$;
create or replace function pg_temp.slot() returns timestamptz language sql stable as $$
  select date_trunc('minute', now()) + interval '8 hours'
$$;
create or replace function pg_temp.hold(id uuid, p uuid, who uuid, st text, slot timestamptz) returns void language sql as $$
  insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, confirm_by)
  values (id, p, pg_temp.id('P1'), who, 1, 'whatsapp', st, slot, 4, 'TNL-' || upper(substr(md5(id::text), 1, 6)), 'hold', slot - interval '4 hours')
$$;
create or replace function pg_temp.approve(who uuid, action text, target uuid, details jsonb, life interval, id uuid default gen_random_uuid())
returns text language sql as $$
  select pg_temp.try('service', format($q$insert into public.user_approvals (id, user_id, action, target_table, target_id, details, expires_at)
    values (%L, %L, %L, 'bookings', %L, %L, now() + %L::interval)$q$, id, who, action, target, details, life))
$$;

insert into auth.users (id, email) values (pg_temp.z('zed'), 'zed@example.test');
insert into public.users (id, handle, first_name, city_id)
values (pg_temp.z('zed'), 'test_zed', 'Test Zed', (select id from public.cities where slug = 'nairobi'));

-- 1. Finding 1: a plan with a hold can be deleted ------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state,
  requested_slot, party_size, code, intent, confirm_by) values (null, %L, %L, 1, 'whatsapp', 'sent', now() + interval '1 day', 4,
  'TNL-NOPLAN', 'hold', now() + interval '20 hours')$$, pg_temp.id('P1'), pg_temp.uid('alice'))), '23514',
  'a hold is still refused without a plan');
select is((select count(*)::int from pg_constraint where conname = 'bookings_hold_has_plan'), 0,
  'the table check that blocked plan deletion is gone');

insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.z('R'), pg_temp.uid('carol'), 'Test released', 'locked', current_date + 5);
select pg_temp.hold(pg_temp.z('Rhold'), pg_temp.z('R'), pg_temp.uid('carol'), 'held', (current_date + 5) + time '19:00');
update public.bookings set state = 'released' where id = pg_temp.z('Rhold');
select lives_ok(format($$delete from public.plans where id = %L$$, pg_temp.z('R')),
  'a plan whose hold was released can be deleted (the 12-month sweep)');
select is((select plan_id from public.bookings where id = pg_temp.z('Rhold')), null::uuid,
  'the booking stays, with no plan, for its own 24 months');

insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.z('Z'), pg_temp.z('zed'), 'Test zed', 'locked', current_date + 6);
select pg_temp.hold(pg_temp.z('Zhold'), pg_temp.z('Z'), pg_temp.z('zed'), 'held', (current_date + 6) + time '19:00');
select lives_ok(format($$select private.delete_account(%L)$$, pg_temp.z('zed')),
  'an organiser with a live hold can delete their account');
select is((select count(*)::int from public.plans where id = pg_temp.z('Z')), 0, '...and their empty plan goes with it');

-- 2. Finding 2: the co-organiser follows the membership --------------------------------------------------
insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.z('C'), pg_temp.uid('alice'), 'Test co', 'locked', current_date + 7);
insert into public.plan_members (plan_id, user_id, state) values
  (pg_temp.z('C'), pg_temp.uid('bob'), 'in'), (pg_temp.z('C'), pg_temp.uid('dave'), 'in');
update public.plans set co_organiser_id = pg_temp.uid('bob') where id = pg_temp.z('C');
-- The organiser leaves; the role passes to the co-organiser, as the API does it.
delete from public.plan_members where plan_id = pg_temp.z('C') and user_id = pg_temp.uid('alice');
update public.plan_members set role = 'organiser' where plan_id = pg_temp.z('C') and user_id = pg_temp.uid('bob');
select lives_ok(format($$update public.plans set organiser_id = %L where id = %L$$, pg_temp.uid('bob'), pg_temp.z('C')),
  'the plan passes to the co-organiser');
select is((select co_organiser_id from public.plans where id = pg_temp.z('C')), null::uuid,
  '...who is then no longer the co-organiser');
-- A new co-organiser who then leaves is no longer named, and cannot approve a swap cancel.
update public.plans set co_organiser_id = pg_temp.uid('dave') where id = pg_temp.z('C');
select pg_temp.hold(pg_temp.z('Chold'), pg_temp.z('C'), pg_temp.uid('bob'), 'held', pg_temp.slot());
select is(pg_temp.approve(pg_temp.uid('dave'), 'booking_cancel_on_swap', pg_temp.z('Chold'),
  jsonb_build_object('place_id', pg_temp.id('P1'), 'slot', pg_temp.slot()), '20 minutes',
  '00000000-0000-4000-8000-0000000b9a33'), 'ok', 'the co-organiser approves a swap cancel ahead');
delete from public.plan_members where plan_id = pg_temp.z('C') and user_id = pg_temp.uid('dave');
select isnt((select stopped_at from public.user_approvals where id = '00000000-0000-4000-8000-0000000b9a33'), null::timestamptz,
  'leaving the plan stops the approvals they gave on its bookings');
select is((select co_organiser_id from public.plans where id = pg_temp.z('C')), null::uuid,
  'a co-organiser who leaves is no longer named on the plan');
select is(pg_temp.approve(pg_temp.uid('dave'), 'booking_cancel_on_swap', pg_temp.z('Chold'),
  jsonb_build_object('place_id', pg_temp.id('P1'), 'slot', pg_temp.slot()), '20 minutes'), '42501',
  '...and cannot approve cancelling the group''s table');

-- 3. Finding 3: Deposit paid ---------------------------------------------------------------------------
insert into public.plans (id, organiser_id, title, status, plan_date, repick_close_at) values
  (pg_temp.z('D'), pg_temp.uid('alice'), 'Test deposit', 'booked', current_date, now() + interval '6 hours');
insert into public.plan_members (plan_id, user_id, state) values (pg_temp.z('D'), pg_temp.uid('bob'), 'in');
select pg_temp.hold(pg_temp.z('Dhold'), pg_temp.z('D'), pg_temp.uid('alice'), 'held', pg_temp.slot());
update public.bookings set state = 'confirmed', confirmed_by = 'venue', confirmed_slot = requested_slot where id = pg_temp.z('Dhold');
update public.bookings set deposit_paid = true where id = pg_temp.z('Dhold');
create temp table dr as select jsonb_build_object('place_id', pg_temp.id('P1'), 'slot', pg_temp.slot()) as d;
select is(pg_temp.approve(pg_temp.uid('alice'), 'hold_release', pg_temp.z('Dhold'), (select d from dr), '2 hours',
  '00000000-0000-4000-8000-0000000b9a31'), 'ok', 'alice approves a release ahead');
select is(private.use_standing_approval('00000000-0000-4000-8000-0000000b9a31', pg_temp.uid('alice'), 'hold_release',
  pg_temp.z('Dhold'), (select d from dr)), false, 'with Deposit paid the gate does not let the agent release the table');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.z('D'), pg_temp.uid('bob'))), '23514', 'with Deposit paid nobody asks for a re-pick');
update public.bookings set deposit_paid = false where id = pg_temp.z('Dhold');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.z('D'), pg_temp.uid('bob'))), 'ok', 'without it, the ask is taken');

-- 4. Finding 5: one live standing approval per tap ---------------------------------------------------------
select is(pg_temp.approve(pg_temp.uid('alice'), 'hold_release', pg_temp.z('Dhold'), (select d from dr), '2 hours',
  '00000000-0000-4000-8000-0000000b9a32'), 'ok', 'a retried tap is taken');
select isnt((select stopped_at from public.user_approvals where id = '00000000-0000-4000-8000-0000000b9a31'), null::timestamptz,
  '...and stops the older one');
select is((select count(*)::int from public.user_approvals where target_id = pg_temp.z('Dhold') and action = 'hold_release'
  and used_at is null and stopped_at is null), 1, 'one live approval is left');
select is(private.use_standing_approval('00000000-0000-4000-8000-0000000b9a32', pg_temp.uid('alice'), 'hold_release',
  pg_temp.z('Dhold'), (select d from dr)), true, 'the new one works once');
select is(private.use_standing_approval('00000000-0000-4000-8000-0000000b9a32', pg_temp.uid('alice'), 'hold_release',
  pg_temp.z('Dhold'), (select d from dr)), false, '...and only once');

select * from finish();
rollback;
