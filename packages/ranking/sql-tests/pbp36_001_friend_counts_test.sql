-- pbp36: ranking.friend_counts(viewer, items, as_of): how many friends are going and saved, as counts only.
-- One case per rule. Made-up city, people, places and events only ("Test ..."); everything is rolled back.
--
-- People (invented): V is the viewer. A to G are friends of V. X follows nobody and nobody follows X.
begin;
select * from no_plan();

create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9360-' || lpad(n, 12, '0'))::uuid $$;
-- A fixed moment for the whole file: 10 Dec 2026, 18:00 in Nairobi.
create or replace function pg_temp.asof() returns timestamptz language sql immutable as $$
  select timestamptz '2026-12-10 18:00:00+03' $$;
create or replace function pg_temp.person(name text) returns uuid language sql immutable as $$
  select pg_temp.tid(case name when 'V' then '101' when 'A' then '102' when 'B' then '103' when 'C' then '104'
    when 'D' then '105' when 'E' then '106' when 'G' then '107' when 'X' then '110' end) $$;
create or replace function pg_temp.place(n int) returns uuid language sql immutable as $$ select pg_temp.tid((200 + n)::text) $$;
create or replace function pg_temp.event(n int) returns uuid language sql immutable as $$ select pg_temp.tid((500 + n)::text) $$;

-- "going/saved" for one item as the service key would hand it back, or 'none' when no row comes back.
create or replace function pg_temp.res(p_kind text, p_id uuid, p_as_of timestamptz default pg_temp.asof(),
                                       p_viewer uuid default pg_temp.person('V')) returns text language sql as $$
  select coalesce((select f.going || '/' || f.saved
                     from ranking.friend_counts(p_viewer, jsonb_build_array(jsonb_build_object('kind', p_kind, 'id', p_id)), p_as_of) f), 'none') $$;
create or replace function pg_temp.pl(n int) returns text language sql as $$ select pg_temp.res('place', pg_temp.place(n)) $$;

create or replace function pg_temp.setpriv(p_user uuid, p_key text, p_val text) returns void language sql as $$
  insert into public.user_profiles (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.user_profiles set privacy = privacy || jsonb_build_object(p_key, p_val) where user_id = p_user $$;
create or replace function pg_temp.follow(p_a uuid, p_b uuid) returns void language sql as $$
  insert into public.follows (follower_id, followed_id) values (p_a, p_b) on conflict do nothing $$;
create or replace function pg_temp.unfollow(p_a uuid, p_b uuid) returns void language sql as $$
  delete from public.follows where follower_id = p_a and followed_id = p_b $$;
create or replace function pg_temp.save_place(p_user uuid, p_place uuid) returns void language sql as $$
  insert into public.saves (user_id, place_id) values (p_user, p_place) $$;

-- A decided Plan: members "in", a winning pitch for the item, a result row, and the plan locked on it.
create or replace function pg_temp.plan_for(n int, p_kind text, p_target uuid, p_members uuid[],
                                            p_date date default date '2026-12-10', p_status text default 'locked') returns uuid
language plpgsql as $$
declare pl uuid := pg_temp.tid((300 + n)::text); pt uuid := pg_temp.tid((400 + n)::text);
begin
  insert into public.plans (id, organiser_id, title, status, plan_date, city_id)
  values (pl, null, 'Test plan ' || n, 'voting', p_date, pg_temp.tid('1'));
  insert into public.pitches (id, plan_id, place_id, event_id)
  values (pt, pl, case when p_kind = 'place' then p_target end, case when p_kind = 'event' then p_target end);
  insert into public.plan_members (plan_id, user_id, role, state) select pl, m, 'member', 'in' from unnest(p_members) m;
  insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version)
  values (pl, pt, 'organiser', 'test', 'test');
  update public.plans set status = p_status, decided_pitch_id = pt where id = pl;
  return pl;
end $$;

-- Setup ------------------------------------------------------------------------------------------------
insert into public.cities (id, slug, name, country, time_zone, currency)
values (pg_temp.tid('1'), 'pbp36-test', 'Test Friend Counts City', 'KE', 'Africa/Nairobi', 'KES');
insert into auth.users (id, email)
select pg_temp.person(n), 'pbp36-' || n || '@example.test' from unnest(array['V', 'A', 'B', 'C', 'D', 'E', 'G', 'X']) n;
insert into public.users (id, handle, first_name, city_id)
select pg_temp.person(n), 'pbp36_' || lower(n), 'Test ' || n, pg_temp.tid('1') from unnest(array['V', 'A', 'B', 'C', 'D', 'E', 'G', 'X']) n;
-- V and each of A to G follow each other. Nobody has a profile row yet (the default is "friends").
select pg_temp.follow(pg_temp.person('V'), pg_temp.person(n)) from unnest(array['A', 'B', 'C', 'D', 'E', 'G']) n;
select pg_temp.follow(pg_temp.person(n), pg_temp.person('V')) from unnest(array['A', 'B', 'C', 'D', 'E', 'G']) n;

insert into public.places (id, name, category, location, listing_status, source_ids, city_id)
select pg_temp.place(n), 'Test Place ' || n, 'food',
       extensions.st_setsrid(extensions.st_makepoint(36.80 + n * 0.001, -1.26), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')
  from generate_series(1, 40) n;
update public.places set listing_status = 'hidden' where id = pg_temp.place(30);
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status, city_id, first_seen) values
  (pg_temp.event(1), pg_temp.place(1), 'Test Event 1', 'nightlife', '2026-12-10 20:00:00+03', '2026-12-10 23:00:00+03', 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(2), pg_temp.place(1), 'Test Event 2 (saves)', 'nightlife', '2026-12-12 20:00:00+03', '2026-12-12 23:00:00+03', 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(3), pg_temp.place(1), 'Test Event 3 (ended)', 'nightlife', '2026-12-10 12:00:00+03', '2026-12-10 15:00:00+03', 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(4), pg_temp.place(1), 'Test Event 4 (tomorrow)', 'nightlife', '2026-12-11 20:00:00+03', '2026-12-11 23:00:00+03', 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(5), pg_temp.place(1), 'Test Event 5 (cancelled)', 'nightlife', '2026-12-11 20:00:00+03', '2026-12-11 23:00:00+03', 'cancelled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(6), pg_temp.place(1), 'Test Event 6 (no end, 5h ago)', 'nightlife', '2026-12-10 13:00:00+03', null, 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(7), pg_temp.place(1), 'Test Event 7 (no end, 7h ago)', 'nightlife', '2026-12-10 11:00:00+03', null, 'scheduled', 'live', pg_temp.tid('1'), '2026-12-01'),
  (pg_temp.event(8), pg_temp.place(1), 'Test Event 8 (hidden)', 'nightlife', '2026-12-11 20:00:00+03', '2026-12-11 23:00:00+03', 'scheduled', 'hidden', pg_temp.tid('1'), '2026-12-01');

-- Consent answers carry the time of the insert; in one transaction that is one moment. Switch the clock
-- trigger off for this file (rolled back at the end) so each answer can have its own time.
alter table public.consents disable trigger consents_times;
create or replace function pg_temp.answer(p_user uuid, p_granted boolean, p_at timestamptz) returns void language sql as $$
  insert into public.consents (user_id, type, granted, wording_version, surface, at, created_at)
  values (p_user, 'personalisation', p_granted, 'test-1', 'test', p_at, p_at) $$;

-- 1. Consent: off, never answered, and after a withdrawal: no row ---------------------------------------
select pg_temp.save_place(pg_temp.person(n), pg_temp.place(1)) from unnest(array['A', 'B']) n;
select is(pg_temp.pl(1), 'none', 'consent never answered: no row comes back');
select pg_temp.answer(pg_temp.person('V'), false, '2026-12-01 10:00:00+00');
select is(pg_temp.pl(1), 'none', 'consent answered no: no row comes back');
select pg_temp.answer(pg_temp.person('V'), true, '2026-12-02 10:00:00+00');
select is(pg_temp.pl(1), '0/2', 'consent answered yes: two friends saved it');
select pg_temp.answer(pg_temp.person('V'), false, '2026-12-03 10:00:00+00');
select is(pg_temp.pl(1), 'none', 'after a withdrawal (the latest answer is no): no row comes back');
select pg_temp.answer(pg_temp.person('V'), true, '2026-12-04 10:00:00+00');
select is(pg_temp.pl(1), '0/2', 'a later yes counts again');
-- The friends' own consent is not the viewer's: A and B never answered and are still counted (their sharing
-- setting is what governs them).
select is((select count(*)::int from public.consents where user_id in (pg_temp.person('A'), pg_temp.person('B'))), 0,
  'the friends gave no answer of their own, and are still counted: only the viewer''s consent is the switch');

-- Other ways to get nothing.
select is((select count(*)::int from ranking.friend_counts(null, jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.place(1))), pg_temp.asof())),
  0, 'signed out (no viewer): nothing');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'), '[]'::jsonb, pg_temp.asof())), 0, 'an empty list: nothing');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'), null, pg_temp.asof())), 0, 'no list: nothing');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'), '{"kind":"place"}'::jsonb, pg_temp.asof())), 0, 'a list that is not an array: nothing');
select throws_ok($$ select * from ranking.friend_counts('00000000-0000-4000-9360-000000000101', '[]'::jsonb, null) $$, '22023', null, 'no time: refused');
select is(pg_temp.res('place', pg_temp.place(1), pg_temp.asof(), pg_temp.person('X')), 'none', 'a person with no consent and no friends: nothing');

update public.users set status = 'suspended' where id = pg_temp.person('V');
select is(pg_temp.pl(1), 'none', 'a suspended viewer: nothing');
update public.users set status = 'deletion_pending' where id = pg_temp.person('V');
select is(pg_temp.pl(1), 'none', 'a viewer whose account is being deleted: nothing');
update public.users set status = 'active' where id = pg_temp.person('V');
select is(pg_temp.pl(1), '0/2', 'and back to normal when active again');

-- 2. Sharing: saved follows the friend's `visits` setting ---------------------------------------------
select pg_temp.save_place(pg_temp.person(n), pg_temp.place(2)) from unnest(array['A', 'B', 'C']) n;
select is(pg_temp.pl(2), '0/3', 'saved: three friends, all on the default setting (friends), following each other');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'everyone');
select is(pg_temp.pl(2), '0/3', 'saved: a friend who shares with everyone is counted');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/3', 'saved: everyone, and the viewer follows them one way: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'friends');
select is(pg_temp.pl(2), '0/2', 'saved: friends only, the viewer follows them but they do not follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/3', 'saved: friends only, following each other: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'only_me');
select is(pg_temp.pl(2), '0/2', 'saved: only_me: not counted, not even as a number');
-- (A setting we do not know cannot be stored: user_profiles_privacy_shape refuses it. The function treats
-- anything but 'everyone' and a mutual 'friends' as not sharing all the same.)
select throws_ok($$ update public.user_profiles set privacy = privacy || '{"visits":"strangers"}' where user_id = '00000000-0000-4000-9360-000000000102' $$,
  '23514', null, 'saved: a setting we do not know cannot be stored');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'everyone');
select pg_temp.unfollow(pg_temp.person('V'), pg_temp.person('A'));
select is(pg_temp.pl(2), '0/2', 'saved: they follow the viewer but the viewer does not follow them: not a friend, even on everyone');
select pg_temp.follow(pg_temp.person('V'), pg_temp.person('A'));
delete from public.user_profiles where user_id = pg_temp.person('A');
select is(pg_temp.pl(2), '0/3', 'saved: no profile row means the default (friends): counted when following each other');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/2', 'saved: no profile row and the friend does not follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
-- The `plans` setting does not decide what is counted as saved.
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'only_me');
select is(pg_temp.pl(2), '0/3', 'saved ignores the plans setting (only the visits setting decides)');
select pg_temp.setpriv(pg_temp.person('B'), 'visits', 'only_me');
select pg_temp.setpriv(pg_temp.person('C'), 'visits', 'only_me');
select is(pg_temp.pl(2), 'none', 'saved: two friends do not share, one does: one is under the floor, so nothing');
delete from public.user_profiles where user_id in (pg_temp.person('A'), pg_temp.person('B'), pg_temp.person('C'));

-- 3. Sharing: going follows the friend's `plans` setting ----------------------------------------------
select pg_temp.plan_for(3, 'place', pg_temp.place(3), array[pg_temp.person('A'), pg_temp.person('B'), pg_temp.person('C')]);
select is(pg_temp.pl(3), '3/0', 'going: three friends in on a decided Plan');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'everyone');
select is(pg_temp.pl(3), '3/0', 'going: a friend who shares plans with everyone is counted');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '3/0', 'going: everyone, followed one way: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'friends');
select is(pg_temp.pl(3), '2/0', 'going: friends only, no follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '3/0', 'going: friends only, following each other: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'only_me');
select is(pg_temp.pl(3), '2/0', 'going: only_me: not counted, not even as a number');
select throws_ok($$ update public.user_profiles set privacy = privacy || '{"plans":"strangers"}' where user_id = '00000000-0000-4000-9360-000000000102' $$,
  '23514', null, 'going: a setting we do not know cannot be stored');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'everyone');
select pg_temp.unfollow(pg_temp.person('V'), pg_temp.person('A'));
select is(pg_temp.pl(3), '2/0', 'going: the viewer does not follow them: not a friend, even on everyone');
select pg_temp.follow(pg_temp.person('V'), pg_temp.person('A'));
delete from public.user_profiles where user_id = pg_temp.person('A');
select is(pg_temp.pl(3), '3/0', 'going: no profile row means the default (friends): counted when following each other');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '2/0', 'going: no profile row and no follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'only_me');
select is(pg_temp.pl(3), '3/0', 'going ignores the visits setting (only the plans setting decides)');
delete from public.user_profiles where user_id = pg_temp.person('A');

-- 4. Blocked, suspended, deletion-pending, guests and the viewer themself -----------------------------
-- Item 4 is saved by A to D and has a decided Plan with A to D: counts must move together.
select pg_temp.save_place(pg_temp.person(n), pg_temp.place(4)) from unnest(array['A', 'B', 'C', 'D']) n;
select pg_temp.plan_for(4, 'place', pg_temp.place(4), array[pg_temp.person('A'), pg_temp.person('B'), pg_temp.person('C'), pg_temp.person('D')]);
select is(pg_temp.pl(4), '4/4', 'four friends going and saved');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('V'), pg_temp.person('A'));
select is(pg_temp.pl(4), '3/3', 'the viewer blocked a friend: not counted');
delete from public.blocks;
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(4), '3/3', 'a friend blocked the viewer: not counted');
delete from public.blocks;
select is(pg_temp.pl(4), '4/4', 'blocks lifted: counted again');
update public.users set status = 'suspended' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '3/3', 'a suspended friend: not counted');
update public.users set status = 'deletion_pending' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '3/3', 'a friend whose account is being deleted: not counted');
update public.users set status = 'active', deleted_at = now() + interval '1 day' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '3/3', 'a friend with a deletion date set (still marked active): not counted');
update public.users set deleted_at = null where id = pg_temp.person('B');
update public.users set kind = 'guest' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '3/3', 'a guest account: not counted');
update public.users set kind = 'member' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '4/4', 'all four counted again once the accounts are normal');
-- The viewer themself: they saved it and are in the Plan, but are never counted.
select pg_temp.save_place(pg_temp.person('V'), pg_temp.place(6));
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(6));
select pg_temp.plan_for(6, 'place', pg_temp.place(6), array[pg_temp.person('V'), pg_temp.person('A')]);
select is(pg_temp.pl(6), 'none', 'the viewer and one friend: the viewer is not counted, so one is under the floor');
select pg_temp.save_place(pg_temp.person('B'), pg_temp.place(6));
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.tid('306'), pg_temp.person('B'), 'member', 'in');
select is(pg_temp.pl(6), '2/2', 'with a second friend it is two, not three: the viewer is never in the count');
-- A person who follows nobody and whom nobody follows sees nothing, even when they have consent.
select pg_temp.answer(pg_temp.person('X'), true, '2026-12-02 10:00:00+00');
select is(pg_temp.res('place', pg_temp.place(4), pg_temp.asof(), pg_temp.person('X')), 'none', 'a viewer with no friends gets nothing');
-- A person who follows the viewer but is followed back by nobody is not a friend of anyone else: friends are the people one follows.
select pg_temp.follow(pg_temp.person('X'), pg_temp.person('V'));
select pg_temp.answer(pg_temp.person('X'), true, '2026-12-03 10:00:00+00');
select is(pg_temp.res('place', pg_temp.place(4), pg_temp.asof(), pg_temp.person('X')), 'none', 'following the viewer does not make the viewer''s friends X''s friends');

-- 5. A count under 2 gives nothing, going and saved on their own -------------------------------------
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(7));
select pg_temp.plan_for(7, 'place', pg_temp.place(7), array[pg_temp.person('A')]);
select is(pg_temp.pl(7), 'none', 'one friend saved and one friend going: nothing');
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(8));
select pg_temp.save_place(pg_temp.person('B'), pg_temp.place(8));
select pg_temp.plan_for(8, 'place', pg_temp.place(8), array[pg_temp.person('A')]);
select is(pg_temp.pl(8), '0/2', 'two saved, one going: saved 2, going 0 (each on its own)');
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(9));
select pg_temp.plan_for(9, 'place', pg_temp.place(9), array[pg_temp.person('A'), pg_temp.person('B')]);
select is(pg_temp.pl(9), '2/0', 'two going, one saved: going 2, saved 0');
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(10));
select pg_temp.save_place(pg_temp.person('B'), pg_temp.place(10));
select pg_temp.plan_for(10, 'place', pg_temp.place(10), array[pg_temp.person('A'), pg_temp.person('B')]);
select is(pg_temp.pl(10), '2/2', 'two going and two saved: both 2');
select is(pg_temp.pl(5), 'none', 'an item nobody saved and nobody is going to: no row');

-- 6. One friend counts once per item ----------------------------------------------------------------------
-- A is in two decided Plans for the same place, B in one: two people, not three.
select pg_temp.plan_for(11, 'place', pg_temp.place(11), array[pg_temp.person('A'), pg_temp.person('B')]);
select pg_temp.plan_for(12, 'place', pg_temp.place(11), array[pg_temp.person('A')]);
select is(pg_temp.pl(11), '2/0', 'two plans for the same place: a friend counts once');
-- One friend in two Plans for the same event is still one.
select pg_temp.plan_for(13, 'event', pg_temp.event(1), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10');
select pg_temp.plan_for(14, 'event', pg_temp.event(1), array[pg_temp.person('A'), pg_temp.person('C')], date '2026-12-10');
select is(pg_temp.res('event', pg_temp.event(1)), '3/0', 'three different friends over two plans for the event: three');

-- 7. Saves: a collection save is not an item save ----------------------------------------------------------
insert into public.collections (id, owner_id, title) values (pg_temp.tid('601'), pg_temp.person('C'), 'Test list');
insert into public.collection_items (collection_id, place_id, note) values (pg_temp.tid('601'), pg_temp.place(12), 'Test note');
insert into public.saves (user_id, collection_id) values (pg_temp.person('A'), pg_temp.tid('601')), (pg_temp.person('B'), pg_temp.tid('601'));
select is(pg_temp.pl(12), 'none', 'two friends saved a list that holds the place: that is not a save of the place');
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(12));
select pg_temp.save_place(pg_temp.person('B'), pg_temp.place(12));
select is(pg_temp.pl(12), '0/2', 'and a save of the place itself (even into a folder) counts');
-- Events can be saved too.
insert into public.saves (user_id, event_id) values (pg_temp.person('A'), pg_temp.event(2)), (pg_temp.person('B'), pg_temp.event(2));
select is(pg_temp.res('event', pg_temp.event(2)), '0/2', 'saved events are counted under kind event');
select is(pg_temp.res('place', pg_temp.event(2)), 'none', 'an event ID asked as a place is nothing (kind and ID go together)');

-- 8. Past events and past Plans do not count as going -------------------------------------------------------
-- Events: ends_at, or six hours after the start when no end is known.
select pg_temp.plan_for(15, 'event', pg_temp.event(3), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10');
select is(pg_temp.res('event', pg_temp.event(3)), 'none', 'an event that ended three hours ago: not going');
select pg_temp.plan_for(16, 'event', pg_temp.event(4), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-11');
select is(pg_temp.res('event', pg_temp.event(4)), '2/0', 'an event tomorrow: going');
select pg_temp.plan_for(17, 'event', pg_temp.event(5), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-11');
select is(pg_temp.res('event', pg_temp.event(5)), 'none', 'a cancelled event: not going');
select pg_temp.plan_for(18, 'event', pg_temp.event(6), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10');
select is(pg_temp.res('event', pg_temp.event(6)), '2/0', 'no end time, started five hours ago: still within six hours, going');
select pg_temp.plan_for(19, 'event', pg_temp.event(7), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10');
select is(pg_temp.res('event', pg_temp.event(7)), 'none', 'no end time, started seven hours ago: past');
select pg_temp.plan_for(20, 'event', pg_temp.event(8), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-11');
select is(pg_temp.res('event', pg_temp.event(8)), 'none', 'an event that is not live: not counted');
-- A past Plan for a place: its date in the Plan's city, until 06:00 the next morning.
select pg_temp.plan_for(21, 'place', pg_temp.place(13), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-09');
select is(pg_temp.pl(13), 'none', 'a Plan dated yesterday: past');
select pg_temp.plan_for(22, 'place', pg_temp.place(14), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10');
select is(pg_temp.pl(14), '2/0', 'a Plan dated today: going');
select is(pg_temp.res('place', pg_temp.place(14), timestamptz '2026-12-11 03:00:00+03'), '2/0', 'the same Plan at 03:00 the next morning: the night is still on');
select is(pg_temp.res('place', pg_temp.place(14), timestamptz '2026-12-11 07:00:00+03'), 'none', 'and at 07:00 the next morning: past');
-- An agreed window decides over the date.
select pg_temp.plan_for(23, 'place', pg_temp.place(15), array[pg_temp.person('A'), pg_temp.person('B')], null);
update public.plans set agreed_window = tstzrange('2026-12-10 12:00:00+03', '2026-12-10 16:00:00+03') where id = pg_temp.tid('323');
select is(pg_temp.pl(15), 'none', 'an agreed window that ended two hours ago: past');
update public.plans set agreed_window = tstzrange('2026-12-10 19:00:00+03', '2026-12-10 23:00:00+03') where id = pg_temp.tid('323');
select is(pg_temp.pl(15), '2/0', 'an agreed window that is still to come: going');
select pg_temp.plan_for(24, 'place', pg_temp.place(16), array[pg_temp.person('A'), pg_temp.person('B')], null);
select is(pg_temp.pl(16), 'none', 'a Plan with no date and no window: nothing says it is not past, so not counted');

-- 9. Only a decision that stands counts; and only "in", approved members of a normal Plan ---------------------
-- Reopened after the lock: the old result row is still there, but the Plan is voting again.
select pg_temp.plan_for(25, 'place', pg_temp.place(17), array[pg_temp.person('A'), pg_temp.person('B')]);
select is(pg_temp.pl(17), '2/0', 'a locked Plan: counted');
update public.plans set status = 'voting', decided_pitch_id = null where id = pg_temp.tid('325');
select is(pg_temp.pl(17), 'none', 'reopened (voting again, old result left behind): not counted');
-- Swapped to the runner-up (the organiser picks the other place after a tie): the result row is updated.
select pg_temp.plan_for(26, 'place', pg_temp.place(18), array[pg_temp.person('A'), pg_temp.person('B')]);
insert into public.pitches (id, plan_id, place_id) values (pg_temp.tid('426b'), pg_temp.tid('326'), pg_temp.place(19));
update public.plans set decided_pitch_id = pg_temp.tid('426b') where id = pg_temp.tid('326');
select is(pg_temp.pl(18), 'none', 'a stale result: the Plan has moved to another pitch, the old place is not counted');
select is(pg_temp.pl(19), 'none', 'and the new pitch has no result row yet: not counted either');
update public.plan_results set winning_pitch_id = pg_temp.tid('426b') where plan_id = pg_temp.tid('326');
select is(pg_temp.pl(19), '2/0', 'once the result names it, the new place is counted');
select is(pg_temp.pl(18), 'none', 'and the old one still is not');
-- A decision with no recorded result.
select pg_temp.plan_for(27, 'place', pg_temp.place(20), array[pg_temp.person('A'), pg_temp.person('B')]);
delete from public.plan_results where plan_id = pg_temp.tid('327');
select is(pg_temp.pl(20), 'none', 'a decided pitch with no plan_results row: not counted');
-- Status of the Plan, kind of Plan, state of the member, state of the pitch.
select pg_temp.plan_for(28, 'place', pg_temp.place(21), array[pg_temp.person('A'), pg_temp.person('B')], date '2026-12-10', 'booked');
select is(pg_temp.pl(21), '2/0', 'a booked Plan: counted');
update public.plans set status = 'cancelled' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'a cancelled Plan: not counted');
update public.plans set status = 'expired' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'an expired Plan: not counted');
update public.plans set status = 'happened' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'a Plan that happened: not counted');
select pg_temp.plan_for(29, 'place', pg_temp.place(22), array[pg_temp.person('A'), pg_temp.person('B')]);
update public.plans set kind = 'party' where id = pg_temp.tid('329');
select is(pg_temp.pl(22), 'none', 'a party (private guest list): never counted');
select pg_temp.plan_for(31, 'place', pg_temp.place(23), array[pg_temp.person('A'), pg_temp.person('B'), pg_temp.person('C')]);
update public.plan_members set state = 'maybe' where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who answered maybe: not going');
update public.plan_members set state = 'in', join_approved = false where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend whose join was not approved: not going');
update public.plan_members set state = 'out', join_approved = true where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who is out: not going');
update public.plan_members set state = 'invited' where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who is only invited: not going');
select pg_temp.plan_for(32, 'place', pg_temp.place(24), array[pg_temp.person('A'), pg_temp.person('B')]);
update public.pitches set status = 'withdrawn' where id = pg_temp.tid('432');
select is(pg_temp.pl(24), 'none', 'a withdrawn winning pitch: not counted');
-- A friend not in the decided Plan and a stranger in it.
select pg_temp.plan_for(33, 'place', pg_temp.place(25), array[pg_temp.person('A'), pg_temp.person('X')]);
select is(pg_temp.pl(25), 'none', 'a person the viewer does not follow, in the Plan: not a friend, not counted');
-- Items that are not live are not counted, however many friends saved them.
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(30));
select pg_temp.save_place(pg_temp.person('B'), pg_temp.place(30));
select is(pg_temp.pl(30), 'none', 'a place that is not live: nothing');

-- 10. The list: only ids we know, kinds we know, repeats once, in order -----------------------------------------
select is(
  (select jsonb_agg(jsonb_build_array(f.kind, f.going, f.saved) order by f.kind, f.id)::text
     from ranking.friend_counts(pg_temp.person('V'), jsonb_build_array(
       jsonb_build_object('kind', 'place', 'id', pg_temp.place(10)),
       jsonb_build_object('kind', 'place', 'id', pg_temp.place(10)),
       jsonb_build_object('kind', 'event', 'id', pg_temp.event(4)),
       jsonb_build_object('kind', 'person', 'id', pg_temp.person('A')),
       jsonb_build_object('kind', 'place', 'id', 'not-a-uuid'),
       jsonb_build_object('kind', 'place'),
       to_jsonb('place'::text), to_jsonb(7), 'null'::jsonb), pg_temp.asof()) f),
  '[["event", 2, 0], ["place", 2, 2]]',
  'junk entries are ignored, a repeated item comes back once, and the rows are in kind and ID order');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'),
  (select jsonb_agg(jsonb_build_object('kind', 'place', 'id', pg_temp.place(n))) from generate_series(1, 40) n), pg_temp.asof())) <= 40, true,
  'a long list answers');

-- 11. Counts only: no person ID, handle or name ----------------------------------------------------------------
select is(pg_get_function_result('ranking.friend_counts(uuid, jsonb, timestamptz)'::regprocedure),
  'TABLE(kind text, id uuid, going integer, saved integer)', 'the result columns are the item and two counts, nothing else');
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(to_jsonb(f)) k
            from ranking.friend_counts(pg_temp.person('V'), jsonb_build_array(jsonb_build_object('kind', 'place', 'id', pg_temp.place(10))), pg_temp.asof()) f) q),
  array['going', 'id', 'kind', 'saved'], 'a row has exactly four keys');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'),
    (select jsonb_agg(jsonb_build_object('kind', 'place', 'id', pg_temp.place(n))) from generate_series(1, 40) n), pg_temp.asof()) f
   where f.id in (select u.id from public.users u)), 0,
  'no returned ID is a person ID: every ID is an item the caller asked about');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'),
    (select jsonb_agg(jsonb_build_object('kind', 'place', 'id', pg_temp.place(n))) from generate_series(1, 40) n), pg_temp.asof()) f
   where f.id::text ~ '^00000000-0000-4000-9360-0000000001'), 0,
  'and none carries the invented people''s ID range');
select ok(not exists (select 1 from information_schema.columns c where c.table_schema = 'ranking'
                       and c.table_name in (select table_name from information_schema.tables where table_schema = 'ranking' and table_name ilike '%friend%')),
  'no new table holds friend facts');

-- 12. Rights: the service key only -------------------------------------------------------------------------------
select is((select p.prosecdef from pg_proc p where p.oid = 'ranking.friend_counts(uuid, jsonb, timestamptz)'::regprocedure), true, 'it runs as its owner');
select is((select p.proconfig from pg_proc p where p.oid = 'ranking.friend_counts(uuid, jsonb, timestamptz)'::regprocedure),
  array['search_path=""'], 'with an empty search path');
select ok(has_function_privilege('service_role', 'ranking.friend_counts(uuid, jsonb, timestamptz)', 'execute'), 'the service key may run it');
select ok(not has_function_privilege('anon', 'ranking.friend_counts(uuid, jsonb, timestamptz)', 'execute'), 'anon may not run it');
select ok(not has_function_privilege('authenticated', 'ranking.friend_counts(uuid, jsonb, timestamptz)', 'execute'), 'authenticated may not run it');
select ok(not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                       where p.oid = 'ranking.friend_counts(uuid, jsonb, timestamptz)'::regprocedure and a.grantee = 0),
  'and PUBLIC may not either');
create or replace function pg_temp.as_role(p_role text, p_sql text) returns text language plpgsql as $$
declare st text := 'ok';
begin
  execute 'set local role ' || quote_ident(p_role);
  begin execute p_sql; exception when others then st := sqlstate; end;
  execute 'reset role';
  return st;
end $$;
select is(pg_temp.as_role('anon', $$ select * from ranking.friend_counts('00000000-0000-4000-9360-000000000101', '[]'::jsonb, now()) $$), '42501', 'anon: permission denied');
select is(pg_temp.as_role('authenticated', $$ select * from ranking.friend_counts('00000000-0000-4000-9360-000000000101', '[]'::jsonb, now()) $$), '42501', 'authenticated: permission denied');
select is(pg_temp.as_role('service_role', $$ select * from ranking.friend_counts('00000000-0000-4000-9360-000000000101', '[]'::jsonb, now()) $$), 'ok', 'the service key: allowed');

-- 13. Deleting a friend's account removes their part of every count ------------------------------------------
select pg_temp.save_place(pg_temp.person(n), pg_temp.place(26)) from unnest(array['A', 'B', 'C']) n;
select pg_temp.plan_for(34, 'place', pg_temp.place(26), array[pg_temp.person('A'), pg_temp.person('B'), pg_temp.person('C')]);
select is(pg_temp.pl(26), '3/3', 'three friends going and saved');
delete from public.users where id = pg_temp.person('A');
select is(pg_temp.pl(26), '2/2', 'one friend''s account is deleted: their part is gone from both counts');
delete from public.users where id = pg_temp.person('B');
select is(pg_temp.pl(26), 'none', 'a second one is deleted: one friend is left, under the floor, so nothing');
select is((select count(*)::int from public.saves where user_id in (pg_temp.person('A'), pg_temp.person('B'))), 0, 'the deleted friends'' saves are gone with them');
select is((select count(*)::int from public.plan_members where user_id in (pg_temp.person('A'), pg_temp.person('B'))), 0, 'and their places in Plans');

select * from finish();
rollback;
