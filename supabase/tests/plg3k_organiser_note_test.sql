-- plg3k: the private note "None of these work for me". One row per person per plan; only the
-- author and the plan's organiser read it; the app roles write nothing; it goes with the plan,
-- the member or the guest. Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

-- The fixture plan: alice organises, bob and dave are in. Here dave is also the co-organiser, sam
-- is a plain member, carol is a stranger, lina is a light guest. Another plan has its own guest.
create or replace function pg_temp.n(name text) returns uuid language sql immutable as $$
  select case name
    when 'other' then '00000000-0000-4000-8000-0000000a9a01'::uuid
    when 'lina'  then '00000000-0000-4000-8000-0000000a9ac1'::uuid   -- light guest of the fixture plan
    when 'olga'  then '00000000-0000-4000-8000-0000000a9ac2'::uuid   -- light guest of the other plan
    when 'mara'  then '00000000-0000-4000-8000-0000000a9ac3'::uuid   -- light guest of the fixture plan, for the cascade
  end
$$;

insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.id('plan'), pg_temp.uid('sam'), 'member', 'in');
select is(pg_temp.try('service', format($$update public.plans set co_organiser_id = %L where id = %L$$,
  pg_temp.uid('dave'), pg_temp.id('plan'))), 'ok', 'dave is the co-organiser');
insert into public.plans (id, organiser_id, title, status, plan_date)
values (pg_temp.n('other'), pg_temp.uid('vince'), 'Test other plan', 'voting', current_date + 3);
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, state) values
  (pg_temp.n('lina'), pg_temp.id('plan'), 'light', 'Test Lina', private.guest_token_hash('test-token-lina-0123456789abcdef'), 'in'),
  (pg_temp.n('mara'), pg_temp.id('plan'), 'light', 'Test Mara', private.guest_token_hash('test-token-mara-0123456789abcdef'), 'in'),
  (pg_temp.n('olga'), pg_temp.n('other'), 'light', 'Test Olga', private.guest_token_hash('test-token-olga-0123456789abcdef'), 'in');

-- 1. Writing: the service path takes one note per person per plan ---------------------------------------
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, 'Test: all three are too far for me')$$,
  pg_temp.id('plan'), pg_temp.uid('bob'))), 'ok', 'a member''s note is stored');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, guest_id, body) values (%L, %L, 'Test: none of these')$$,
  pg_temp.id('plan'), pg_temp.n('lina'))), 'ok', 'a light guest''s note is stored');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, 'Test: second try')$$,
  pg_temp.id('plan'), pg_temp.uid('bob'))), '23505', 'a second note from the same member is refused');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, guest_id, body) values (%L, %L, 'Test: second try')$$,
  pg_temp.id('plan'), pg_temp.n('lina'))), '23505', 'a second note from the same guest is refused');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, guest_id, body) values (%L, %L, %L, 'Test: two authors')$$,
  pg_temp.id('plan'), pg_temp.uid('sam'), pg_temp.n('mara'))), '23514', 'a note has one author, not two');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, body) values (%L, 'Test: no author')$$,
  pg_temp.id('plan'))), '23514', 'a note has an author');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, '')$$,
  pg_temp.id('plan'), pg_temp.uid('sam'))), '23514', 'an empty note is refused');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, '   ')$$,
  pg_temp.id('plan'), pg_temp.uid('sam'))), '23514', 'a note of spaces is refused');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, repeat('x', 201))$$,
  pg_temp.id('plan'), pg_temp.uid('sam'))), '23514', 'a note over 200 characters is refused');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, 'Test: not in this plan')$$,
  pg_temp.id('plan'), pg_temp.uid('carol'))), '23503', 'a stranger to the plan cannot have a note on it');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, guest_id, body) values (%L, %L, 'Test: guest of another plan')$$,
  pg_temp.id('plan'), pg_temp.n('olga'))), '23503', 'a guest of another plan cannot have a note on this one');
select is(pg_temp.try('service', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, repeat('x', 200))$$,
  pg_temp.id('plan'), pg_temp.uid('sam'))), 'ok', 'a note of exactly 200 characters is stored');

-- 2. Reading: the author and the organiser only ------------------------------------------------------------
select is(pg_temp.rows('alice', 'select 1 from public.plan_organiser_notes'), 3::bigint, 'the organiser reads every note on their plan');
select is(pg_temp.rows('bob', 'select 1 from public.plan_organiser_notes'), 1::bigint, 'a member reads only their own note');
select is(pg_temp.rows('bob', format('select 1 from public.plan_organiser_notes where user_id = %L', pg_temp.uid('bob'))), 1::bigint,
  '...and it is theirs');
select is(pg_temp.rows('sam', 'select 1 from public.plan_organiser_notes'), 1::bigint, 'another member reads only their own note');
select is(pg_temp.rows('sam', format('select 1 from public.plan_organiser_notes where user_id = %L or guest_id is not null', pg_temp.uid('bob'))),
  0::bigint, '...never bob''s or the guest''s');
select is(pg_temp.rows('dave', 'select 1 from public.plan_organiser_notes'), 0::bigint,
  'the co-organiser reads none (a host is not the organiser)');
select is(pg_temp.rows('carol', 'select 1 from public.plan_organiser_notes'), 0::bigint, 'a stranger reads none');
select is(pg_temp.rows('vince', 'select 1 from public.plan_organiser_notes'), 0::bigint,
  'the organiser of another plan reads none');
select is(pg_temp.rows('anon', 'select 1 from public.plan_organiser_notes'), -1::bigint, 'a signed-out visitor is refused');
select is(pg_temp.rows('service', 'select 1 from public.plan_organiser_notes'), 3::bigint, 'the API''s service key reads them (it filters by organiser itself)');

-- 3. No app role writes ---------------------------------------------------------------------------------------
select is(pg_temp.try(who, format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, 'Test: direct')$$,
  pg_temp.id('plan'), pg_temp.uid(who))), '42501', format('%s cannot insert a note', who))
from unnest(array['alice', 'bob', 'dave', 'carol']) as who;
select is(pg_temp.try('anon', format($$insert into public.plan_organiser_notes (plan_id, user_id, body) values (%L, %L, 'Test: direct')$$,
  pg_temp.id('plan'), pg_temp.uid('bob'))), '42501', 'a signed-out visitor cannot insert a note');
select is(pg_temp.try(who, $$update public.plan_organiser_notes set body = 'Test: changed'$$), '42501',
  format('%s cannot change a note, not even their own', who))
from unnest(array['alice', 'bob', 'dave', 'carol', 'anon']) as who;
select is(pg_temp.try(who, $$delete from public.plan_organiser_notes$$), '42501',
  format('%s cannot delete a note, not even their own', who))
from unnest(array['alice', 'bob', 'dave', 'carol', 'anon']) as who;
select ok(not has_table_privilege('anon', 'public.plan_organiser_notes', 'SELECT'), 'nothing is granted to anon');
select ok(has_table_privilege('authenticated', 'public.plan_organiser_notes', 'SELECT')
          and not has_table_privilege('authenticated', 'public.plan_organiser_notes', 'INSERT')
          and not has_table_privilege('authenticated', 'public.plan_organiser_notes', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.plan_organiser_notes', 'DELETE'),
  'signed-in users have select only');
select is((select relrowsecurity from pg_class where oid = 'public.plan_organiser_notes'::regclass), true, 'row-level security is on');
select is((select count(*)::int from pg_policy where polrelid = 'public.plan_organiser_notes'::regclass), 1, 'one policy, a select policy');

-- 4. The note goes with its member, its guest and its plan ---------------------------------------------------------
delete from public.plan_members where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('sam');
select is((select count(*)::int from public.plan_organiser_notes where user_id = pg_temp.uid('sam')), 0,
  'removing the member removes their note');
delete from public.plan_guests where id = pg_temp.n('lina');
select is((select count(*)::int from public.plan_organiser_notes where guest_id = pg_temp.n('lina')), 0,
  'removing the guest removes their note');
select is((select count(*)::int from public.plan_organiser_notes where user_id = pg_temp.uid('bob')), 1, '...and leaves the others');
delete from public.plans where id = pg_temp.id('plan');
select is((select count(*)::int from public.plan_organiser_notes), 0, 'removing the plan removes every note on it');

select * from finish();
rollback;
