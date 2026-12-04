-- G2 follow-ups (migration 20261207151000_g2_06): a guest as the author of a place; no counts on the
-- Realtime broadcast of a group-loop plan; Can't reasons cleared after 30 days; the re-pick ask guard.
-- Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.f(name text) returns uuid language sql immutable as $$
  select case name
    when 'loop'   then '00000000-0000-4000-8000-0000000a9601'::uuid   -- group-loop plan (settings.loop = v2)
    when 'plain'  then '00000000-0000-4000-8000-0000000a9602'::uuid   -- a plan as B09 made it
    when 'other'  then '00000000-0000-4000-8000-0000000a9603'::uuid   -- another plan with a guest
    when 'old'    then '00000000-0000-4000-8000-0000000a9604'::uuid   -- 31 days after its date
    when 'edge'   then '00000000-0000-4000-8000-0000000a9605'::uuid   -- 30 days after its date
    when 'new'    then '00000000-0000-4000-8000-0000000a9606'::uuid   -- 29 days after its date
    when 'asks'   then '00000000-0000-4000-8000-0000000a9607'::uuid   -- re-pick asks
    when 'booked' then '00000000-0000-4000-8000-0000000a9608'::uuid   -- re-pick asks, booked
    when 'LA'     then '00000000-0000-4000-8000-0000000a96a1'::uuid   -- pitches on the loop plan
    when 'LB'     then '00000000-0000-4000-8000-0000000a96a2'::uuid
    when 'PA'     then '00000000-0000-4000-8000-0000000a96a3'::uuid   -- a pitch on the plain plan
    when 'GP'     then '00000000-0000-4000-8000-0000000a96a4'::uuid   -- a guest's pitch
    when 'GP2'    then '00000000-0000-4000-8000-0000000a96a5'::uuid
    when 'OA'     then '00000000-0000-4000-8000-0000000a96a6'::uuid
    when 'OPa'    then '00000000-0000-4000-8000-0000000a96b1'::uuid   -- pitches for the Can't plans
    when 'OPb'    then '00000000-0000-4000-8000-0000000a96b2'::uuid
    when 'OPc'    then '00000000-0000-4000-8000-0000000a96b3'::uuid
    when 'zoe'    then '00000000-0000-4000-8000-0000000a96c1'::uuid   -- light guest of the plain plan
    when 'otto'   then '00000000-0000-4000-8000-0000000a96c2'::uuid   -- light guest of the other plan
    when 'gilly'  then '00000000-0000-4000-8000-0000000a96c3'::uuid   -- light guest of the old plan
    when 'ivy'    then '00000000-0000-4000-8000-0000000a96c4'::uuid   -- asks plan: guest, in
    when 'jo'     then '00000000-0000-4000-8000-0000000a96c5'::uuid   -- asks plan: guest, only invited
    when 'kit'    then '00000000-0000-4000-8000-0000000a96c6'::uuid   -- asks plan: guest, out
    when 'lea'    then '00000000-0000-4000-8000-0000000a96c7'::uuid   -- asks plan: guest, in but not approved
    when 'draft'  then '00000000-0000-4000-8000-0000000a9609'::uuid   -- re-pick asks, draft
    when 'canc'   then '00000000-0000-4000-8000-0000000a960a'::uuid   -- re-pick asks, cancelled
    when 'expd'   then '00000000-0000-4000-8000-0000000a960b'::uuid   -- re-pick asks, expired
    when 'happ'   then '00000000-0000-4000-8000-0000000a960c'::uuid   -- re-pick asks, happened
  end
$$;

insert into public.plans (id, organiser_id, title, status, plan_date) values
  (pg_temp.f('loop'),   pg_temp.uid('alice'), 'Test loop',   'voting', current_date + 2),
  (pg_temp.f('plain'),  pg_temp.uid('alice'), 'Test plain',  'voting', current_date + 2),
  (pg_temp.f('other'),  pg_temp.uid('dave'),  'Test other',  'voting', current_date + 2),
  (pg_temp.f('old'),    pg_temp.uid('alice'), 'Test old',    'happened', current_date - 31),
  (pg_temp.f('edge'),   pg_temp.uid('alice'), 'Test edge',   'happened', current_date - 30),
  (pg_temp.f('new'),    pg_temp.uid('alice'), 'Test new',    'happened', current_date - 29),
  (pg_temp.f('asks'),   pg_temp.uid('alice'), 'Test asks',   'voting', current_date + 2),
  (pg_temp.f('booked'), pg_temp.uid('alice'), 'Test booked', 'booked', current_date + 2),
  (pg_temp.f('draft'),  pg_temp.uid('alice'), 'Test draft',  'draft', current_date + 2),
  (pg_temp.f('canc'),   pg_temp.uid('alice'), 'Test canc',   'cancelled', current_date + 2),
  (pg_temp.f('expd'),   pg_temp.uid('alice'), 'Test expd',   'expired', current_date + 2),
  (pg_temp.f('happ'),   pg_temp.uid('alice'), 'Test happ',   'happened', current_date - 1);
update public.plans set settings = settings || '{"loop":"v2"}' where id = pg_temp.f('loop');
insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.f('loop'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('loop'), pg_temp.uid('dave'), 'member', 'in'),
  (pg_temp.f('plain'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('plain'), pg_temp.uid('dave'), 'member', 'in'),
  (pg_temp.f('old'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('edge'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('new'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('asks'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('asks'), pg_temp.uid('dave'), 'member', 'invited'),
  (pg_temp.f('asks'), pg_temp.uid('vince'), 'member', 'out'),
  (pg_temp.f('booked'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('draft'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('canc'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('expd'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.f('happ'), pg_temp.uid('bob'), 'member', 'in');
insert into public.plan_members (plan_id, user_id, role, state, join_approved) values
  (pg_temp.f('asks'), pg_temp.uid('carol'), 'member', 'in', false);
insert into public.pitches (id, plan_id, place_id, pitched_by) values
  (pg_temp.f('LA'), pg_temp.f('loop'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.f('LB'), pg_temp.f('loop'), pg_temp.id('P2'), pg_temp.uid('alice')),
  (pg_temp.f('PA'), pg_temp.f('plain'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.f('OA'), pg_temp.f('other'), pg_temp.id('P1'), pg_temp.uid('dave')),
  (pg_temp.f('OPa'), pg_temp.f('old'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.f('OPb'), pg_temp.f('edge'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.f('OPc'), pg_temp.f('new'), pg_temp.id('P1'), pg_temp.uid('alice'));
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, state) values
  (pg_temp.f('zoe'), pg_temp.f('plain'), 'light', 'Test Zoe', private.guest_token_hash('test-token-zoe-0123456789abcdef'), 'in'),
  (pg_temp.f('otto'), pg_temp.f('other'), 'light', 'Test Otto', private.guest_token_hash('test-token-otto-0123456789abcdef'), 'in'),
  (pg_temp.f('gilly'), pg_temp.f('old'), 'light', 'Test Gilly', private.guest_token_hash('test-token-gilly-0123456789abcdef'), 'in'),
  (pg_temp.f('ivy'), pg_temp.f('asks'), 'light', 'Test Ivy', private.guest_token_hash('test-token-ivy-0123456789abcdef'), 'in'),
  (pg_temp.f('jo'), pg_temp.f('asks'), 'light', 'Test Jo', private.guest_token_hash('test-token-jo-0123456789abcdef'), 'invited'),
  (pg_temp.f('kit'), pg_temp.f('asks'), 'light', 'Test Kit', private.guest_token_hash('test-token-kit-0123456789abcdef'), 'out');
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, state, join_approved) values
  (pg_temp.f('lea'), pg_temp.f('asks'), 'light', 'Test Lea', private.guest_token_hash('test-token-lea-0123456789abcdef'), 'in', false);

-- 1. A guest suggests a place ---------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.pitches (id, plan_id, place_id, pitched_by_guest) values (%L, %L, %L, %L)$$,
  pg_temp.f('GP'), pg_temp.f('plain'), pg_temp.id('P2'), pg_temp.f('zoe'))), 'ok', 'a place is stored with a guest as its author');
select is((select pitched_by_guest from public.pitches where id = pg_temp.f('GP')), pg_temp.f('zoe'), '...and the guest is named on the row');
select is((select pitched_by from public.pitches where id = pg_temp.f('GP')), null::uuid, '...with no member as author');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, pitched_by, pitched_by_guest) values (%L, %L, %L, %L)$$,
  pg_temp.f('other'), pg_temp.id('P2'), pg_temp.uid('dave'), pg_temp.f('otto'))), '23514',
  'a place with both a member and a guest as author is refused');
select is(pg_temp.try('service', format($$update public.pitches set pitched_by_guest = %L where id = %L$$,
  pg_temp.f('zoe'), pg_temp.f('PA'))), '23514', '...also when the guest is added to a member''s place');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, pitched_by_guest) values (%L, %L, %L)$$,
  pg_temp.f('other'), pg_temp.id('P2'), pg_temp.f('zoe'))), '23503', 'a guest of another plan cannot be the author here');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, pitched_by_guest) values (%L, %L, gen_random_uuid())$$,
  pg_temp.f('other'), pg_temp.id('P2'))), '23503', 'nor can a guest who does not exist');
-- Members read the guest's place as a place of the plan; nobody outside it does.
select is(pg_temp.rows('bob', format('select 1 from public.pitches where id = %L', pg_temp.f('GP'))), 1::bigint,
  'a member reads the guest''s place like any other');
select is(pg_temp.rows('carol', format('select 1 from public.pitches where id = %L', pg_temp.f('GP'))), 0::bigint, '...a stranger does not');
select is(pg_temp.rows('bob', format('select 1 from public.plan_pitches where id = %L and pitched_by is null', pg_temp.f('GP'))), 1::bigint,
  'the plan_pitches view lists it, with no member as author');
-- The column is the service role's: no app role reads or writes it.
select is(pg_temp.try('bob', 'select pitched_by_guest from public.pitches'), '42501', 'a member cannot read who the guest was from the table');
select is(pg_temp.try('anon', 'select pitched_by_guest from public.pitches'), '42501', 'nor can a signed-out browser');
select is(pg_temp.try('bob', format($$update public.pitches set pitched_by_guest = %L where id = %L$$, pg_temp.f('zoe'), pg_temp.f('GP'))),
  '42501', 'a member cannot write it');
select is(pg_temp.try('alice', format($$update public.pitches set pitched_by_guest = null where id = %L$$, pg_temp.f('GP'))),
  '42501', 'not even the organiser');
select is(pg_temp.try('bob', format($$insert into public.pitches (plan_id, place_id, pitched_by_guest) values (%L, %L, %L)$$,
  pg_temp.f('plain'), pg_temp.id('P2'), pg_temp.f('zoe'))), '42501', 'nor insert a place with a guest''s name on it');
-- Removing the guest leaves the place, with no author (like a deleted member), and keeps its plan.
delete from public.plan_guests where id = pg_temp.f('zoe');
select is((select pitched_by_guest from public.pitches where id = pg_temp.f('GP')), null::uuid, 'a removed guest leaves their place without an author');
select is((select plan_id from public.pitches where id = pg_temp.f('GP')), pg_temp.f('plain'), '...and the place stays on its plan');

-- 2. Totals: no counts on the Realtime broadcast of a group-loop plan --------------------------------
insert into public.votes (pitch_id, user_id, value) values
  (pg_temp.f('LA'), pg_temp.uid('alice'), 'in'),
  (pg_temp.f('LA'), pg_temp.uid('bob'), 'in'),
  (pg_temp.f('LB'), pg_temp.uid('alice'), 'pass');
insert into public.votes (pitch_id, user_id, value) values
  (pg_temp.f('PA'), pg_temp.uid('alice'), 'in'),
  (pg_temp.f('PA'), pg_temp.uid('bob'), 'maybe');
select cmp_ok((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('loop') and event = 'totals'), '>=', 3,
  'votes on a group-loop plan are still announced on its topic');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('loop') and event = 'totals'
            and payload - 'id' <> jsonb_build_object('planId', pg_temp.f('loop'), 'changed', true)), 0,
  'the announcement is only the plan and "changed"');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('loop') and event = 'totals'
            and (payload ? 'pitches' or payload ? 'voters' or payload::text ~ '"(love|in|maybe|pass|total)"')), 0,
  'it carries no counts, no list of places and no number of voters');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('loop')
            and (payload::text like '%' || pg_temp.uid('alice') || '%' or payload::text like '%' || pg_temp.uid('bob') || '%')), 0,
  'and never names a voter');
select cmp_ok((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('plain') and event = 'totals'), '>=', 2,
  'votes on a plain plan are announced');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('plain') and event = 'totals' and not payload ? 'pitches'), 0,
  'a plain plan''s announcements all carry the totals, as before');
select cmp_ok((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('plain') and event = 'totals'
            and payload - 'id' = private.plan_totals_payload(pg_temp.f('plain'))), '>=', 1,
  'the latest one is exactly the payload built by private.plan_totals_payload (realtime adds an id)');
select is((select payload -> 'pitches' -> 0 ->> 'in' from realtime.messages
            where topic = 'plan:' || pg_temp.f('plain') and event = 'totals' and payload - 'id' = private.plan_totals_payload(pg_temp.f('plain'))
            limit 1), '1',
  '...with the counts per place');
-- The function the API calls is not changed: it still builds the counts for a group-loop plan.
select is((private.plan_totals_payload(pg_temp.f('loop')) -> 'pitches' -> 0 ->> 'in'), '2',
  'private.plan_totals_payload still returns the counts of a group-loop plan (the API decides who gets them)');
-- Status changes are announced as before, on both kinds of plan.
update public.plans set state_version = state_version + 1 where id in (pg_temp.f('loop'), pg_temp.f('plain'));
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('loop') and event = 'status'
            and payload ? 'status' and payload ? 'version'), 1, 'a status change on a group-loop plan is announced as before');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.f('plain') and event = 'status'
            and payload ? 'status' and payload ? 'version'), 1, '...and on a plain plan');
-- The view members read directly follows the same rule.
select is(pg_temp.rows('dave', format('select 1 from public.plan_vote_totals where plan_id = %L', pg_temp.f('loop'))), 0::bigint,
  'a member who has not voted on a group-loop plan reads no totals');
select is(pg_temp.rows('bob', format('select 1 from public.plan_vote_totals where plan_id = %L', pg_temp.f('loop'))), 2::bigint,
  '...a member who has voted reads them');
select is(pg_temp.rows('carol', format('select 1 from public.plan_vote_totals where plan_id = %L', pg_temp.f('loop'))), 0::bigint,
  '...a stranger still reads none');
select is(pg_temp.rows('dave', format('select 1 from public.plan_vote_totals where plan_id = %L', pg_temp.f('plain'))), 2::bigint,
  'on a plain plan a member who has not voted still reads the totals (a row per place), as before');
select is(has_function_privilege('authenticated', 'private.broadcast_plan(uuid, text)', 'EXECUTE')
          or has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE')
          or has_function_privilege('authenticated', 'private.g2_repick_ask_guard()', 'EXECUTE'), false,
  'the app roles still cannot run the functions this part replaced');

-- 3. Can't reasons: cleared 30 days after the plan's date ----------------------------------------------
insert into public.plan_cants (pitch_id, user_id, source, reason) values
  (pg_temp.f('OPa'), pg_temp.uid('bob'), 'member', 'Test: too far for me'),
  (pg_temp.f('OPb'), pg_temp.uid('bob'), 'member', 'Test: too far for me'),
  (pg_temp.f('OPc'), pg_temp.uid('bob'), 'member', 'Test: too far for me');
insert into public.plan_cants (pitch_id, guest_id, source, reason) values
  (pg_temp.f('OPa'), pg_temp.f('gilly'), 'guest', 'Test: not my kind of place');
select is((select count(*)::int from public.plan_cants where reason is not null), 4, 'four Can''t reasons are written');
create temp table sweep as select private.retention_sweep() as r;
select is((select r ->> 'plan_cants.reason' from sweep), '2', 'the sweep reports the Can''t reasons it cleared (a member''s and a guest''s)');
select is((select reason from public.plan_cants where pitch_id = pg_temp.f('OPa') and user_id = pg_temp.uid('bob')), null::text,
  'a member''s reason 31 days after the plan''s date is cleared');
select is((select reason from public.plan_cants where guest_id = pg_temp.f('gilly')), null::text, '...and a guest''s');
select is((select reason from public.plan_cants where pitch_id = pg_temp.f('OPb') and user_id = pg_temp.uid('bob')), 'Test: too far for me',
  'a reason 30 days after the date stays (as private needs do)');
select is((select reason from public.plan_cants where pitch_id = pg_temp.f('OPc') and user_id = pg_temp.uid('bob')), 'Test: too far for me',
  '...and one 29 days after');
select is((select count(*)::int from public.plan_cants where pitch_id in (pg_temp.f('OPa'), pg_temp.f('OPb'), pg_temp.f('OPc'))), 4,
  'the Can''t rows themselves stay: only the words go');
select is((select count(*)::int from sweep, jsonb_each_text(r) where value like 'failed%'), 0, 'no sweep step failed');
select is((select r ->> 'plan_private_needs' from sweep), '0', 'the older steps still run');
select is((select count(*)::int from public.plan_private_needs where plan_id = pg_temp.id('plan')), 1,
  '...and keep what is not due (the fixture''s plan is in the future)');

-- 4. Re-pick asks: after the lock, from someone who is in ----------------------------------------------
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('bob'))), '23514', 'an ask while the plan is still in the vote is refused');
update public.plans set status = 'gathering' where id = pg_temp.f('asks');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('bob'))), '23514', '...also while people are still being gathered');
update public.plans set status = 'locked' where id = pg_temp.f('asks');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('dave'))), '23514', 'after the lock, a member who is only invited cannot ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('vince'))), '23514', '...nor a member who is out');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('carol'))), '23514', '...nor one the organiser has not approved');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.f('jo'))), '23514', '...nor a guest who is only invited');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('alice'))), '23514', '...and the organiser still does not ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.uid('bob'))), 'ok', 'after the lock, a member who is in asks');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (%L, %L, 'too_dear')$$,
  pg_temp.f('asks'), pg_temp.f('ivy'))), 'ok', '...and so does a guest who is in');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('booked'), pg_temp.uid('bob'))), 'ok', 'a booked plan takes asks too');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('plain'), pg_temp.uid('dave'))), '23514', 'a plan still in the vote takes none, however it was made');
-- Draft and over plans, and guests who are out or not approved (G2 review round 1, minors 2 and 7).
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('draft'), pg_temp.uid('bob'))), '23514', 'a plan in draft takes no ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.f('kit'))), '23514', 'a guest who is out cannot ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('asks'), pg_temp.f('lea'))), '23514', 'a guest the organiser has not approved cannot ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('canc'), pg_temp.uid('bob'))), '23514', 'a cancelled plan takes no ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('expd'), pg_temp.uid('bob'))), '23514', 'an expired plan takes no ask');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.f('happ'), pg_temp.uid('bob'))), '23514', 'a plan that already happened takes no ask');
select is((select count(*)::int from public.plan_repick_asks where plan_id in (pg_temp.f('draft'), pg_temp.f('canc'), pg_temp.f('expd'), pg_temp.f('happ'))), 0,
  '...and none was stored');

-- 5. Votes read on a group-loop plan: no one else's rows before your own vote -------------------------
-- The loop plan has votes from alice and bob; dave is an approved member who has not voted.
update public.plans set settings = settings || '{"open_voting":true}' where id in (pg_temp.f('loop'), pg_temp.f('plain'));
select is(pg_temp.rows('dave', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 0::bigint,
  'open voting on a loop plan: a member who has not voted reads no row of votes');
select is(pg_temp.rows('carol', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 0::bigint,
  '...a stranger reads none');
select is(pg_temp.rows('bob', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 3::bigint,
  '...a member who has voted reads everyone''s rows');
select is(pg_temp.rows('dave', format('select 1 from public.votes where plan_id = %L', pg_temp.f('plain'))), 2::bigint,
  'a plain plan with open voting: a member who has not voted still reads the rows, as before');
select is(pg_temp.rows('carol', format('select 1 from public.votes where plan_id = %L', pg_temp.f('plain'))), 0::bigint,
  '...a stranger reads none');
insert into public.votes (pitch_id, user_id, value) values (pg_temp.f('LB'), pg_temp.uid('dave'), 'love');
select is(pg_temp.rows('dave', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 4::bigint,
  'after their own vote the member reads the others'' rows');
select is(pg_temp.rows('dave', format('select 1 from public.votes where plan_id = %L and user_id = %L', pg_temp.f('loop'), pg_temp.uid('dave'))), 1::bigint,
  '...and their own row is always readable');
select is(pg_temp.rows('carol', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 0::bigint,
  '...a stranger still reads none');
update public.plans set settings = settings || '{"open_voting":false}' where id in (pg_temp.f('loop'), pg_temp.f('plain'));
select is(pg_temp.rows('bob', format('select 1 from public.votes where plan_id = %L', pg_temp.f('loop'))), 1::bigint,
  'a loop plan without open voting: a member reads only their own row');
select is(pg_temp.rows('dave', format('select 1 from public.votes where plan_id = %L', pg_temp.f('plain'))), 0::bigint,
  'a plain plan without open voting: a member who has not voted reads none');
select is(pg_temp.rows('bob', format('select 1 from public.votes where plan_id = %L', pg_temp.f('plain'))), 1::bigint,
  '...and a member who has voted reads only their own row');

select * from finish();
rollback;
