-- Crew invite link (migration crewlink_01): the table's rules. A code is random and long enough, a Crew
-- has at most one live code, a turned-off code stays turned off, and only the API's service key can read
-- or write the table. (Owner, size cap and sign-in are the API's rules: apps/api/test/contract/crews-link.test.ts.)
begin;
select * from no_plan();
\ir _fixtures.psql

-- Made-up Crew: alice owns it (the crews trigger adds her as owner), bob is a member.
insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-0000000c0001', 'Test Crew', pg_temp.uid('alice'));
insert into public.crew_members (crew_id, user_id, role) values ('00000000-0000-4000-8000-0000000c0001', pg_temp.uid('bob'), 'member');
insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-0000000c0002', 'Other Test Crew', pg_temp.uid('carol'));

-- 1. The code: random, URL-safe, at least 10 characters ---------------------------------------------
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code, created_by)
  values ('00000000-0000-4000-8000-0000000c0001', 'AbCdEfGhJk', '00000000-0000-4000-8000-00000000a11c') $$), 'ok', 'the service key makes a link');
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0002', 'short123') $$),
  '23514', 'a code under 10 characters is refused');
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0002', 'has space!!!') $$),
  '23514', 'a code with characters that break a URL is refused');
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0002', 'AbCdEfGhJk') $$),
  '23505', 'two Crews cannot share a code');

-- 2. One live link per Crew; remaking needs the old one turned off ----------------------------------
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0001', 'ZyXwVuTsRq') $$),
  '23505', 'a Crew cannot have two live links');
select is(pg_temp.try('service', $$ update public.crew_invite_links set revoked_at = now(), revoked_by = '00000000-0000-4000-8000-00000000a11c' where code = 'AbCdEfGhJk' $$),
  'ok', 'a link is turned off');
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0001', 'ZyXwVuTsRq') $$),
  'ok', 'then the Crew can have a new one');
select is(pg_temp.try('service', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0001', 'AbCdEfGhJk') $$),
  '23505', 'and the old code can never be made again');

-- 3. A turned-off link stays off; a code never changes -----------------------------------------------
select is(pg_temp.try('service', $$ update public.crew_invite_links set revoked_at = null where code = 'AbCdEfGhJk' $$),
  '23514', 'a turned-off link cannot be turned on again');
select is(pg_temp.try('service', $$ update public.crew_invite_links set revoked_at = now() + interval '1 day' where code = 'AbCdEfGhJk' $$),
  '23514', 'nor can the time it was turned off be moved');
select is(pg_temp.try('service', $$ update public.crew_invite_links set code = 'NewCodeNew1' where code = 'ZyXwVuTsRq' $$),
  '23514', 'a code cannot be changed in place');
select is(pg_temp.try('service', $$ update public.crew_invite_links set crew_id = '00000000-0000-4000-8000-0000000c0002' where code = 'ZyXwVuTsRq' $$),
  '23514', 'a link cannot be moved to another Crew');
select is((select count(*)::int from public.crew_invite_links where crew_id = '00000000-0000-4000-8000-0000000c0001' and revoked_at is null), 1,
  'one live link is left');
select is((select code from public.crew_invite_links where crew_id = '00000000-0000-4000-8000-0000000c0001' and revoked_at is null), 'ZyXwVuTsRq',
  'and it is the new one');

-- 4. Who can read or write -----------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.crew_invite_links'::regclass), 'row rules are on');
select is(pg_temp.try('anon', 'select code from public.crew_invite_links'), '42501', 'a signed-out visitor cannot read codes');
select is(pg_temp.try('alice', 'select code from public.crew_invite_links'), '42501', 'nor can the Crew''s owner, straight from the database');
select is(pg_temp.try('bob', 'select code from public.crew_invite_links'), '42501', 'nor a member');
select is(pg_temp.try('carol', 'select code from public.crew_invite_links'), '42501', 'nor a stranger');
select is(pg_temp.try('alice', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0001', 'OwnerMadeIt1') $$),
  '42501', 'the owner cannot write a link straight into the database either');
select is(pg_temp.try('alice', $$ update public.crew_invite_links set revoked_at = null $$), '42501', 'nor change one');
select is(pg_temp.try('anon', $$ insert into public.crew_invite_links (crew_id, code) values ('00000000-0000-4000-8000-0000000c0001', 'AnonMadeIt1') $$),
  '42501', 'a visitor cannot write one');
select is(pg_temp.rows('service', 'select 1 from public.crew_invite_links'), 2::bigint, 'the service key reads both codes (old and new)');

-- 5. Tidy-up -------------------------------------------------------------------------------------------
select is((select confdeltype::text from pg_constraint where conrelid = 'public.crew_invite_links'::regclass and confrelid = 'public.crews'::regclass), 'c',
  'links go when the Crew row is deleted');
select is((select array_agg(confdeltype::text order by conname) from pg_constraint
            where conrelid = 'public.crew_invite_links'::regclass and confrelid = 'public.users'::regclass), array['n', 'n'],
  'a deleted account is cleared from who made or turned off a link');

select * from finish();
rollback;
