-- G4: self booking, standing approvals with limits, check-in and the desk queue (plan/12 2.4 and 3).
-- The database rules behind the API: a check-in is kept once; limits are set only by the organiser
-- and can only be stopped; a desk request takes its asked time and 15-minute alarm from the database
-- clock, is asked only by the organiser and can only be handled; the booking log is append-only;
-- people outside the plan read nothing and nobody writes from the app roles. Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

-- The status a statement ended with as the migration owner: 'ok', or its SQLSTATE.
create or replace function pg_temp.st(sql text) returns text language plpgsql as $$
begin
  execute sql;
  return 'ok';
exception when others then return sqlstate;
end $$;

-- As the service key, acting for `who` (the API sets tonightly.actor): 'ok' or the SQLSTATE.
create or replace function pg_temp.svc(who text, sql text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('tonightly.actor', coalesce(pg_temp.uid(who)::text, ''), true);
  r := pg_temp.try('service', sql);
  perform set_config('tonightly.actor', '', true);
  return r;
end $$;

-- A confirmed self booking on plan P (the fixture's agent booking is closed first).
update public.bookings set state = 'declined' where id = pg_temp.id('booking');
update public.plans set status = 'booked' where id = pg_temp.id('plan');
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code,
                             confirmed_by, confirmed_slot)
values ('00000000-0000-4000-8000-0000000c4001', pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice'), 2, 'call_self',
        'confirmed', now() + interval '1 day', 4, 'TNL-G4SELF', 'user_reported', now() + interval '1 day');

-- 1. Check-in is kept once --------------------------------------------------------------------------
select is(pg_temp.st($$update public.bookings set state = 'completed', arrived_at = now(), checked_in_by = pg_temp.uid('bob')
  where id = '00000000-0000-4000-8000-0000000c4001'$$), 'ok', 'a confirmed table is checked in');
select is(pg_temp.st($$update public.bookings set arrived_at = now() + interval '1 hour' where id = '00000000-0000-4000-8000-0000000c4001'$$),
  '23514', 'the arrival time cannot be moved');
select is(pg_temp.st($$update public.bookings set arrived_at = null where id = '00000000-0000-4000-8000-0000000c4001'$$),
  '23514', 'the arrival cannot be cleared');
select is(pg_temp.st($$update public.bookings set checked_in_by = pg_temp.uid('dave') where id = '00000000-0000-4000-8000-0000000c4001'$$),
  '23514', 'who checked in cannot be changed');
select is(pg_temp.st(format($$insert into public.bookings (plan_id, place_id, attempt, route, state, requested_slot, party_size, code, arrived_at)
  values (%L, %L, 1, 'call_self', 'handed_off', now() + interval '1 day', 2, 'TNL-G4ARRV', now())$$, pg_temp.id('party'), pg_temp.id('P1'))),
  '23514', 'only a confirmed table can be arrived');
select is(pg_temp.st(format($$insert into public.bookings (plan_id, place_id, attempt, route, state, requested_slot, party_size, code, awaiting_approval)
  values (%L, %L, 1, 'call_self', 'draft', now() + interval '1 day', 2, 'TNL-G4WAIT', 'confirmed')$$, pg_temp.id('party'), pg_temp.id('P1'))),
  '23514', 'a booking waiting for the organiser says why');

-- 2. The booking log is append-only -------------------------------------------------------------------
select is(pg_temp.st($$update public.booking_events set to_state = 'confirmed' where booking_id = pg_temp.id('booking')$$), '42501',
  'a log row cannot be changed, even by the owner');
select is(pg_temp.st($$delete from public.booking_events where booking_id = pg_temp.id('booking')$$), '42501',
  'a log row cannot be deleted, even by the owner');
select is(pg_temp.svc('alice', format($$update public.booking_events set detail = '{}' where booking_id = %L$$, pg_temp.id('booking'))),
  '42501', 'the service key cannot change a log row');
select is(pg_temp.svc('alice', format($$delete from public.booking_events where booking_id = %L$$, pg_temp.id('booking'))),
  '42501', 'the service key cannot delete a log row');

-- 3. Standing approvals: only the organiser, only Stop -----------------------------------------------
create temp table sa_rows (who text, st text);
insert into sa_rows select 'bob', pg_temp.svc('bob', format($$insert into public.booking_standing_approvals
  (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values (%L, %L, 40, 0, 'KES', now(), now() + interval '2 hours')$$, pg_temp.id('plan'), pg_temp.uid('bob')));
insert into sa_rows select 'bob_as_alice', pg_temp.svc('bob', format($$insert into public.booking_standing_approvals
  (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values (%L, %L, 40, 0, 'KES', now(), now() + interval '2 hours')$$, pg_temp.id('plan'), pg_temp.uid('alice')));
insert into sa_rows select 'alice', pg_temp.svc('alice', format($$insert into public.booking_standing_approvals
  (id, plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values ('00000000-0000-4000-8000-0000000c4a01', %L, %L, 6, 250000, 'KES', now(), now() + interval '4 hours')$$, pg_temp.id('plan'), pg_temp.uid('alice')));
insert into sa_rows select 'alice_second', pg_temp.svc('alice', format($$insert into public.booking_standing_approvals
  (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values (%L, %L, 6, 250000, 'KES', now(), now() + interval '4 hours')$$, pg_temp.id('plan'), pg_temp.uid('alice')));
insert into sa_rows select 'no_window', pg_temp.svc('alice', format($$insert into public.booking_standing_approvals
  (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values (%L, %L, 6, 250000, 'KES', now(), now() + interval '30 hours')$$, pg_temp.id('party'), pg_temp.uid('alice')));
select is((select st from sa_rows where who = 'bob'), '42501', 'a member who is not the organiser cannot set limits');
select is((select st from sa_rows where who = 'bob_as_alice'), '42501', 'nor set them in the organiser''s name');
select is((select st from sa_rows where who = 'alice'), 'ok', 'the organiser sets limits');
select is((select st from sa_rows where who = 'alice_second'), '23505', 'one live standing approval per plan');
select is((select st from sa_rows where who = 'no_window'), '23514', 'the window is at most 24 hours');

select is(pg_temp.st($$update public.booking_standing_approvals set max_party_size = 40 where id = '00000000-0000-4000-8000-0000000c4a01'$$),
  '42501', 'limits cannot be widened after the tap');
select is(pg_temp.st($$delete from public.booking_standing_approvals where id = '00000000-0000-4000-8000-0000000c4a01'$$),
  '42501', 'limits are kept, not deleted');
select is(pg_temp.st($$update public.booking_standing_approvals set stopped_at = now() where id = '00000000-0000-4000-8000-0000000c4a01'$$),
  'ok', 'Stop ends them');
select is(pg_temp.st($$update public.booking_standing_approvals set stopped_at = now() + interval '1 day' where id = '00000000-0000-4000-8000-0000000c4a01'$$),
  '42501', 'Stop happens once');

-- 4. The desk queue -------------------------------------------------------------------------------
create temp table desk_rows (who text, st text);
insert into desk_rows select 'bob', pg_temp.svc('bob', format($$insert into public.booking_desk_requests
  (plan_id, kind, place_id, requested_slot, party_size, asked_by, alarm_at)
  values (%L, 'hold', %L, now() + interval '1 day', 4, %L, now() + interval '15 minutes')$$,
  pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('bob')));
-- The API's own times are ignored: the database sets the ask and the alarm.
insert into desk_rows select 'alice', pg_temp.svc('alice', format($$insert into public.booking_desk_requests
  (id, plan_id, kind, place_id, requested_slot, party_size, asked_by, asked_at, alarm_at, status, handled_at)
  values ('00000000-0000-4000-8000-0000000c4d01', %L, 'hold', %L, now() + interval '1 day', 4, %L,
          now() - interval '2 hours', now() + interval '5 hours', 'handled', now())$$,
  pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice')));
insert into desk_rows select 'change_without_booking', pg_temp.svc('alice', format($$insert into public.booking_desk_requests
  (plan_id, kind, place_id, requested_slot, party_size, asked_by, alarm_at)
  values (%L, 'change', %L, now() + interval '1 day', 4, %L, now())$$, pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice')));
insert into desk_rows select 'second_hold', pg_temp.svc('alice', format($$insert into public.booking_desk_requests
  (plan_id, kind, place_id, requested_slot, party_size, asked_by, alarm_at)
  values (%L, 'hold', %L, now() + interval '1 day', 4, %L, now())$$, pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice')));
select is((select st from desk_rows where who = 'bob'), '42501', 'a member who is not the organiser cannot ask the desk');
select is((select st from desk_rows where who = 'alice'), 'ok', 'the organiser asks the desk');
select is((select st from desk_rows where who = 'change_without_booking'), '23514', 'a change names a booking of the plan');
select is((select st from desk_rows where who = 'second_hold'), '23505', 'one open request of each kind per plan');
select ok((select asked_at = now() and alarm_at = now() + interval '15 minutes' and status = 'open' and handled_at is null
             from public.booking_desk_requests where id = '00000000-0000-4000-8000-0000000c4d01'),
  'asked now, alarm in 15 minutes, open: whatever the API sent');
select is(pg_temp.st($$update public.booking_desk_requests set alarm_at = alarm_at + interval '1 hour' where id = '00000000-0000-4000-8000-0000000c4d01'$$),
  '42501', 'the alarm cannot be moved');
select is(pg_temp.st($$update public.booking_desk_requests set party_size = 12 where id = '00000000-0000-4000-8000-0000000c4d01'$$),
  '42501', 'the ask cannot be changed');
select is(pg_temp.st($$update public.booking_desk_requests set status = 'handled', handled_by = pg_temp.uid('fran') where id = '00000000-0000-4000-8000-0000000c4d01'$$),
  'ok', 'the desk handles it');
select is(pg_temp.st($$update public.booking_desk_requests set status = 'dropped' where id = '00000000-0000-4000-8000-0000000c4d01'$$),
  '42501', 'handled once');
select is(pg_temp.st($$delete from public.booking_desk_requests where id = '00000000-0000-4000-8000-0000000c4d01'$$),
  '42501', 'desk requests are kept');

-- 5. Who reads, and nobody writes from the app roles ----------------------------------------------
select is(pg_temp.rows('bob', format('select 1 from public.booking_standing_approvals where plan_id = %L', pg_temp.id('plan'))), 1::bigint,
  'a plan member reads the limits');
select is(pg_temp.rows('bob', 'select 1 from public.booking_desk_requests'), 0::bigint,
  'a member who is not the organiser does not read the desk queue');
select is(pg_temp.try('bob', $$update public.booking_standing_approvals set stopped_at = null$$), '42501', 'members cannot change limits');
select is(pg_temp.try('bob', format($$insert into public.booking_desk_requests (plan_id, kind, place_id, requested_slot, party_size, asked_by, alarm_at)
  values (%L, 'hold', %L, now() + interval '1 day', 2, %L, now())$$, pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('bob'))),
  '42501', 'members cannot write desk requests');
select is(pg_temp.rows('alice', 'select 1 from public.booking_desk_requests'), 1::bigint, 'the organiser reads their desk requests');
select is(pg_temp.try('alice', format($$insert into public.booking_standing_approvals (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
  values (%L, %L, 4, 0, 'KES', now(), now() + interval '1 hour')$$, pg_temp.id('party'), pg_temp.uid('alice'))),
  '42501', 'even the organiser writes limits only through the API');
select is(pg_temp.rows('carol', 'select 1 from public.booking_standing_approvals'), 0::bigint, 'a stranger reads no limits');
select is(pg_temp.rows('carol', 'select 1 from public.booking_desk_requests'), 0::bigint, 'a stranger reads no desk requests');
select is(pg_temp.rows('carol', format('select 1 from public.booking_events where plan_id = %L', pg_temp.id('plan'))), 0::bigint,
  'a stranger reads no booking log');
select is(pg_temp.rows('anon', 'select 1 from public.booking_standing_approvals'), -1::bigint, 'signed out: no limits');
select is(pg_temp.rows('anon', 'select 1 from public.booking_desk_requests'), -1::bigint, 'signed out: no desk queue');
select is(pg_temp.rows('fran', 'select 1 from public.booking_desk_requests'), 1::bigint, 'the founder (desk) reads the queue');
select is(pg_temp.rows('service', 'select 1 from public.booking_desk_requests'), 1::bigint, 'the service key reads the queue');

select * from finish();
rollback;
