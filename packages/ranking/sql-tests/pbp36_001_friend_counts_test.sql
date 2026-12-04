-- pbp36: ranking.friend_counts(viewer, items, as_of): how many friends are going and saved, as bands.
-- One case per rule. Made-up city, people, places and events only ("Test ..."); everything is rolled back.
--
-- Every time in this file is relative to now(): the function does not trust as_of (it reads anything more than
-- 15 minutes from now() as now()), so a fixed date cannot be tested. The test city sits in a time zone where
-- the local time is about 12:00 when the file runs, so "today", "yesterday" and the 06:00 morning rule do not
-- depend on the hour the file is run.
--
-- A count is a band: a real count under 2 shows as 0, 2 to 4 as 2, 5 or more as 5. No number shows unless
-- the viewer has at least 5 countable friends who share that side and have activity of their own on it, a
-- follow counts only after 7 days (saved needs the follow back too), and 5 shows only from a pool of 10.
-- The open risk (round 2, major 2) is pinned by the "KNOWN LIMIT" cases; it is not closed.
--
-- People (invented): V is the viewer. A to E, G and F1 to F6 are friends of V (F1 to F6 only make the pool
-- big enough and never save or go anywhere). X follows nobody and nobody follows X.
-- Part 14 on uses W (a second viewer), R1 to R6 (W's friends) and S1 to S5 ("socks": accounts W controls).
begin;
select * from no_plan();

create or replace function pg_temp.tid(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9360-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.asof() returns timestamptz language sql stable as $$ select now() $$;
create or replace function pg_temp.person(name text) returns uuid language sql immutable as $$
  select pg_temp.tid(case name when 'V' then '101' when 'A' then '102' when 'B' then '103' when 'C' then '104'
    when 'D' then '105' when 'E' then '106' when 'G' then '107' when 'X' then '110'
    when 'F1' then '111' when 'F2' then '112' when 'F3' then '113' when 'F4' then '114' when 'F5' then '115' when 'F6' then '116'
    when 'W' then '120' when 'S1' then '121' when 'S2' then '122' when 'S3' then '123' when 'S4' then '124' when 'S5' then '125'
    when 'R1' then '131' when 'R2' then '132' when 'R3' then '133' when 'R4' then '134' when 'R5' then '135' when 'R6' then '136'
    when 'P' then '140' when 'M' then '141' when 'Z' then '142'
    else (case substr(name, 1, 1) when 'Q' then 150 when 'Y' then 170 when 'N' then 180 end + substr(name, 2)::int)::text end) $$;
create or replace function pg_temp.place(n int) returns uuid language sql immutable as $$ select pg_temp.tid((200 + n)::text) $$;
create or replace function pg_temp.event(n int) returns uuid language sql immutable as $$ select pg_temp.tid((500 + n)::text) $$;

-- "going/saved" for one item as the service key would hand it back, or 'none' when no row comes back.
create or replace function pg_temp.res(p_kind text, p_id uuid, p_as_of timestamptz default pg_temp.asof(),
                                       p_viewer uuid default pg_temp.person('V')) returns text language sql as $$
  select coalesce((select f.going || '/' || f.saved
                     from ranking.friend_counts(p_viewer, jsonb_build_array(jsonb_build_object('kind', p_kind, 'id', p_id)), p_as_of) f), 'none') $$;
create or replace function pg_temp.pl(n int) returns text language sql as $$ select pg_temp.res('place', pg_temp.place(n)) $$;
-- The same for the second viewer W.
create or replace function pg_temp.plw(n int) returns text language sql as $$ select pg_temp.res('place', pg_temp.place(n), pg_temp.asof(), pg_temp.person('W')) $$;

create or replace function pg_temp.setpriv(p_user uuid, p_key text, p_val text) returns void language sql as $$
  insert into public.user_profiles (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.user_profiles set privacy = privacy || jsonb_build_object(p_key, p_val) where user_id = p_user $$;
-- A follow is, by default, 10 days old: older than the 7 days a follow needs before it counts.
create or replace function pg_temp.follow(p_a uuid, p_b uuid, p_age interval default interval '10 days') returns void language sql as $$
  insert into public.follows (follower_id, followed_id, created_at) values (p_a, p_b, now() - p_age) on conflict do nothing $$;
create or replace function pg_temp.unfollow(p_a uuid, p_b uuid) returns void language sql as $$
  delete from public.follows where follower_id = p_a and followed_id = p_b $$;
create or replace function pg_temp.age_follow(p_a uuid, p_b uuid, p_age interval) returns void language sql as $$
  update public.follows set created_at = now() - p_age where follower_id = p_a and followed_id = p_b $$;
create or replace function pg_temp.save_place(p_user uuid, p_place uuid) returns void language sql as $$
  insert into public.saves (user_id, place_id) values (p_user, p_place) $$;
-- Friends of the list below save one place each: save_many(place 31, array['A','B']).
create or replace function pg_temp.save_many(p_place int, p_names text[]) returns void language sql as $$
  select pg_temp.save_place(pg_temp.person(n), pg_temp.place(p_place)) from unnest(p_names) n $$;
-- The local calendar date in the test city (city 1 unless another is given), plus a number of days.
create or replace function pg_temp.today(p_city uuid default pg_temp.tid('1'), p_plus int default 0) returns date language sql stable as $$
  select (now() at time zone (select c.time_zone from public.cities c where c.id = p_city))::date + p_plus $$;
-- The Etc/GMT zone in which it is p_hour o'clock (local hour) right now.
create or replace function pg_temp.zone_for(p_hour int) returns text language plpgsql stable as $$
declare off int := ((p_hour - extract(hour from now() at time zone 'UTC')::int) % 24 + 24) % 24;
begin
  if off > 14 then off := off - 24; end if;
  return case when off = 0 then 'Etc/GMT' when off > 0 then 'Etc/GMT-' || off else 'Etc/GMT+' || (-off) end;
end $$;

-- A decided Plan: members "in", a winning pitch for the item, a result row, and the plan locked on it.
-- p_date null means no date. The Plan is dated today (in its city) unless a date is given.
create or replace function pg_temp.plan_for(n int, p_kind text, p_target uuid, p_members uuid[],
                                            p_date date default pg_temp.today(), p_status text default 'locked',
                                            p_city uuid default pg_temp.tid('1')) returns uuid
language plpgsql as $$
declare pl uuid := pg_temp.tid((300 + n)::text); pt uuid := pg_temp.tid((400 + n)::text);
begin
  insert into public.plans (id, organiser_id, title, status, plan_date, city_id)
  values (pl, null, 'Test plan ' || n, 'voting', p_date, p_city);
  insert into public.pitches (id, plan_id, place_id, event_id)
  values (pt, pl, case when p_kind = 'place' then p_target end, case when p_kind = 'event' then p_target end);
  insert into public.plan_members (plan_id, user_id, role, state) select pl, m, 'member', 'in' from unnest(p_members) m;
  insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version)
  values (pl, pt, 'organiser', 'test', 'test');
  update public.plans set status = p_status, decided_pitch_id = pt where id = pl;
  return pl;
end $$;
-- Names to member ids.
create or replace function pg_temp.ids(p_names text[]) returns uuid[] language sql stable as $$
  select array_agg(pg_temp.person(n)) from unnest(p_names) n $$;

-- Setup ------------------------------------------------------------------------------------------------
-- City 1: local time about 12:00 now. City 2: about 03:00. City 3: about 07:00.
insert into public.cities (id, slug, name, country, time_zone, currency) values
  (pg_temp.tid('1'), 'pbp36-test', 'Test Friend Counts City', 'KE', pg_temp.zone_for(12), 'KES'),
  (pg_temp.tid('2'), 'pbp36-test-night', 'Test Friend Counts Night City', 'KE', pg_temp.zone_for(3), 'KES'),
  (pg_temp.tid('3'), 'pbp36-test-morning', 'Test Friend Counts Morning City', 'KE', pg_temp.zone_for(7), 'KES');
insert into auth.users (id, email)
select pg_temp.person(n), 'pbp36-' || lower(n) || '@example.test'
  from unnest(array['V', 'A', 'B', 'C', 'D', 'E', 'G', 'X', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6',
                    'W', 'S1', 'S2', 'S3', 'S4', 'S5', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6',
                    'P', 'M', 'Z', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10', 'Q11', 'Q12',
                    'Y1', 'Y2', 'Y3', 'Y4', 'N1', 'N2', 'N3', 'N4', 'N5']) n;
insert into public.users (id, handle, first_name, city_id)
select pg_temp.person(n), 'pbp36_' || lower(n), 'Test ' || n, pg_temp.tid('1')
  from unnest(array['V', 'A', 'B', 'C', 'D', 'E', 'G', 'X', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6',
                    'W', 'S1', 'S2', 'S3', 'S4', 'S5', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6',
                    'P', 'M', 'Z', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10', 'Q11', 'Q12',
                    'Y1', 'Y2', 'Y3', 'Y4', 'N1', 'N2', 'N3', 'N4', 'N5']) n;
-- V and each of A to G and F1 to F6 follow each other, since 10 days. Nobody has a profile row yet (the default is "friends").
select pg_temp.follow(pg_temp.person('V'), pg_temp.person(n)) from unnest(array['A', 'B', 'C', 'D', 'E', 'G', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6']) n;
select pg_temp.follow(pg_temp.person(n), pg_temp.person('V')) from unnest(array['A', 'B', 'C', 'D', 'E', 'G', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6']) n;

insert into public.places (id, name, category, location, listing_status, source_ids, city_id)
select pg_temp.place(n), 'Test Place ' || n, 'food',
       extensions.st_setsrid(extensions.st_makepoint(36.80 + n * 0.001, -1.26), 4326)::extensions.geography, 'live', '{}', pg_temp.tid('1')
  from generate_series(1, 100) n;
update public.places set listing_status = 'hidden' where id = pg_temp.place(30);
insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status, city_id, first_seen) values
  (pg_temp.event(1), pg_temp.place(1), 'Test Event 1', 'nightlife', now() + interval '2 hours', now() + interval '5 hours', 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(2), pg_temp.place(1), 'Test Event 2 (saves)', 'nightlife', now() + interval '2 days', now() + interval '2 days 3 hours', 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(3), pg_temp.place(1), 'Test Event 3 (ended)', 'nightlife', now() - interval '6 hours', now() - interval '3 hours', 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(4), pg_temp.place(1), 'Test Event 4 (tomorrow)', 'nightlife', now() + interval '1 day', now() + interval '1 day 3 hours', 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(5), pg_temp.place(1), 'Test Event 5 (cancelled)', 'nightlife', now() + interval '1 day', now() + interval '1 day 3 hours', 'cancelled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(6), pg_temp.place(1), 'Test Event 6 (no end, 5h ago)', 'nightlife', now() - interval '5 hours', null, 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(7), pg_temp.place(1), 'Test Event 7 (no end, 7h ago)', 'nightlife', now() - interval '7 hours', null, 'scheduled', 'live', pg_temp.tid('1'), current_date - 9),
  (pg_temp.event(8), pg_temp.place(1), 'Test Event 8 (hidden)', 'nightlife', now() + interval '1 day', now() + interval '1 day 3 hours', 'scheduled', 'hidden', pg_temp.tid('1'), current_date - 9);

-- Own activity: a friend only makes up a pool when they have activity of their own on that side. So that the
-- twelve friends of V make a pool of twelve from the start, each has one item save (place 90) and a seat
-- in one decided Plan (place 89). Neither place is asked about by the cases below, except the whole-list ones.
select pg_temp.save_many(90, array['A', 'B', 'C', 'D', 'E', 'G', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6']);
select pg_temp.plan_for(90, 'place', pg_temp.place(89), pg_temp.ids(array['A', 'B', 'C', 'D', 'E', 'G', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6']));

-- Consent answers carry the time of the insert; in one transaction that is one moment. Switch the clock
-- trigger off for this file (rolled back at the end) so each answer can have its own time.
alter table public.consents disable trigger consents_times;
create or replace function pg_temp.answer(p_user uuid, p_granted boolean, p_at timestamptz) returns void language sql as $$
  insert into public.consents (user_id, type, granted, wording_version, surface, at, created_at)
  values (p_user, 'personalisation', p_granted, 'test-1', 'test', p_at, p_at) $$;

-- 1. Consent: off, never answered, and after a withdrawal: no row ---------------------------------------
select pg_temp.save_many(1, array['A', 'B']);
select is(pg_temp.pl(1), 'none', 'consent never answered: no row comes back');
select pg_temp.answer(pg_temp.person('V'), false, now() - interval '4 days');
select is(pg_temp.pl(1), 'none', 'consent answered no: no row comes back');
select pg_temp.answer(pg_temp.person('V'), true, now() - interval '3 days');
select is(pg_temp.pl(1), '0/2', 'consent answered yes: two friends saved it');
select pg_temp.answer(pg_temp.person('V'), false, now() - interval '2 days');
select is(pg_temp.pl(1), 'none', 'after a withdrawal (the latest answer is no): no row comes back');
select pg_temp.answer(pg_temp.person('V'), true, now() - interval '1 day');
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
update public.users set status = 'active', deleted_at = now() + interval '1 day' where id = pg_temp.person('V');
select is(pg_temp.pl(1), 'none', 'a viewer with a deletion date set: nothing');
update public.users set deleted_at = null, kind = 'guest' where id = pg_temp.person('V');
select is(pg_temp.pl(1), 'none', 'a guest viewer: nothing');
update public.users set kind = 'member' where id = pg_temp.person('V');
select is(pg_temp.pl(1), '0/2', 'and back to normal when active again');

-- 2. Sharing: saved follows the friend's `visits` setting ---------------------------------------------
-- Five friends saved place 2: the top band (5). Losing one of them drops it to the band 2 (at least 2).
select pg_temp.save_many(2, array['A', 'B', 'C', 'D', 'E']);
select is(pg_temp.pl(2), '0/5', 'saved: five friends, all on the default setting (friends), following each other: band 5');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'everyone');
select is(pg_temp.pl(2), '0/5', 'saved: a friend who shares with everyone is counted');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/2', 'saved: everyone, but they do not follow back: NOT counted (saved needs a mutual follow, four left: band 2)');
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'friends');
select is(pg_temp.pl(2), '0/2', 'saved: friends only, the viewer follows them but they do not follow back: not counted (four left: band 2)');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/5', 'saved: friends only, following each other: counted');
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
select is(pg_temp.pl(2), '0/5', 'saved: no profile row means the default (friends): counted when following each other');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(2), '0/2', 'saved: no profile row and the friend does not follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
-- The `plans` setting does not decide what is counted as saved.
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'only_me');
select is(pg_temp.pl(2), '0/5', 'saved ignores the plans setting (only the visits setting decides)');
select pg_temp.setpriv(pg_temp.person('B'), 'visits', 'only_me');
select pg_temp.setpriv(pg_temp.person('C'), 'visits', 'only_me');
select is(pg_temp.pl(2), '0/2', 'saved: two friends do not share, three do: band 2');
select pg_temp.setpriv(pg_temp.person('D'), 'visits', 'only_me');
select pg_temp.setpriv(pg_temp.person('E'), 'visits', 'only_me');
select is(pg_temp.pl(2), 'none', 'saved: four friends do not share, one does: one is under the floor, so nothing');
delete from public.user_profiles where user_id in (select pg_temp.person(n) from unnest(array['A', 'B', 'C', 'D', 'E']) n);

-- 3. Sharing: going follows the friend's `plans` setting ----------------------------------------------
select pg_temp.plan_for(3, 'place', pg_temp.place(3), pg_temp.ids(array['A', 'B', 'C', 'D', 'E']));
select is(pg_temp.pl(3), '5/0', 'going: five friends in on a decided Plan: band 5');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'everyone');
select is(pg_temp.pl(3), '5/0', 'going: a friend who shares plans with everyone is counted');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '5/0', 'going: everyone, followed one way: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'friends');
select is(pg_temp.pl(3), '2/0', 'going: friends only, no follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '5/0', 'going: friends only, following each other: counted');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'only_me');
select is(pg_temp.pl(3), '2/0', 'going: only_me: not counted, not even as a number');
select throws_ok($$ update public.user_profiles set privacy = privacy || '{"plans":"strangers"}' where user_id = '00000000-0000-4000-9360-000000000102' $$,
  '23514', null, 'going: a setting we do not know cannot be stored');
select pg_temp.setpriv(pg_temp.person('A'), 'plans', 'everyone');
select pg_temp.unfollow(pg_temp.person('V'), pg_temp.person('A'));
select is(pg_temp.pl(3), '2/0', 'going: the viewer does not follow them: not a friend, even on everyone');
select pg_temp.follow(pg_temp.person('V'), pg_temp.person('A'));
delete from public.user_profiles where user_id = pg_temp.person('A');
select is(pg_temp.pl(3), '5/0', 'going: no profile row means the default (friends): counted when following each other');
select pg_temp.unfollow(pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(3), '2/0', 'going: no profile row and no follow back: not counted');
select pg_temp.follow(pg_temp.person('A'), pg_temp.person('V'));
select pg_temp.setpriv(pg_temp.person('A'), 'visits', 'only_me');
select is(pg_temp.pl(3), '5/0', 'going ignores the visits setting (only the plans setting decides)');
delete from public.user_profiles where user_id = pg_temp.person('A');

-- 4. Blocked, suspended, deletion-pending, guests and the viewer themself -----------------------------
-- Item 4 is saved by A to E and has a decided Plan with A to E: counts must move together.
select pg_temp.save_many(4, array['A', 'B', 'C', 'D', 'E']);
select pg_temp.plan_for(4, 'place', pg_temp.place(4), pg_temp.ids(array['A', 'B', 'C', 'D', 'E']));
select is(pg_temp.pl(4), '5/5', 'five friends going and saved');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('V'), pg_temp.person('A'));
select is(pg_temp.pl(4), '2/2', 'the viewer blocked a friend: not counted');
delete from public.blocks;
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('A'), pg_temp.person('V'));
select is(pg_temp.pl(4), '2/2', 'a friend blocked the viewer: not counted');
delete from public.blocks;
select is(pg_temp.pl(4), '5/5', 'blocks lifted: counted again');
update public.users set status = 'suspended' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '2/2', 'a suspended friend: not counted');
update public.users set status = 'deletion_pending' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '2/2', 'a friend whose account is being deleted: not counted');
update public.users set status = 'active', deleted_at = now() + interval '1 day' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '2/2', 'a friend with a deletion date set (still marked active): not counted');
update public.users set deleted_at = null where id = pg_temp.person('B');
update public.users set kind = 'guest' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '2/2', 'a guest account: not counted');
update public.users set kind = 'member' where id = pg_temp.person('B');
select is(pg_temp.pl(4), '5/5', 'all five counted again once the accounts are normal');
-- The viewer themself: they saved it and are in the Plan, but are never counted. Four friends and the viewer
-- would be five if the viewer were counted: it must show 2, not 5.
select pg_temp.save_place(pg_temp.person('V'), pg_temp.place(6));
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(6));
select pg_temp.plan_for(6, 'place', pg_temp.place(6), pg_temp.ids(array['V', 'A']));
select is(pg_temp.pl(6), 'none', 'the viewer and one friend: the viewer is not counted, so one is under the floor');
select pg_temp.save_many(6, array['B', 'C', 'D']);
insert into public.plan_members (plan_id, user_id, role, state)
select pg_temp.tid('306'), pg_temp.person(n), 'member', 'in' from unnest(array['B', 'C', 'D']) n;
select is(pg_temp.pl(6), '2/2', 'with three more friends it is four, not five: the viewer is never in the count');
-- A person who follows nobody and whom nobody follows sees nothing, even when they have consent.
select pg_temp.answer(pg_temp.person('X'), true, now() - interval '2 days');
select is(pg_temp.res('place', pg_temp.place(4), pg_temp.asof(), pg_temp.person('X')), 'none', 'a viewer with no friends gets nothing');
-- A person who follows the viewer but is followed back by nobody is not a friend of anyone else: friends are the people one follows.
select pg_temp.follow(pg_temp.person('X'), pg_temp.person('V'));
select pg_temp.answer(pg_temp.person('X'), true, now() - interval '1 day');
select is(pg_temp.res('place', pg_temp.place(4), pg_temp.asof(), pg_temp.person('X')), 'none', 'following the viewer does not make the viewer''s friends X''s friends');

-- 5. Bands: a real count under 2 gives 0, 2 to 4 gives 2, 5 or more gives 5 ---------------------------------
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(7));
select pg_temp.plan_for(7, 'place', pg_temp.place(7), pg_temp.ids(array['A']));
select is(pg_temp.pl(7), 'none', 'one friend saved and one friend going: nothing');
select pg_temp.save_many(8, array['A', 'B']);
select pg_temp.plan_for(8, 'place', pg_temp.place(8), pg_temp.ids(array['A']));
select is(pg_temp.pl(8), '0/2', 'two saved, one going: saved 2, going 0 (each on its own)');
select pg_temp.save_place(pg_temp.person('A'), pg_temp.place(9));
select pg_temp.plan_for(9, 'place', pg_temp.place(9), pg_temp.ids(array['A', 'B']));
select is(pg_temp.pl(9), '2/0', 'two going, one saved: going 2, saved 0');
select pg_temp.save_many(10, array['A', 'B']);
select pg_temp.plan_for(10, 'place', pg_temp.place(10), pg_temp.ids(array['A', 'B']));
select is(pg_temp.pl(10), '2/2', 'two going and two saved: both 2');
select is(pg_temp.pl(5), 'none', 'an item nobody saved and nobody is going to: no row');
-- Real counts 1, 2, 4, 5 and 7 (places 31 to 35 saved, 41 to 45 going) give 0, 2, 2, 5 and 5.
select pg_temp.save_many(31, array['A']);
select pg_temp.save_many(32, array['A', 'B']);
select pg_temp.save_many(33, array['A', 'B', 'C', 'D']);
select pg_temp.save_many(34, array['A', 'B', 'C', 'D', 'E']);
select pg_temp.save_many(35, array['A', 'B', 'C', 'D', 'E', 'G', 'F1']);
select is(pg_temp.pl(31), 'none', 'band: one friend saved: 0 (no row)');
select is(pg_temp.pl(32), '0/2', 'band: two friends saved: 2');
select is(pg_temp.pl(33), '0/2', 'band: four friends saved: 2, not 4');
select is(pg_temp.pl(34), '0/5', 'band: five friends saved: 5');
select is(pg_temp.pl(35), '0/5', 'band: seven friends saved: 5, not 7');
select pg_temp.plan_for(41, 'place', pg_temp.place(41), pg_temp.ids(array['A']));
select pg_temp.plan_for(42, 'place', pg_temp.place(42), pg_temp.ids(array['A', 'B']));
select pg_temp.plan_for(43, 'place', pg_temp.place(43), pg_temp.ids(array['A', 'B', 'C', 'D']));
select pg_temp.plan_for(44, 'place', pg_temp.place(44), pg_temp.ids(array['A', 'B', 'C', 'D', 'E']));
select pg_temp.plan_for(45, 'place', pg_temp.place(45), pg_temp.ids(array['A', 'B', 'C', 'D', 'E', 'G', 'F1']));
select is(pg_temp.pl(41), 'none', 'band: one friend going: 0 (no row)');
select is(pg_temp.pl(42), '2/0', 'band: two friends going: 2');
select is(pg_temp.pl(43), '2/0', 'band: four friends going: 2, not 4');
select is(pg_temp.pl(44), '5/0', 'band: five friends going: 5');
select is(pg_temp.pl(45), '5/0', 'band: seven friends going: 5, not 7');
select is((select count(*)::int from ranking.friend_counts(pg_temp.person('V'),
             (select jsonb_agg(jsonb_build_object('kind', 'place', 'id', pg_temp.place(n))) from generate_series(1, 90) n), pg_temp.asof()) f
           where f.going not in (0, 2, 5) or f.saved not in (0, 2, 5)), 0,
  'across the whole list, no side is ever anything but 0, 2 or 5');

-- 6. One friend counts once per item ----------------------------------------------------------------------
-- A is in two decided Plans for the same place. Four people (A to D) are 4: band 2. Counted twice, A would
-- make it five: band 5.
select pg_temp.plan_for(11, 'place', pg_temp.place(11), pg_temp.ids(array['A', 'B', 'C', 'D']));
select pg_temp.plan_for(12, 'place', pg_temp.place(11), pg_temp.ids(array['A']));
select is(pg_temp.pl(11), '2/0', 'two plans for the same place: a friend counts once (four people, not five)');
-- One friend in two Plans for the same event is still one.
select pg_temp.plan_for(13, 'event', pg_temp.event(1), pg_temp.ids(array['A', 'B', 'C']));
select pg_temp.plan_for(14, 'event', pg_temp.event(1), pg_temp.ids(array['A', 'D']));
select is(pg_temp.res('event', pg_temp.event(1)), '2/0', 'four different friends over two plans for the event: 4, band 2 (A is not counted twice)');

-- 7. Saves: a collection save is not an item save ----------------------------------------------------------
insert into public.collections (id, owner_id, title) values (pg_temp.tid('601'), pg_temp.person('C'), 'Test list');
insert into public.collection_items (collection_id, place_id, note) values (pg_temp.tid('601'), pg_temp.place(12), 'Test note');
insert into public.saves (user_id, collection_id) values (pg_temp.person('A'), pg_temp.tid('601')), (pg_temp.person('B'), pg_temp.tid('601'));
select is(pg_temp.pl(12), 'none', 'two friends saved a list that holds the place: that is not a save of the place');
select pg_temp.save_many(12, array['A', 'B']);
select is(pg_temp.pl(12), '0/2', 'and a save of the place itself (even into a folder) counts');
-- Events can be saved too.
insert into public.saves (user_id, event_id) values (pg_temp.person('A'), pg_temp.event(2)), (pg_temp.person('B'), pg_temp.event(2));
select is(pg_temp.res('event', pg_temp.event(2)), '0/2', 'saved events are counted under kind event');
select is(pg_temp.res('place', pg_temp.event(2)), 'none', 'an event ID asked as a place is nothing (kind and ID go together)');

-- 8. Past events and past Plans do not count as going -------------------------------------------------------
-- Events: ends_at, or six hours after the start when no end is known.
select pg_temp.plan_for(15, 'event', pg_temp.event(3), pg_temp.ids(array['A', 'B']));
select is(pg_temp.res('event', pg_temp.event(3)), 'none', 'an event that ended three hours ago: not going');
select pg_temp.plan_for(16, 'event', pg_temp.event(4), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('1'), 1));
select is(pg_temp.res('event', pg_temp.event(4)), '2/0', 'an event tomorrow: going');
select pg_temp.plan_for(17, 'event', pg_temp.event(5), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('1'), 1));
select is(pg_temp.res('event', pg_temp.event(5)), 'none', 'a cancelled event: not going');
select pg_temp.plan_for(18, 'event', pg_temp.event(6), pg_temp.ids(array['A', 'B']));
select is(pg_temp.res('event', pg_temp.event(6)), '2/0', 'no end time, started five hours ago: still within six hours, going');
select pg_temp.plan_for(19, 'event', pg_temp.event(7), pg_temp.ids(array['A', 'B']));
select is(pg_temp.res('event', pg_temp.event(7)), 'none', 'no end time, started seven hours ago: past');
select pg_temp.plan_for(20, 'event', pg_temp.event(8), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('1'), 1));
select is(pg_temp.res('event', pg_temp.event(8)), 'none', 'an event that is not live: not counted');
-- A past Plan for a place: its date in the Plan's city, until 06:00 the next morning. City 1 is at about 12:00.
select pg_temp.plan_for(21, 'place', pg_temp.place(13), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('1'), -1));
select is(pg_temp.pl(13), 'none', 'a Plan dated yesterday (city at about 12:00): past');
select pg_temp.plan_for(22, 'place', pg_temp.place(14), pg_temp.ids(array['A', 'B']));
select is(pg_temp.pl(14), '2/0', 'a Plan dated today: going');
-- City 2 is at about 03:00 and city 3 at about 07:00: the same Plan dated yesterday.
select pg_temp.plan_for(35, 'place', pg_temp.place(27), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('2'), -1), 'locked', pg_temp.tid('2'));
select is(pg_temp.pl(27), '2/0', 'a Plan dated yesterday, city at about 03:00 the next morning: the night is still on');
select pg_temp.plan_for(36, 'place', pg_temp.place(28), pg_temp.ids(array['A', 'B']), pg_temp.today(pg_temp.tid('3'), -1), 'locked', pg_temp.tid('3'));
select is(pg_temp.pl(28), 'none', 'a Plan dated yesterday, city at about 07:00 the next morning: past');
-- An agreed window decides over the date.
select pg_temp.plan_for(23, 'place', pg_temp.place(15), pg_temp.ids(array['A', 'B']), null);
update public.plans set agreed_window = tstzrange(now() - interval '6 hours', now() - interval '2 hours') where id = pg_temp.tid('323');
select is(pg_temp.pl(15), 'none', 'an agreed window that ended two hours ago: past');
update public.plans set agreed_window = tstzrange(now() + interval '1 hour', now() + interval '5 hours') where id = pg_temp.tid('323');
select is(pg_temp.pl(15), '2/0', 'an agreed window that is still to come: going');
select pg_temp.plan_for(24, 'place', pg_temp.place(16), pg_temp.ids(array['A', 'B']), null);
select is(pg_temp.pl(16), 'none', 'a Plan with no date and no window: nothing says it is not past, so not counted');

-- 9. Only a decision that stands counts; and only "in", approved members of a normal Plan ---------------------
-- Reopened after the lock: the old result row is still there, but the Plan is voting again.
select pg_temp.plan_for(25, 'place', pg_temp.place(17), pg_temp.ids(array['A', 'B']));
select is(pg_temp.pl(17), '2/0', 'a locked Plan: counted');
update public.plans set status = 'voting', decided_pitch_id = null where id = pg_temp.tid('325');
select is(pg_temp.pl(17), 'none', 'reopened (voting again, old result left behind): not counted');
-- Swapped to the runner-up (the organiser picks the other place after a tie): the result row is updated.
select pg_temp.plan_for(26, 'place', pg_temp.place(18), pg_temp.ids(array['A', 'B']));
insert into public.pitches (id, plan_id, place_id) values (pg_temp.tid('426b'), pg_temp.tid('326'), pg_temp.place(19));
update public.plans set decided_pitch_id = pg_temp.tid('426b') where id = pg_temp.tid('326');
select is(pg_temp.pl(18), 'none', 'a stale result: the Plan has moved to another pitch, the old place is not counted');
select is(pg_temp.pl(19), 'none', 'and the new pitch has no result row yet: not counted either');
update public.plan_results set winning_pitch_id = pg_temp.tid('426b') where plan_id = pg_temp.tid('326');
select is(pg_temp.pl(19), '2/0', 'once the result names it, the new place is counted');
select is(pg_temp.pl(18), 'none', 'and the old one still is not');
-- A decision with no recorded result.
select pg_temp.plan_for(27, 'place', pg_temp.place(20), pg_temp.ids(array['A', 'B']));
delete from public.plan_results where plan_id = pg_temp.tid('327');
select is(pg_temp.pl(20), 'none', 'a decided pitch with no plan_results row: not counted');
-- Status of the Plan, kind of Plan, state of the member, state of the pitch.
select pg_temp.plan_for(28, 'place', pg_temp.place(21), pg_temp.ids(array['A', 'B']), pg_temp.today(), 'booked');
select is(pg_temp.pl(21), '2/0', 'a booked Plan: counted');
update public.plans set status = 'cancelled' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'a cancelled Plan: not counted');
update public.plans set status = 'expired' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'an expired Plan: not counted');
update public.plans set status = 'happened' where id = pg_temp.tid('328');
select is(pg_temp.pl(21), 'none', 'a Plan that happened: not counted');
select pg_temp.plan_for(29, 'place', pg_temp.place(22), pg_temp.ids(array['A', 'B']));
update public.plans set kind = 'party' where id = pg_temp.tid('329');
select is(pg_temp.pl(22), 'none', 'a party (private guest list): never counted');
select pg_temp.plan_for(31, 'place', pg_temp.place(23), pg_temp.ids(array['A', 'B', 'C']));
update public.plan_members set state = 'maybe' where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who answered maybe: not going');
update public.plan_members set state = 'in', join_approved = false where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend whose join was not approved: not going');
update public.plan_members set state = 'out', join_approved = true where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who is out: not going');
update public.plan_members set state = 'invited' where plan_id = pg_temp.tid('331') and user_id = pg_temp.person('C');
select is(pg_temp.pl(23), '2/0', 'a friend who is only invited: not going');
select pg_temp.plan_for(32, 'place', pg_temp.place(24), pg_temp.ids(array['A', 'B']));
update public.pitches set status = 'withdrawn' where id = pg_temp.tid('432');
select is(pg_temp.pl(24), 'none', 'a withdrawn winning pitch: not counted');
-- A friend not in the decided Plan and a stranger in it.
select pg_temp.plan_for(33, 'place', pg_temp.place(25), pg_temp.ids(array['A', 'X']));
select is(pg_temp.pl(25), 'none', 'a person the viewer does not follow, in the Plan: not a friend, not counted');
-- Items that are not live are not counted, however many friends saved them.
select pg_temp.save_many(30, array['A', 'B']);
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
-- F1 to F6 are friends of V who have done nothing until now (they only make the pool); F1 to F5 are used here.
select pg_temp.save_many(26, array['F1', 'F2', 'F3', 'F4', 'F5']);
select pg_temp.plan_for(34, 'place', pg_temp.place(26), pg_temp.ids(array['F1', 'F2', 'F3', 'F4', 'F5']));
select is(pg_temp.pl(26), '5/5', 'five friends going and saved');
delete from public.users where id = pg_temp.person('F1');
select is(pg_temp.pl(26), '2/2', 'one friend''s account is deleted: their part is gone from both counts (four left: band 2)');
delete from public.users where id in (pg_temp.person('F2'), pg_temp.person('F3'), pg_temp.person('F4'));
select is(pg_temp.pl(26), 'none', 'three more are deleted: one friend is left, under the floor, so nothing');
select is((select count(*)::int from public.saves where user_id in (select pg_temp.person(n) from unnest(array['F1', 'F2', 'F3', 'F4']) n)), 0, 'the deleted friends'' saves are gone with them');
select is((select count(*)::int from public.plan_members where user_id in (select pg_temp.person(n) from unnest(array['F1', 'F2', 'F3', 'F4']) n)), 0, 'and their places in Plans');
select is(pg_temp.pl(35), '0/2', 'the viewer still has enough friends who share (A to E, G, F5 and F6: eight), so counts still show, but under 10 the top band is capped at 2');

-- From here on W is the viewer. W has consent. W's friends follow W and are followed by W, since 10 days,
-- and share the default (friends).
select pg_temp.answer(pg_temp.person('W'), true, now() - interval '1 day');
-- R5, R6 and the accounts S2 to S5 have activity of their own on both sides (so they can make up a pool);
-- R1 to R4 get theirs in the cases below.
select pg_temp.save_many(87, array['R5', 'R6', 'S2', 'S3', 'S4', 'S5']);
select pg_temp.plan_for(87, 'place', pg_temp.place(88), pg_temp.ids(array['R5', 'R6', 'S2', 'S3', 'S4', 'S5']));

-- 14. The pool floor: no number until 5 countable friends share that side, each side on its own ---------------
select pg_temp.follow(pg_temp.person('W'), pg_temp.person(n)) from unnest(array['R1', 'R2', 'R3', 'R4']) n;
select pg_temp.follow(pg_temp.person(n), pg_temp.person('W')) from unnest(array['R1', 'R2', 'R3', 'R4']) n;
select pg_temp.save_many(50, array['R1', 'R2', 'R3', 'R4']);
select pg_temp.plan_for(50, 'place', pg_temp.place(51), pg_temp.ids(array['R1', 'R2', 'R3', 'R4']));
select is(pg_temp.plw(50), 'none', 'pool: four friends share, all four saved it: no count shows (under 5 friends)');
select is(pg_temp.plw(51), 'none', 'pool: four friends share, all four are going: no count shows');
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('R5'));
select pg_temp.follow(pg_temp.person('R5'), pg_temp.person('W'));
select is(pg_temp.plw(50), '0/2', 'pool: a fifth friend who shares: the saved count shows (four saved: band 2)');
select is(pg_temp.plw(51), '2/0', 'pool: and the going count shows');
-- Each side on its own: the fifth friend shares visits but not plans, then plans but not visits.
select pg_temp.setpriv(pg_temp.person('R5'), 'plans', 'only_me');
select is(pg_temp.plw(50), '0/2', 'pool, saved side: five friends share visits: still shows');
select is(pg_temp.plw(51), 'none', 'pool, going side: only four share plans: no going count');
select pg_temp.setpriv(pg_temp.person('R5'), 'plans', 'friends');
select pg_temp.setpriv(pg_temp.person('R5'), 'visits', 'only_me');
select is(pg_temp.plw(50), 'none', 'pool, saved side: only four share visits: no saved count');
select is(pg_temp.plw(51), '2/0', 'pool, going side: five friends share plans: shows');
delete from public.user_profiles where user_id = pg_temp.person('R5');

-- 15. Follow age: a follow younger than 7 days counts for nothing, in either needed direction ------------------
-- W's fifth friend R5 is followed for 6 days: not countable, so the pool is 4 and nothing shows.
select pg_temp.age_follow(pg_temp.person('W'), pg_temp.person('R5'), interval '6 days');
select is(pg_temp.plw(50), 'none', 'follow age: W has followed the fifth friend for 6 days: not counted in the pool');
select pg_temp.age_follow(pg_temp.person('W'), pg_temp.person('R5'), interval '7 days');
select is(pg_temp.plw(50), '0/2', 'follow age: exactly 7 days old: counted');
-- The friends setting needs the follow back to be that old too.
select pg_temp.age_follow(pg_temp.person('R5'), pg_temp.person('W'), interval '6 days');
select is(pg_temp.plw(50), 'none', 'follow age: friends setting, the follow back is 6 days old: not counted');
select pg_temp.setpriv(pg_temp.person('R5'), 'visits', 'everyone');
select pg_temp.setpriv(pg_temp.person('R5'), 'plans', 'everyone');
select is(pg_temp.plw(51), '2/0', 'follow age: going, setting everyone needs no follow back, so a young follow back does not matter');
select is(pg_temp.plw(50), 'none', 'follow age: saved needs the follow back to be 7 days old even under everyone: not counted, the pool is four');
delete from public.user_profiles where user_id = pg_temp.person('R5');
select pg_temp.age_follow(pg_temp.person('R5'), pg_temp.person('W'), interval '10 days');
-- A friend whose own follow is young is not counted in the item either (viewer V, friends A and B are gone: use E, G).
select pg_temp.save_many(60, array['E', 'G']);
select is(pg_temp.pl(60), '0/2', 'follow age: two friends saved it');
select pg_temp.age_follow(pg_temp.person('V'), pg_temp.person('E'), interval '1 day');
select is(pg_temp.pl(60), 'none', 'follow age: the viewer followed one of them yesterday: not counted, one left');
select pg_temp.age_follow(pg_temp.person('V'), pg_temp.person('E'), interval '10 days');
select pg_temp.age_follow(pg_temp.person('G'), pg_temp.person('V'), interval '2 days');
select is(pg_temp.pl(60), 'none', 'follow age: a friends-only friend followed back two days ago: not counted');
select pg_temp.age_follow(pg_temp.person('G'), pg_temp.person('V'), interval '10 days');
select is(pg_temp.pl(60), '0/2', 'and both counted again when the follows are old enough');

-- 16. A past, far-future or -infinity as_of gives the answer for now(); null is refused ----------------------------
select is(pg_temp.res('place', pg_temp.place(13), now() - interval '20 hours'), 'none', 'as_of: a past evening: the Plan dated yesterday still shows nothing');
select is(pg_temp.res('place', pg_temp.place(13), '-infinity'), 'none', 'as_of: -infinity: still nothing for a finished night');
select is(pg_temp.res('event', pg_temp.event(3), now() - interval '4 hours'), 'none', 'as_of: before the event ended: the finished event is not brought back');
select is(pg_temp.res('event', pg_temp.event(3), '-infinity'), 'none', 'as_of: -infinity: the finished event is not brought back');
select is(pg_temp.res('event', pg_temp.event(3), now() - interval '1 year'), 'none', 'as_of: a year ago: the finished event is not brought back');
select is(pg_temp.res('event', pg_temp.event(7), now() - interval '1 day'), 'none', 'as_of: yesterday: the event that started seven hours ago stays past');
select is(pg_temp.res('place', pg_temp.place(14), '-infinity'), pg_temp.pl(14), 'as_of: -infinity gives the same answer as now() for a Plan that is on');
select is(pg_temp.res('place', pg_temp.place(14), 'infinity'), pg_temp.pl(14), 'as_of: infinity gives the same answer as now()');
select is(pg_temp.res('place', pg_temp.place(14), now() + interval '10 years'), pg_temp.pl(14), 'as_of: far future gives the same answer as now()');
select is(pg_temp.res('event', pg_temp.event(4), now() + interval '30 days'), pg_temp.res('event', pg_temp.event(4)), 'as_of: far future cannot make tomorrow''s event look past');
select is(pg_temp.res('place', pg_temp.place(15), now() + interval '2 days'), pg_temp.pl(15), 'as_of: far future cannot end a Plan that is on');
select throws_ok($$ select * from ranking.friend_counts('00000000-0000-4000-9360-000000000101', '[{"kind":"place","id":"00000000-0000-4000-9360-000000000201"}]'::jsonb, null) $$,
  '22023', null, 'as_of: null still raises 22023');
-- The window around now() is 15 minutes: inside it the given time is used, so it is a limit that is written down.
select pg_temp.plan_for(37, 'place', pg_temp.place(29), pg_temp.ids(array['E', 'G']), null);
update public.plans set agreed_window = tstzrange(now() - interval '2 hours', now() - interval '10 minutes') where id = pg_temp.tid('337');
select is(pg_temp.pl(29), 'none', 'as_of: a Plan whose window ended 10 minutes ago is past now');
select is(pg_temp.res('place', pg_temp.place(29), now() - interval '12 minutes'), '2/0',
  'KNOWN LIMIT: inside the 15 minute window, as_of 12 minutes back still shows a night that ended 10 minutes ago (no person is named)');
select is(pg_temp.res('place', pg_temp.place(29), now() - interval '16 minutes'), 'none', 'as_of: 16 minutes back is outside the window: read as now()');

-- 17. The review's attacks 1 to 4 reveal nothing -----------------------------------------------------------------------
-- Viewer W follows R1 to R3 and R5 who, with R4, made a pool of five; to replay the attacks "as written" the
-- viewer has only a few friends. Use fresh people: viewer W2 is not needed, W unfollows down to three friends.
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R4'));
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R5'));
select pg_temp.save_many(70, array['R1', 'R2']);
select pg_temp.plan_for(70, 'place', pg_temp.place(71), pg_temp.ids(array['R1', 'R2']));
select is(pg_temp.plw(70), 'none', 'attack 1 (unfollow a friend), before: W has only three friends, two saved the place: no row');
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(70), 'none', 'attack 1, after W unfollows R1: still no row, so nothing changed and R1 is not shown to have saved it');
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(71), 'none', 'attack 2 (block a friend), before: two friends going: no row');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(71), 'none', 'attack 2, after W blocks R1: still no row, so nothing changed and R1 is not shown to be going');
delete from public.blocks;
-- Attack 3: a second account the viewer controls saves many places; the viewer follows only it and one real friend.
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('S1'));
select pg_temp.follow(pg_temp.person('S1'), pg_temp.person('W'));
select pg_temp.setpriv(pg_temp.person('S1'), 'visits', 'everyone');
select pg_temp.save_many(n, array['S1']) from generate_series(72, 79) n;
select pg_temp.save_many(n, array['R3']) from generate_series(72, 75) n;
select is((select count(*)::int from generate_series(72, 79) n where pg_temp.plw(n) <> 'none'), 0,
  'attack 3 (a second account saves many places, the viewer follows it and one real friend): every row is none');
-- Attack 4 is the as_of part, above (part 16): a past evening and -infinity bring back nothing.
select is(pg_temp.res('place', pg_temp.place(13), now() - interval '20 hours', pg_temp.person('W')), 'none', 'attack 4 (past as_of), as W: nothing');

-- 18. The same attacks at the thresholds (these show what is NOT closed) ------------------------------------------
-- W has R1 to R6, all sharing, each followed for 10 days: a pool of six (W stops following the sock S1 first).
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('S1'));
select pg_temp.follow(pg_temp.person('W'), pg_temp.person(n)) from unnest(array['R4', 'R5', 'R6']) n;
select pg_temp.follow(pg_temp.person(n), pg_temp.person('W')) from unnest(array['R4', 'R5', 'R6']) n;
delete from public.user_profiles where user_id in (select pg_temp.person(n) from unnest(array['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'S1']) n);
-- X1 saved by R1 and R2; Y1 saved by R3 and R4 (both with exactly 2 savers).
select pg_temp.save_many(80, array['R1', 'R2']);
select pg_temp.save_many(81, array['R3', 'R4']);
select is(pg_temp.plw(80) || ' ' || pg_temp.plw(81), '0/2 0/2', 'threshold: pool of six, two items with exactly two savers: both show 2');
-- Exactly five sharing friends: an unfollow drops the pool to four, and every row disappears, so it says nothing.
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R6'));
select is(pg_temp.plw(80) || ' ' || pg_temp.plw(81), '0/2 0/2', 'threshold: exactly five sharing friends: both show 2');
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(80) || ' ' || pg_temp.plw(81), 'none none', 'threshold: exactly five, unfollow one: the pool is four and BOTH rows go: no difference to read');
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('R1'));
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('R6'), interval '10 days');
-- KNOWN LIMIT 1: six sharing friends, unfollow one real saver: the row with exactly two savers loses it.
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(80) || ' ' || pg_temp.plw(81), 'none 0/2',
  'KNOWN LIMIT 1: pool of six, unfollow R1: only the item R1 saved goes. W learns that R1 saved it (and costs W a 7 day wait to follow R1 again)');
select pg_temp.follow(pg_temp.person('W'), pg_temp.person('R1'), interval '10 days');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('W'), pg_temp.person('R1'));
select is(pg_temp.plw(80) || ' ' || pg_temp.plw(81), 'none 0/2',
  'KNOWN LIMIT 1b: the same with a block');
delete from public.blocks;
-- KNOWN LIMIT 2: accounts the viewer controls, older than 7 days and sharing with everyone.
select pg_temp.follow(pg_temp.person('W'), pg_temp.person(n)) from unnest(array['S2', 'S3', 'S4', 'S5']) n;
select pg_temp.follow(pg_temp.person(n), pg_temp.person('W')) from unnest(array['S2', 'S3', 'S4', 'S5']) n;
select pg_temp.save_many(82, array['R1']);
select pg_temp.save_many(82, array['S2']);
select pg_temp.save_many(83, array['S2']);
select is(pg_temp.plw(82) || ' ' || pg_temp.plw(83), '0/2 none',
  'KNOWN LIMIT 2 (A10, accounts with activity of their own): an old account W controls saves a place: the row shows 2 when one real friend saved it too, none when no real friend did');
-- Young accounts (follows 6 days old) are not counted at all.
select pg_temp.age_follow(pg_temp.person('W'), pg_temp.person('S2'), interval '6 days');
select is(pg_temp.plw(82), 'none', 'a sock account W has followed for only 6 days counts for nothing: the probe fails');

-- Pool floor with socks: W's real pool is under five and the socks are young, so socks alone make no pool.
select pg_temp.unfollow(pg_temp.person('W'), pg_temp.person(n)) from unnest(array['R3', 'R4', 'R5', 'R6', 'S3', 'S4', 'S5']) n;
select is(pg_temp.plw(82), 'none', 'pool: after W has only R1, R2 and young S2 left, no count shows at all');

-- 19. Review round 2 (fix2): the top band needs a pool of 10; saved needs a mutual follow; friends with no -----------
--     activity of their own do not make up the pool. From here the viewer is P (or M). Everyone follows
--     everyone back, since 10 days, on the default setting (friends).
select pg_temp.answer(pg_temp.person('P'), true, now() - interval '1 day');
select pg_temp.answer(pg_temp.person('M'), true, now() - interval '1 day');
create or replace function pg_temp.plp(n int) returns text language sql as $$ select pg_temp.res('place', pg_temp.place(n), pg_temp.asof(), pg_temp.person('P')) $$;
create or replace function pg_temp.plm(n int) returns text language sql as $$ select pg_temp.res('place', pg_temp.place(n), pg_temp.asof(), pg_temp.person('M')) $$;
create or replace function pg_temp.mutual(p_viewer text, p_names text[]) returns void language sql as $$
  select pg_temp.follow(pg_temp.person(p_viewer), pg_temp.person(n)) from unnest(p_names) n;
  select pg_temp.follow(pg_temp.person(n), pg_temp.person(p_viewer)) from unnest(p_names) n $$;

-- 19a. The top band: a pool under 10 never shows 5, each side on its own.
select pg_temp.mutual('P', array['Q1', 'Q2', 'Q3', 'Q4', 'Q5']);
select pg_temp.save_many(91, array['Q1', 'Q2', 'Q3', 'Q4', 'Q5']);
select pg_temp.plan_for(91, 'place', pg_temp.place(92), pg_temp.ids(array['Q1', 'Q2', 'Q3', 'Q4', 'Q5']));
select is(pg_temp.plp(91), '0/2', 'top band, saved: a pool of exactly 5 and all five saved it: shows 2, not 5');
select is(pg_temp.plp(92), '2/0', 'top band, going: a pool of exactly 5 and all five are going: shows 2, not 5');
select pg_temp.mutual('P', array['Q6', 'Q7', 'Q8', 'Q9']);
select pg_temp.save_many(91, array['Q6', 'Q7', 'Q8', 'Q9']);
insert into public.plan_members (plan_id, user_id, role, state)
select pg_temp.tid('391'), pg_temp.person(n), 'member', 'in' from unnest(array['Q6', 'Q7', 'Q8', 'Q9']) n;
select is(pg_temp.plp(91), '0/2', 'top band, saved: a pool of 9 and all nine saved it: capped at 2');
select is(pg_temp.plp(92), '2/0', 'top band, going: a pool of 9 and all nine are going: capped at 2');
select pg_temp.mutual('P', array['Q10']);
select pg_temp.save_many(91, array['Q10']);
select is(pg_temp.plp(91), '0/5', 'top band, saved: a pool of 10 and ten saved it: shows 5');
select is(pg_temp.plp(92), '2/0', 'top band, each side on its own: saved pool is 10 but the going pool is still 9: going stays capped at 2');
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.tid('391'), pg_temp.person('Q10'), 'member', 'in');
select is(pg_temp.plp(92), '5/0', 'top band, going: a pool of 10 and ten are going: shows 5');

-- 19b. A stranger on `everyone` who never follows back is not counted for saved (round 2, attack A11).
select pg_temp.setpriv(pg_temp.person('Z'), 'visits', 'everyone');
select pg_temp.follow(pg_temp.person('P'), pg_temp.person('Z'));
select pg_temp.save_many(96, array['Q1', 'Z']);
select is(pg_temp.plp(96), 'none', 'saved: a stranger on everyone who does not follow back is not counted: one friend saved it, so no row (A11 gives nothing)');
select pg_temp.follow(pg_temp.person('Z'), pg_temp.person('P'));
select is(pg_temp.plp(96), '0/2', 'saved, control: once the stranger follows back (7 days old), the same save counts');
select pg_temp.age_follow(pg_temp.person('Z'), pg_temp.person('P'), interval '6 days');
select is(pg_temp.plp(96), 'none', 'saved, control: a follow back that is only 6 days old does not count');
select pg_temp.unfollow(pg_temp.person('Z'), pg_temp.person('P'));
select pg_temp.unfollow(pg_temp.person('P'), pg_temp.person('Z'));

-- 19c. Friends with no activity of their own do not make up the pool, each side on its own.
-- M follows four friends with activity (Y1 to Y4) and five with none (N1 to N5).
select pg_temp.mutual('M', array['Y1', 'Y2', 'Y3', 'Y4', 'N1', 'N2', 'N3', 'N4', 'N5']);
select pg_temp.save_many(97, array['Y1', 'Y2', 'Y3', 'Y4']);
select pg_temp.plan_for(93, 'place', pg_temp.place(98), pg_temp.ids(array['Y1', 'Y2', 'Y3', 'Y4']));
select is(pg_temp.plm(97), 'none', 'padding, saved: nine friends share but only four have saved anything: pool 4, no row');
select is(pg_temp.plm(98), 'none', 'padding, going: nine friends share but only four are in a Plan: pool 4, no row');
select pg_temp.save_many(99, array['N1']);
select is(pg_temp.plm(97), '0/2', 'padding, saved: one more friend with a save of their own makes the pool 5: row shows');
select is(pg_temp.plm(98), 'none', 'padding, each side on its own: the going pool is still 4: no going row');
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.tid('393'), pg_temp.person('N1'), 'member', 'in');
select is(pg_temp.plm(98), '2/0', 'padding, going: a friend in a Plan of their own makes the going pool 5: row shows');
-- A save inside a collection is not an item save, so it does not make a friend active.
insert into public.collections (id, owner_id, title) values (pg_temp.tid('602'), pg_temp.person('N2'), 'Test list 2');
insert into public.saves (user_id, collection_id) values (pg_temp.person('N2'), pg_temp.tid('602'));
select is(pg_temp.plm(97), '0/2', 'padding, saved: a saved list is not an item save, the pool stays 5 (shows 2, no more)');
-- A Plan that is not approved or not "in" does not make a friend active.
insert into public.plan_members (plan_id, user_id, role, state, join_approved) values (pg_temp.tid('393'), pg_temp.person('N3'), 'member', 'in', false);
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.tid('393'), pg_temp.person('N4'), 'member', 'maybe');
select is(pg_temp.plm(98), '2/0', 'padding, going: a join that is not approved, and a "maybe", do not make friends active (pool stays 5)');

-- 19d. KNOWN LIMIT 3 (A3 to A5): the edge of the top band. P has a pool of 11 (Q1 to Q11 all active).
select pg_temp.mutual('P', array['Q11']);
select pg_temp.save_many(91, array['Q11']);
select pg_temp.save_many(94, array['Q1', 'Q2', 'Q3', 'Q4', 'Q5']);
select is(pg_temp.plp(94), '0/5', 'band edge: exactly five of eleven saved it: shows 5');
select pg_temp.unfollow(pg_temp.person('P'), pg_temp.person('Q1'));
select is(pg_temp.plp(94), '0/2',
  'KNOWN LIMIT 3: pool of eleven, P unfollows Q1: 5 drops to 2. P learns that Q1 saved it (and P loses the friendship for 7 days)');
select pg_temp.follow(pg_temp.person('P'), pg_temp.person('Q1'));
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.person('P'), pg_temp.person('Q1'));
select is(pg_temp.plp(94), '0/2', 'KNOWN LIMIT 3b: the same with a block');
delete from public.blocks;
select is(pg_temp.plp(94), '0/5', 'band edge: and back to 5 when the block is lifted');

-- 19e. KNOWN LIMIT 4 (A6, A7): a new friend crossing 7 days changes a row.
select pg_temp.follow(pg_temp.person('P'), pg_temp.person('Q12'), interval '6 days');
select pg_temp.follow(pg_temp.person('Q12'), pg_temp.person('P'));
select pg_temp.save_many(91, array['Q12']);
select pg_temp.save_many(95, array['Q1', 'Q2', 'Q3', 'Q4', 'Q12']);
select is(pg_temp.plp(95), '0/2', 'new friend: Q12 is followed for 6 days, so not counted: four of five savers count, shows 2');
select pg_temp.age_follow(pg_temp.person('P'), pg_temp.person('Q12'), interval '7 days');
select is(pg_temp.plp(95), '0/5',
  'KNOWN LIMIT 4: the follow turns 7 days old: the row goes from 2 to 5. P learns that the new friend Q12 saved it');

-- 19f. KNOWN LIMIT 5 (A10): accounts P controls, with activity of their own, fill the pool; see part 18, KNOWN LIMIT 2.
-- Nothing more is closed here: the open risk needs a per-friend permission to be counted (Nilay's decision).

select * from finish();
rollback;
