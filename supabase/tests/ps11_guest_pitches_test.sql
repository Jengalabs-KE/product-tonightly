-- PS11: a guest's pitch. One active each, never a user's or Tilly's, gone with the guest (but a
-- winner stays), and the guest's first name only where the plan shows who pitched. Made-up people.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.p(name text) returns uuid language sql immutable as $$
  select case name
    when 'plan'  then '00000000-0000-4000-8000-0000000511a1'::uuid
    when 'other' then '00000000-0000-4000-8000-0000000511a2'::uuid
    when 'E1'    then '00000000-0000-4000-8000-0000000511e1'::uuid
    when 'E2'    then '00000000-0000-4000-8000-0000000511e2'::uuid
    when 'E3'    then '00000000-0000-4000-8000-0000000511e3'::uuid
    when 'lina'  then '00000000-0000-4000-8000-0000000511c1'::uuid   -- light guest
    when 'max'   then '00000000-0000-4000-8000-0000000511c2'::uuid   -- light guest
    when 'cleo'  then '00000000-0000-4000-8000-0000000511c3'::uuid   -- named guest who claimed
    when 'olga'  then '00000000-0000-4000-8000-0000000511c4'::uuid   -- guest of the other plan
    when 'g1'    then '00000000-0000-4000-8000-0000000511b1'::uuid   -- lina's pitch
    when 'g2'    then '00000000-0000-4000-8000-0000000511b2'::uuid   -- max's pitch
    when 'g3'    then '00000000-0000-4000-8000-0000000511b3'::uuid   -- cleo's pitch
  end
$$;

insert into public.places (id, name, category, location, listing_status, source_ids)
select pg_temp.p(n), 'Test spot ' || n, 'food',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}'
  from unnest(array['E1', 'E2', 'E3']) as n;

insert into public.plans (id, organiser_id, title, status, plan_date, link_code, settings) values
  (pg_temp.p('plan'), pg_temp.uid('alice'), 'Test guest pitches', 'voting', current_date + 2, 'ps11Link',
   '{"loop":"v2","anyone_with_link":true,"show_pitched_by":true,"anonymous_pitches":false}'),
  (pg_temp.p('other'), pg_temp.uid('dave'), 'Test other', 'voting', current_date + 2, 'ps11Other', '{"loop":"v2"}');
insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.p('plan'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.p('plan'), pg_temp.uid('dave'), 'member', 'invited');
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state) values
  (pg_temp.p('lina'), pg_temp.p('plan'), 'light', 'Test Lina', private.guest_token_hash('test-token-ps11-lina-0123456789'), false, 'in'),
  (pg_temp.p('max'), pg_temp.p('plan'), 'light', 'Test Max', private.guest_token_hash('test-token-ps11-max-0123456789'), false, 'in'),
  (pg_temp.p('cleo'), pg_temp.p('plan'), 'named', 'Test Cleo', private.guest_token_hash('test-token-ps11-cleo-0123456789'), true, 'in'),
  (pg_temp.p('olga'), pg_temp.p('other'), 'light', 'Test Olga', private.guest_token_hash('test-token-ps11-olga-0123456789'), false, 'in');

-- 1. What a guest pitch may be --------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.pitches (id, plan_id, place_id, guest_id) values (%L, %L, %L, %L)$$,
  pg_temp.p('g1'), pg_temp.p('plan'), pg_temp.p('E1'), pg_temp.p('lina'))), 'ok', 'a guest''s pitch is taken');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, guest_id) values (%L, %L, %L)$$,
  pg_temp.p('plan'), pg_temp.p('E2'), pg_temp.p('lina'))), '23505', 'one active pitch per guest');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, guest_id) values (%L, %L, %L)$$,
  pg_temp.p('plan'), pg_temp.p('E2'), pg_temp.p('olga'))), '23503', 'a guest of another plan cannot pitch here');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, guest_id, pitched_by) values (%L, %L, %L, %L)$$,
  pg_temp.p('plan'), pg_temp.p('E2'), pg_temp.p('max'), pg_temp.uid('bob'))), '23514', 'a pitch is a guest''s or a member''s, not both');
select is(pg_temp.try('service', format($$insert into public.pitches (plan_id, place_id, guest_id, by_tilly) values (%L, %L, %L, true)$$,
  pg_temp.p('plan'), pg_temp.p('E2'), pg_temp.p('max'))), '23514', 'a guest pitch is never one of Tilly''s');
select is(pg_temp.try('service', format($$insert into public.pitches (id, plan_id, place_id, guest_id) values (%L, %L, %L, %L)$$,
  pg_temp.p('g2'), pg_temp.p('plan'), pg_temp.p('E2'), pg_temp.p('max'))), 'ok', 'a second guest pitches too');
select is(pg_temp.try('service', format($$insert into public.pitches (id, plan_id, place_id, guest_id) values (%L, %L, %L, %L)$$,
  pg_temp.p('g3'), pg_temp.p('plan'), pg_temp.p('E3'), pg_temp.p('cleo'))), 'ok', 'a claimed name pitches');

-- 2. Who sees whose name --------------------------------------------------------------------------
select is(pg_temp.rows('bob', format($$select 1 from public.plan_pitches where id = %L and guest_first_name = 'Test Lina' and pitched_by is null$$,
  pg_temp.p('g1'))), 1::bigint, 'a member who is in sees the guest''s first name');
select is(pg_temp.rows('alice', format($$select 1 from public.plan_pitches where id = %L and guest_first_name = 'Test Cleo'$$,
  pg_temp.p('g3'))), 1::bigint, 'the organiser sees it too');
select is(pg_temp.rows('dave', format($$select 1 from public.plan_pitches where plan_id = %L$$, pg_temp.p('plan'))), 3::bigint,
  'a member who is not in yet sees the pitches');
select is(pg_temp.rows('dave', format($$select 1 from public.plan_pitches where plan_id = %L and guest_first_name is not null$$, pg_temp.p('plan'))),
  0::bigint, '...and no guest names, as with the guest list');
select is(pg_temp.rows('carol', format($$select 1 from public.plan_pitches where plan_id = %L$$, pg_temp.p('plan'))), 0::bigint,
  'a stranger sees nothing');
select is(pg_temp.rows('bob', format($$select guest_id from public.pitches where plan_id = %L$$, pg_temp.p('plan'))), -1::bigint,
  'the guest id is not readable by the app');

update public.plans set settings = settings || '{"anonymous_pitches":true}' where id = pg_temp.p('plan');
select is(pg_temp.rows('alice', format($$select 1 from public.plan_pitches where plan_id = %L and (guest_first_name is not null or pitched_by is not null)$$,
  pg_temp.p('plan'))), 0::bigint, 'anonymous pitches name nobody, to the organiser too');
update public.plans set settings = settings || '{"anonymous_pitches":false,"show_pitched_by":false}' where id = pg_temp.p('plan');
select is(pg_temp.rows('alice', format($$select 1 from public.plan_pitches where plan_id = %L and guest_first_name is not null$$,
  pg_temp.p('plan'))), 0::bigint, 'a plan that does not show who pitched names no guest');

-- Tilly's picks off: nobody's limits would be checked on a guest's place, so it comes off.
select lives_ok(format($$update public.plans set settings = settings || '{"tilly_picks":false}' where id = %L$$, pg_temp.p('plan')),
  'the organiser turns Tilly''s picks off');
select is((select count(*) from public.pitches where plan_id = pg_temp.p('plan') and guest_id is not null and status = 'active')::int, 0,
  'the guests'' places are withdrawn');
update public.plans set settings = settings || '{"tilly_picks":true}' where id = pg_temp.p('plan');
update public.pitches set status = 'active' where id in (pg_temp.p('g1'), pg_temp.p('g2'), pg_temp.p('g3'));

-- 3. The guest goes, the pitch goes ---------------------------------------------------------------
select is(pg_temp.try('service', format($$delete from public.plan_guests where id = %L$$, pg_temp.p('lina'))), 'ok', 'a guest is removed');
select is((select status || '/' || coalesce(guest_id::text, 'none') from public.pitches where id = pg_temp.p('g1')), 'withdrawn/none',
  'their pitch is withdrawn');
select is(pg_temp.try('service', format($$update public.plan_guests set token_hash = null where id = %L$$, pg_temp.p('cleo'))), 'ok',
  'a claim is undone');
select is((select status || '/' || coalesce(guest_id::text, 'none') from public.pitches where id = pg_temp.p('g3')), 'withdrawn/none',
  'the pitch made under that claim is withdrawn and left behind');

update public.plans set status = 'locked', decided_pitch_id = pg_temp.p('g2') where id = pg_temp.p('plan');
select is(pg_temp.try('service', format($$delete from public.plan_guests where id = %L$$, pg_temp.p('max'))), 'ok',
  'the guest whose place won is removed');
select is((select status || '/' || coalesce(guest_id::text, 'none') from public.pitches where id = pg_temp.p('g2')), 'active/none',
  'the winning place never vanishes');

-- 4. A whole plan still deletes with a guest pitch on it ------------------------------------------
insert into public.pitches (plan_id, place_id, guest_id) values (pg_temp.p('other'), pg_temp.p('E1'), pg_temp.p('olga'));
select lives_ok(format($$delete from public.plans where id = %L$$, pg_temp.p('other')), 'a plan with a guest pitch is deleted');
select is((select count(*) from public.pitches where plan_id = pg_temp.p('other'))::int, 0, '...with its pitches');

select ok(not has_function_privilege(r, 'private.ps11_withdraw_guest_pitches()', 'execute'), r || ' cannot call the trigger function')
  from unnest(array['anon', 'authenticated', 'service_role']) as r;

select ok(not has_function_privilege(r, 'private.ps11_tilly_picks_off()', 'execute'), r || ' cannot call the settings trigger function')
  from unnest(array['anon', 'authenticated', 'service_role']) as r;

select * from finish();
rollback;
