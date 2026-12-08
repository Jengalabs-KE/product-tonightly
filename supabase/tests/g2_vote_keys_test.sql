-- G2 keys: primary keys on votes and plan_slot_answers, and the vote keys (pick / vote one row,
-- re-pick beside it). Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.k(name text) returns uuid language sql immutable as $$
  select case name
    when 'plan' then '00000000-0000-4000-8000-0000000a9301'::uuid
    when 'A'    then '00000000-0000-4000-8000-0000000a93a1'::uuid
    when 'B'    then '00000000-0000-4000-8000-0000000a93a2'::uuid
    when 'lina' then '00000000-0000-4000-8000-0000000a93c1'::uuid
  end
$$;

insert into public.plans (id, organiser_id, title, status, plan_date, link_code) values
  (pg_temp.k('plan'), pg_temp.uid('alice'), 'Test G2 keys', 'voting', current_date + 2, 'g2KeysLink');
insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.k('plan'), pg_temp.uid('bob'), 'member', 'in');
insert into public.pitches (id, plan_id, place_id, pitched_by) values
  (pg_temp.k('A'), pg_temp.k('plan'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.k('B'), pg_temp.k('plan'), pg_temp.id('P2'), pg_temp.uid('alice'));
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state) values
  (pg_temp.k('lina'), pg_temp.k('plan'), 'light', 'Test Lina', private.guest_token_hash('test-token-lina-keys-0123456789ab'), false, 'in');

-- 1. Primary keys ------------------------------------------------------------------------------------
select col_is_pk('public', 'votes', 'id', 'votes has a primary key id');
select col_is_pk('public', 'plan_slot_answers', 'id', 'plan_slot_answers has a primary key id');

-- 2. A pick and a re-pick vote by one person on one place both store -----------------------------
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, kind) values (%L, %L, %L, 'in', 'pick')$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), 'ok', 'bob picks A');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, kind) values (%L, %L, %L, 'maybe', 'repick')$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), 'ok', '...and re-pick votes on A beside the pick');
select is((select count(*) from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob')), 2::bigint,
  'both rows are stored');
-- A second re-pick by the same person on the same place is refused.
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, kind) values (%L, %L, %L, 'pass', 'repick')$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), '23505', 'a second re-pick on the same place is refused');

-- 3. A second pick upserts: one row, new value ----------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, via, kind) values (%L, %L, %L, 'in', 'swipe', 'pick')
  on conflict (pitch_id, user_id) where kind in ('pick', 'vote') do update set via = excluded.via, kind = excluded.kind$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), 'ok', 'a second pick upserts');
select is((select count(*) from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob') and kind = 'pick'), 1::bigint,
  '...still one pick row');
select is((select via from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob') and kind = 'pick'), 'swipe',
  '...with the new value');

-- 4. An open vote on a picked place replaces the pick ---------------------------------------------
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, kind) values (%L, %L, %L, 'pass', 'vote')
  on conflict (pitch_id, user_id) where kind in ('pick', 'vote') do update set value = excluded.value, kind = excluded.kind$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), 'ok', 'an open vote on a picked place upserts');
select is((select count(*) from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob') and kind in ('pick', 'vote')), 1::bigint,
  '...one pick/vote row, never both');
select is((select kind || '/' || value from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob') and kind in ('pick', 'vote')), 'vote/pass',
  '...and it is now the open vote');
-- A plain insert of a pick beside an open vote is refused (the person would count twice).
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, kind) values (%L, %L, %L, 'in', 'pick')$$,
  pg_temp.k('A'), pg_temp.uid('bob'), pg_temp.k('plan'))), '23505', 'a pick beside an open vote on the same place is refused');
-- The open vote and the re-pick vote both stay.
select is((select count(*) from public.votes where pitch_id = pg_temp.k('A') and user_id = pg_temp.uid('bob')), 2::bigint,
  'the open vote and the re-pick vote both stay');

-- 5. A guest still has one vote per place ---------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, plan_id, value, kind, via) values (%L, %L, %L, 'in', 'vote', 'guest_page')$$,
  pg_temp.k('B'), pg_temp.k('lina'), pg_temp.k('plan'))), 'ok', 'a guest votes on B');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, plan_id, value, kind, via) values (%L, %L, %L, 'pass', 'vote', 'guest_page')$$,
  pg_temp.k('B'), pg_temp.k('lina'), pg_temp.k('plan'))), '23505', '...once per place');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, plan_id, value, kind, via) values (%L, %L, %L, 'pass', 'repick', 'guest_page')$$,
  pg_temp.k('B'), pg_temp.k('lina'), pg_temp.k('plan'))), '23505', '...and a guest re-pick on that place is refused too');

select * from finish();
rollback;
