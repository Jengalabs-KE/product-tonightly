-- G2: holds and standing approvals (plan/12 2.3 and 2.4). One hold per plan and per crew (or
-- organiser) per night, by index; a standing approval only from the organiser, only inside its
-- range, before its expiry, once, and never after "Stop". Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.h(name text) returns uuid language sql immutable as $$
  select case name
    when 'crew'  then '00000000-0000-4000-8000-0000000b9201'::uuid
    when 'H1'    then '00000000-0000-4000-8000-0000000b9211'::uuid   -- crew plan
    when 'H2'    then '00000000-0000-4000-8000-0000000b9212'::uuid   -- same crew, same night
    when 'H3'    then '00000000-0000-4000-8000-0000000b9213'::uuid   -- no crew, alice
    when 'H4'    then '00000000-0000-4000-8000-0000000b9214'::uuid   -- no crew, alice, same night
    when 'H5'    then '00000000-0000-4000-8000-0000000b9215'::uuid   -- same crew, next night
    when 'hold1' then '00000000-0000-4000-8000-0000000b9221'::uuid
    when 'hold3' then '00000000-0000-4000-8000-0000000b9223'::uuid
  end
$$;

-- The unique index a statement broke, or 'ok', or the SQLSTATE of any other error.
create or replace function pg_temp.broke(sql text) returns text language plpgsql as $$
declare c text;
begin
  execute sql;
  return 'ok';
exception
  when unique_violation then get stacked diagnostics c = constraint_name; return c;
  when others then return sqlstate;
end $$;

-- A booking row for plan `p`, `intent`, at `slot`.
create or replace function pg_temp.booking(p uuid, intent text, slot timestamptz, st text default 'sent', id uuid default gen_random_uuid())
returns text language sql as $$
  select format($q$insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot,
    party_size, code, intent, confirm_by) values (%L, %L, %L, %L, 1, 'whatsapp', %L, %L, 6, %L, %L, %L)$q$,
    id, p, pg_temp.id('P1'), pg_temp.uid('alice'), st, slot,
    'TNL-' || upper(substr(md5(id::text), 1, 6)), intent,
    case when intent = 'hold' then slot - interval '4 hours' end)
$$;

insert into public.crews (id, name, created_by) values (pg_temp.h('crew'), 'Test crew G2', pg_temp.uid('alice'));
insert into public.plans (id, organiser_id, crew_id, title, status, plan_date, city_id)
select pg_temp.h(n), pg_temp.uid('alice'), c, 'Test ' || n, 'voting', current_date + d, (select id from public.cities where slug = 'nairobi')
from (values ('H1', pg_temp.h('crew'), 2), ('H2', pg_temp.h('crew'), 2), ('H3', null::uuid, 2), ('H4', null::uuid, 2),
             ('H5', pg_temp.h('crew'), 3)) v(n, c, d);
insert into public.plan_members (plan_id, user_id, state) values
  (pg_temp.h('H1'), pg_temp.uid('bob'), 'in'), (pg_temp.h('H1'), pg_temp.uid('dave'), 'in');

-- 1. Hold rows -----------------------------------------------------------------------------------
select is(pg_temp.broke(format($$insert into public.bookings (plan_id, place_id, attempt, route, requested_slot, party_size, code, intent)
  values (%L, %L, 1, 'whatsapp', now() + interval '2 days', 6, 'TNL-NOCONF', 'hold')$$, pg_temp.h('H1'), pg_temp.id('P1'))),
  '23514', 'a hold needs its confirm-by time (K7)');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H1'), 'request', (current_date + 2) + time '20:00', 'held')), '23514',
  'only a hold can be held');
select is(pg_temp.broke(format($$insert into public.bookings (place_id, attempt, route, requested_slot, party_size, code, intent, confirm_by)
  values (%L, 1, 'whatsapp', now() + interval '2 days', 6, 'TNL-NOPLAN', 'hold', now() + interval '1 day')$$, pg_temp.id('P1'))),
  '23514', 'a hold belongs to a plan');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H1'), 'hold', (current_date + 2) + time '20:00', 'held', pg_temp.h('hold1'))), 'ok',
  'the first hold on H1');
select is((select crew_id::text || ' ' || night::text from public.bookings where id = pg_temp.h('hold1')),
  pg_temp.h('crew')::text || ' ' || (current_date + 2)::text, 'the hold carries its crew and night');

-- 2. One hold per plan, per crew per night, per organiser per night --------------------------------------
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H1'), 'hold', (current_date + 2) + time '21:00')),
  'bookings_one_active_per_plan', 'a second active attempt on H1 is refused');
-- Both indexes refuse that row; this one is the hold rule on its own.
select ok((select indisunique and pg_get_expr(indpred, indrelid) like '%intent = ''hold''%' and pg_get_expr(indpred, indrelid) like '%released%'
           from pg_index where indexrelid = 'public.bookings_one_hold_per_plan'::regclass),
  'one active hold per plan is a unique partial index on intent = hold (released holds excluded)');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H2'), 'hold', (current_date + 2) + time '19:00')),
  'bookings_one_hold_per_crew_night', 'a second hold by the same crew the same night is refused');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H5'), 'hold', (current_date + 3) + time '19:00')), 'ok',
  'the same crew may hold a table the next night');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H3'), 'hold', (current_date + 2) + time '19:00', 'held', pg_temp.h('hold3'))), 'ok',
  'a plan with no crew holds a table');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H4'), 'hold', (current_date + 2) + time '18:00')),
  'bookings_one_hold_per_organiser_night', 'a second no-crew plan of the same organiser, same night, is refused');
-- Released: the hold is no longer active.
update public.bookings set state = 'released' where id = pg_temp.h('hold1');
select is(pg_temp.broke(pg_temp.booking(pg_temp.h('H2'), 'hold', (current_date + 2) + time '19:00')), 'ok',
  'once the crew''s hold is released, another plan of the crew may hold');
-- Standing approvals on plan K (no crew, today): alice organises, bob co-organises, dave is a member.
create or replace function pg_temp.k(name text) returns uuid language sql immutable as $$
  select case name
    when 'H'     then '00000000-0000-4000-8000-0000000b9231'::uuid
    when 'R'     then '00000000-0000-4000-8000-0000000b9232'::uuid
    when 'hold'  then '00000000-0000-4000-8000-0000000b9241'::uuid
    when 'req'   then '00000000-0000-4000-8000-0000000b9242'::uuid
  end
$$;
create or replace function pg_temp.slot() returns timestamptz language sql stable as $$
  select date_trunc('minute', now()) + interval '8 hours'
$$;
-- Insert an approval as the API does. Returns 'ok' or the SQLSTATE.
create or replace function pg_temp.approve(who text, action text, target uuid, details jsonb, life interval, id uuid default gen_random_uuid())
returns text language sql as $$
  select pg_temp.try('service', format($q$insert into public.user_approvals (id, user_id, action, target_table, target_id, details, expires_at)
    values (%L, %L, %L, 'bookings', %L, %L, now() + %L::interval)$q$, id, pg_temp.uid(who), action, target, details, life))
$$;
create or replace function pg_temp.use(id uuid, who text, action text, target uuid, details jsonb) returns boolean
language sql as $$ select private.use_standing_approval(id, pg_temp.uid(who), action, target, details) $$;

insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.k('H'), pg_temp.uid('alice'), 'Test hold', 'voting', current_date),
  (pg_temp.k('R'), pg_temp.uid('alice'), 'Test request', 'locked', current_date);
insert into public.plan_members (plan_id, user_id, state) values
  (pg_temp.k('H'), pg_temp.uid('bob'), 'in'), (pg_temp.k('H'), pg_temp.uid('dave'), 'in');
update public.plans set co_organiser_id = pg_temp.uid('bob') where id = pg_temp.k('H');
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, confirm_by)
values (pg_temp.k('hold'), pg_temp.k('H'), pg_temp.id('P1'), pg_temp.uid('alice'), 1, 'whatsapp', 'held', pg_temp.slot(), 6, 'TNL-HOLD1', 'hold',
        now() + interval '3 hours'),
       (pg_temp.k('req'), pg_temp.k('R'), pg_temp.id('P1'), pg_temp.uid('alice'), 1, 'whatsapp', 'sent', pg_temp.slot(), 6, 'TNL-REQ01', 'request', null);

create temp table rng as select jsonb_build_object('place_id', pg_temp.id('P1'), 'slot', pg_temp.slot(), 'head_count', 6,
  'message', 'Test: confirming the table for 6') as d;

-- 3. Only the organiser approves --------------------------------------------------------------------
select is(pg_temp.approve('bob', 'hold_confirm', pg_temp.k('hold'), (select d from rng), '2 hours'), '42501',
  'the co-organiser cannot approve a hold confirm');
select is(pg_temp.approve('dave', a, pg_temp.k('hold'), (select d from rng), '20 minutes'), '42501',
  format('a member cannot approve %s', a))
from unnest(array['hold_send', 'hold_confirm', 'hold_release', 'booking_cancel_on_swap']) a;
select is(pg_temp.approve('dave', 'booking_cancel_on_swap', pg_temp.k('hold'), (select d from rng), '20 minutes'), '42501',
  'a member cannot approve a swap cancel');
select is(pg_temp.approve('bob', 'booking_cancel_on_swap', pg_temp.k('hold'), (select d from rng), '20 minutes'), 'ok',
  'the co-organiser may approve a swap cancel (T20)');
select is(pg_temp.try('alice', format($$insert into public.user_approvals (user_id, action, target_table, target_id, details, expires_at)
  values (%L, 'hold_confirm', 'bookings', %L, '{}', now() + interval '1 hour')$$, pg_temp.uid('alice'), pg_temp.k('hold'))), '42501',
  'no app role writes approvals (the API does, after the tap)');
select is(pg_temp.approve('alice', 'hold_confirm', pg_temp.k('req'), (select d from rng), '20 minutes'), '23514',
  'a hold approval needs a hold');

-- 4. Ranges and expiry -------------------------------------------------------------------------------
select is(pg_temp.approve('alice', 'hold_confirm', pg_temp.k('hold'), (select d || '{"head_count": "6"}' from rng), '2 hours'), '23514',
  'the head count on the sheet is a number');
select is(pg_temp.approve('alice', 'hold_confirm', pg_temp.k('hold'), (select d || jsonb_build_object('place_id', pg_temp.id('P2')) from rng), '2 hours'), '23514',
  'the range names the booking''s own place');
select is(pg_temp.approve('alice', 'hold_confirm', pg_temp.k('hold'), (select d from rng), '4 hours'), '23514',
  'hold_confirm cannot outlive K7');
select is(pg_temp.approve('alice', 'hold_send', pg_temp.k('hold'), (select d from rng), '31 minutes'), '23514',
  'hold_send lasts 30 minutes');
select is(pg_temp.approve('alice', 'hold_release', pg_temp.k('hold'), (select d from rng), '9 hours'), '23514',
  'hold_release cannot outlive the table time');
select is(pg_temp.approve('alice', 'booking_cancel_on_swap', pg_temp.k('hold'), (select d from rng), '7 hours'), '23514',
  'a swap cancel ends 2 hours before the table');
select is(pg_temp.approve('alice', 'hold_confirm', pg_temp.k('hold'), (select d from rng), '3 hours', '00000000-0000-4000-8000-0000000b92a1'), 'ok',
  'the organiser''s tap: confirm the hold for 6, until K7');
select is((select standing::text || ' ' || uses_left from public.user_approvals where id = '00000000-0000-4000-8000-0000000b92a1'), 'true 1',
  'it is standing, with one use');
select is(pg_temp.approve('alice', 'booking_send', pg_temp.k('hold'), '{}', '31 minutes'), '23514',
  'a single tap still lasts at most 30 minutes');

select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'), d || '{"head_count": 8}'), false,
  'outside the range: 8 is more than 6 + 1') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'), d || '{"head_count": 4}'), false,
  'outside the range: 4 is less than 6 - 1') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'), d || '{"head_count": 6.5}'), false,
  'outside the range: half a person') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'),
  d || jsonb_build_object('slot', pg_temp.slot() + interval '30 minutes', 'head_count', 7)), false, 'outside the range: another time') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'),
  d || jsonb_build_object('place_id', pg_temp.id('P2'), 'head_count', 7)), false, 'outside the range: another place') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'bob', 'hold_confirm', pg_temp.k('hold'), d), false,
  'someone else''s approval') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_release', pg_temp.k('hold'), d), false,
  'another action') from rng;
select is(private.use_approval('00000000-0000-4000-8000-0000000b92a1', pg_temp.uid('alice'), 'hold_confirm', 'bookings', pg_temp.k('hold'),
  (select d from rng)), false, 'the single-tap gate does not accept a standing approval');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'), d || '{"head_count": 7}'), true,
  'inside the range: 7 is within 6 + 1') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a1', 'alice', 'hold_confirm', pg_temp.k('hold'), d || '{"head_count": 7}'), false,
  'never twice') from rng;
select is((select uses_left from public.user_approvals where id = '00000000-0000-4000-8000-0000000b92a1'), 0::smallint, 'no use left');
select is(pg_temp.try('service', $$update public.user_approvals set used_at = null where id = '00000000-0000-4000-8000-0000000b92a1'$$), '42501',
  'a used approval cannot be reset');

-- hold_send: exactly what the sheet showed.
select is(pg_temp.approve('alice', 'hold_send', pg_temp.k('hold'), (select d from rng), '30 minutes', '00000000-0000-4000-8000-0000000b92a2'), 'ok',
  'hold_send approved');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a2', 'alice', 'hold_send', pg_temp.k('hold'), d || '{"head_count": 7}'), false,
  'hold_send is exact: a changed count is refused') from rng;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a2', 'alice', 'hold_send', pg_temp.k('hold'), d), true, '...the exact message passes') from rng;

-- hold_extend: the time the organiser chose.
select is(pg_temp.approve('alice', 'hold_extend', pg_temp.k('hold'), jsonb_build_object('confirm_by', now() + interval '4 hours'), '2 hours',
  '00000000-0000-4000-8000-0000000b92a3'), 'ok', 'hold_extend approved for one new time');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a3', 'alice', 'hold_extend', pg_temp.k('hold'),
  jsonb_build_object('confirm_by', now() + interval '5 hours')), false, 'another confirm-by time is refused');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a3', 'alice', 'hold_extend', pg_temp.k('hold'),
  jsonb_build_object('confirm_by', now() + interval '4 hours')), true, 'the chosen time passes');

-- Stop: the organiser's "Stop" ends a standing approval.
select is(pg_temp.approve('alice', 'hold_release', pg_temp.k('hold'), (select d from rng), '7 hours', '00000000-0000-4000-8000-0000000b92a4'), 'ok',
  'hold_release approved');
select is(pg_temp.try('service', format($$select private.stop_standing_approvals(%L, %L)$$, pg_temp.uid('bob'), pg_temp.k('hold'))), 'ok',
  'Stop by someone else''s ID stops nothing of alice''s');
select is((select stopped_at from public.user_approvals where id = '00000000-0000-4000-8000-0000000b92a4'), null, '...as it should');
select is(private.stop_standing_approvals(pg_temp.uid('alice'), pg_temp.k('hold')), 1, 'the organiser taps Stop (one unused approval left)');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a4', 'alice', 'hold_release', pg_temp.k('hold'), d), false,
  'a stopped approval is never used') from rng;
select is(pg_temp.try('service', $$update public.user_approvals set used_at = now() where id = '00000000-0000-4000-8000-0000000b92a4'$$), '42501',
  'the service key cannot mark an approval used directly');
select throws_ok($$update public.user_approvals set used_at = now() where id = '00000000-0000-4000-8000-0000000b92a4'$$, '23514', null,
  '...and even the owner cannot use a stopped one');
select throws_ok($$update public.user_approvals set stopped_at = null where id = '00000000-0000-4000-8000-0000000b92a4'$$, '42501', null,
  '...nor undo Stop');
select is(pg_temp.try(r, format($$select private.stop_standing_approvals(%L, %L)$$, pg_temp.uid('alice'), pg_temp.k('hold'))), '42501',
  format('%s cannot call Stop', r)) from unnest(array['anon', 'alice']) r;

-- Expiry: a row whose time has passed (written with the guards off, inside this test only).
alter table public.user_approvals disable trigger user_approvals_insert;
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, standing, expires_at, created_at)
select '00000000-0000-4000-8000-0000000b92a5', pg_temp.uid('alice'), 'hold_release', 'bookings', pg_temp.k('hold'), d,
       private.approval_hash(d), true, now() - interval '1 minute', now() - interval '2 hours' from rng;
alter table public.user_approvals enable trigger user_approvals_insert;
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a5', 'alice', 'hold_release', pg_temp.k('hold'), d), false,
  'an expired standing approval is never used') from rng;

-- It dies with the plan, and with the hold.
select is(pg_temp.approve('alice', 'hold_release', pg_temp.k('hold'), (select d from rng), '7 hours', '00000000-0000-4000-8000-0000000b92a6'), 'ok',
  'another hold_release approved');
update public.plans set status = 'cancelled' where id = pg_temp.k('H');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a6', 'alice', 'hold_release', pg_temp.k('hold'), d), false,
  'it dies with the plan') from rng;
update public.plans set status = 'voting' where id = pg_temp.k('H');
update public.bookings set state = 'released' where id = pg_temp.k('hold');
select is(pg_temp.use('00000000-0000-4000-8000-0000000b92a6', 'alice', 'hold_release', pg_temp.k('hold'), d), false,
  '...and with the hold') from rng;

-- 4b. A swap cancel is good only once the replacement table is confirmed (review round 1, finding 1) -
create or replace function pg_temp.w(name text) returns uuid language sql immutable as $$
  select case name
    when 'plan' then '00000000-0000-4000-8000-0000000b9251'::uuid
    when 'old'  then '00000000-0000-4000-8000-0000000b9252'::uuid
    when 'new'  then '00000000-0000-4000-8000-0000000b9253'::uuid
  end
$$;
insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.w('plan'), pg_temp.uid('alice'), 'Test swap', 'locked', current_date);
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, confirmed_by)
values (pg_temp.w('old'), pg_temp.w('plan'), pg_temp.id('P1'), pg_temp.uid('alice'), 1, 'whatsapp', 'confirmed', pg_temp.slot(), 6,
        'TNL-OLD01', 'request', 'venue');
-- Each case gets its own fresh approval, so a refusal is never just "already used".
create or replace function pg_temp.swap_try() returns boolean language plpgsql as $$
declare ap uuid := gen_random_uuid(); d jsonb := (select r.d from rng r);
begin
  perform pg_temp.approve('alice', 'booking_cancel_on_swap', pg_temp.w('old'), d, '20 minutes', ap);
  return pg_temp.use(ap, 'alice', 'booking_cancel_on_swap', pg_temp.w('old'), d);
end $$;
select is(pg_temp.swap_try(), false, 'swap cancel: no replacement booking at all, the old table stays');
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, replaces_booking_id)
values (pg_temp.w('new'), pg_temp.w('plan'), pg_temp.id('P2'), pg_temp.uid('alice'), 2, 'whatsapp', 'sent', pg_temp.slot(), 6,
        'TNL-NEW01', 'request', pg_temp.w('old'));
select is(pg_temp.swap_try(), false, 'swap cancel: the replacement is still waiting for the venue');
update public.bookings set state = 'declined' where id = pg_temp.w('new');
select is(pg_temp.swap_try(), false, 'swap cancel: the replacement was declined, the old table stays');
update public.bookings set state = 'no_reply' where id = pg_temp.w('new');
select is(pg_temp.swap_try(), false, 'swap cancel: the replacement got no reply, the old table stays');
select is((select count(*) from public.user_approvals where target_id = pg_temp.w('old') and used_at is not null), 0::bigint,
  '...and a refused try does not use up the approval');
update public.bookings set state = 'confirmed', confirmed_by = 'venue' where id = pg_temp.w('new');
select is(pg_temp.swap_try(), true, 'swap cancel: once the replacement is confirmed, the old table may be cancelled');
select is((select count(*) from public.user_approvals where target_id = pg_temp.w('old') and used_at is not null), 1::bigint,
  '...and that approval is now used');

-- 5. Rights, timers, venue number -----------------------------------------------------------------------
select is(pg_temp.try(r, $$select private.use_standing_approval(gen_random_uuid(), gen_random_uuid(), 'hold_send', gen_random_uuid(), '{}')$$),
  '42501', format('%s cannot call the standing gate', r)) from unnest(array['anon', 'carol']) r;
select is(pg_temp.try('service', $$select private.use_standing_approval(gen_random_uuid(), gen_random_uuid(), 'hold_send', gen_random_uuid(), '{}')$$),
  'ok', 'the API can');
select is(pg_temp.try('service', format($$insert into public.job_timers (kind, target_id, due_at) values (%L, %L, now())$$, k, pg_temp.k('H'))),
  'ok', format('timer %s', k))
from unnest(array['plan_lock_confirm', 'plan_suggestions_close', 'plan_rsvp_by', 'hold_confirm_by', 'organiser_silent', 'booking_selfcheck',
                  'walkin_offer', 'still_on_check', 'repick_ask_lapse', 'repick_vote_end', 'did_you_go', 'booking_complete', 'plan_expire',
                  'weekly_prompt']) k;
select is(pg_temp.try('service', format($$insert into public.job_timers (kind, target_id, due_at) values ('plan_all_voted', %L, now())$$, pg_temp.k('H'))),
  '23514', 'a timer not in the K table is refused');
select is(pg_temp.try('service', format($$insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref,
  desk_confirmed_at, contact_role, contact_source) values (%L, '+000 test', now(), 'desk_call', 'test-ref', now(), 'manager', 'desk_call')$$,
  pg_temp.id('P1'))), 'ok', 'a desk-confirmed venue number is stored with its contact role and source');

select * from finish();
rollback;
