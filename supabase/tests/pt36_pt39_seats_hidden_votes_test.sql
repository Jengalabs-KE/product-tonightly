-- pt36 and pt39: the line table is service-only; the seat guard holds the last seat, keeps offered
-- seats for their person and lets the organiser in; a freed seat queues the job; hidden votes are
-- hidden from members (not the organiser) until the vote closes, and the live totals carry no counts.
-- All names here are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Plan P: alice organises; bob and dave are in. Three going.
-- Row security -----------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.plan_seat_line'::regclass), 'row security is on');
select is(pg_temp.rows('alice', 'select * from public.plan_seat_line'), -1::bigint, 'the organiser cannot read the line table directly');
select is(pg_temp.rows('anon', 'select * from public.plan_seat_line'), -1::bigint, 'a signed-out visitor cannot read it');
select is(pg_temp.try('bob', format($$insert into public.plan_seat_line (plan_id, user_id) values (%L, %L)$$,
  pg_temp.id('plan'), pg_temp.uid('bob'))), '42501', 'a member cannot write to it');
reset role;

-- Shape ------------------------------------------------------------------------------------------
select throws_ok($$update public.plans set seat_limit = 41 where id = pg_temp.id('plan')$$, '23514', null,
  'most people is never more than the plan''s hard cap');
select throws_ok($$update public.plans set seat_limit = 0 where id = pg_temp.id('plan')$$, '23514', null, 'most people is at least 1');
select throws_ok($$update public.plans set settings = settings || '{"hide_votes": "yes"}' where id = pg_temp.id('plan')$$,
  '23514', null, 'hide_votes is a yes or no');

-- The seat guard ---------------------------------------------------------------------------------
update public.plan_members set state = 'maybe' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave');
update public.plans set seat_limit = 2 where id = pg_temp.id('plan');
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.id('plan'), pg_temp.uid('carol'), 'member', 'maybe');
select throws_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('carol')$$,
  'PT036', 'seats_full', 'with most people going, nobody else becomes in');
select throws_ok($$insert into public.plan_guests (plan_id, kind, first_name, token_hash, state)
  values (pg_temp.id('plan'), 'light', 'Test Guest', repeat('b', 64), 'in')$$,
  'PT036', 'seats_full', 'a guest from the link cannot take a seat either');
select lives_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('alice')$$,
  'the organiser always has a seat (and saying in again changes nothing)');

-- A seat comes free with someone in line: the job is queued once.
insert into public.plan_seat_line (plan_id, user_id) values (pg_temp.id('plan'), pg_temp.uid('carol'));
insert into public.plan_seat_line (plan_id, user_id, created_at) values (pg_temp.id('plan'), pg_temp.uid('dave'), now() + interval '1 second');
update public.plan_members set state = 'out' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('bob');
select is((select count(*)::int from public.jobs where kind = 'plan.seats' and state = 'queued' and payload ->> 'planId' = pg_temp.id('plan')::text),
  1, 'a freed seat queues one plan.seats job');

-- People waiting are ahead: someone not in line cannot take the free seat before it is offered.
select throws_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('bob')$$,
  'PT036', 'seats_full', 'a free seat goes to the line first');

-- The seat is offered to carol: dave (behind her) cannot take it; carol can, and leaves the line.
update public.plan_seat_line set offered_at = now(), offer_expires_at = now() + interval '1 hour'
 where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('carol');
select throws_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave')$$,
  'PT036', 'seats_full', 'an offered seat is held for its person');
select lives_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('carol')$$,
  'the person offered the seat takes it');
select is((select count(*)::int from public.plan_seat_line where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('carol')),
  0, 'taking the seat clears their place in line');

-- An offer that ran out holds nothing for its person.
update public.plan_members set state = 'out' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('carol');
update public.plan_seat_line set offered_at = now() - interval '3 hours', offer_expires_at = now() - interval '1 minute'
 where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave');
insert into public.plan_seat_line (plan_id, user_id, created_at) values (pg_temp.id('plan'), pg_temp.uid('bob'), now() + interval '2 seconds');
select throws_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave')$$,
  'PT036', 'seats_full', 'a lapsed offer does not hold a seat while someone else waits');

-- No limit: anyone can be in, and their line row goes.
update public.plans set seat_limit = null where id = pg_temp.id('plan');
select lives_ok($$update public.plan_members set state = 'in' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave')$$,
  'without a limit nobody waits');
select is((select count(*)::int from public.plan_seat_line where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave')), 0,
  'and their place in line goes');

-- Leaving the plan takes you out of the line.
delete from public.plan_members where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('bob');
select is((select count(*)::int from public.plan_seat_line where plan_id = pg_temp.id('plan')), 0, 'leaving the plan leaves the line');

-- Hidden votes -----------------------------------------------------------------------------------
-- Fixture votes on plan P: alice (love) and bob was removed above, so add dave's.
insert into public.votes (pitch_id, user_id, value) values (pg_temp.id('pitch'), pg_temp.uid('dave'), 'in');
update public.plans set settings = settings || '{"open_voting": true, "hide_votes": true}', status = 'voting' where id = pg_temp.id('plan');
select ok(private.plan_votes_hidden(pg_temp.id('plan')), 'hidden while the vote is open');
update public.votes set value = 'pass' where pitch_id = pg_temp.id('pitch') and user_id = pg_temp.uid('dave');
select is((select payload - 'id' from realtime.messages where topic = 'plan:' || pg_temp.id('plan')::text and event = 'totals'
            order by inserted_at desc, id desc limit 1),
  jsonb_build_object('planId', pg_temp.id('plan'), 'hidden', true), 'the live totals carry no counts while hidden');
select is(pg_temp.rows('dave', format('select * from public.votes where plan_id = %L', pg_temp.id('plan'))), 1::bigint,
  'a member sees only their own vote while votes are hidden');
reset role;
select is(pg_temp.rows('alice', format('select * from public.votes where plan_id = %L', pg_temp.id('plan'))), 2::bigint,
  'the organiser sees everyone''s votes');
reset role;
select is(pg_temp.rows('dave', format('select * from public.plan_vote_totals where plan_id = %L', pg_temp.id('plan'))), 0::bigint,
  'a member reads no totals from the totals view while votes are hidden');
reset role;
select ok(pg_temp.rows('alice', format('select * from public.plan_vote_totals where plan_id = %L', pg_temp.id('plan'))) > 0,
  'the organiser reads the totals view while votes are hidden');
reset role;
update public.plans set status = 'locked' where id = pg_temp.id('plan');
select ok(pg_temp.rows('dave', format('select * from public.plan_vote_totals where plan_id = %L', pg_temp.id('plan'))) > 0,
  'members read the totals view once the vote closes');
reset role;
select ok(not private.plan_votes_hidden(pg_temp.id('plan')), 'shown once the vote closes');
select is(pg_temp.rows('dave', format('select * from public.votes where plan_id = %L', pg_temp.id('plan'))), 2::bigint,
  'members see who voted what once the vote closes (open voting)');
reset role;
update public.plans set settings = settings || '{"hide_votes": false}', status = 'voting' where id = pg_temp.id('plan');
select ok(not private.plan_votes_hidden(pg_temp.id('plan')), 'not hidden with the switch off');

-- Rights ------------------------------------------------------------------------------------------
select ok(has_function_privilege('authenticated', 'private.plan_votes_hidden(uuid)', 'EXECUTE'), 'the votes policy can ask it');
select ok(not has_function_privilege('anon', 'private.plan_votes_hidden(uuid)', 'EXECUTE'), 'a signed-out visitor cannot');
select ok(not has_function_privilege('authenticated', 'private.plan_seat_guard()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.plan_seat_freed()', 'EXECUTE'),
  'the seat triggers are not callable by app roles');

select * from finish();
rollback;
