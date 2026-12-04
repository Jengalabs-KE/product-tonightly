-- pbp36: friend counts for a list of places and events (docs/product/20 part 6, row "Friends going or
-- saving"; docs/product/21 part 9).
--
-- ranking.friend_counts(viewer, items, as_of) says, for each item in the list, how many of the viewer's
-- friends are going and how many saved it. Counts only: no person ID, handle or name leaves the function,
-- and the table has no column that could hold one. This is a privacy rule first and a ranking signal
-- second, so every doubt resolves to "count less".
--
-- A friend is a person the viewer follows (public.follows). Who is counted:
--   * Consent: nothing at all unless the viewer's latest personalisation answer is yes
--     (private.personalisation_on: no answer is a no). No row comes back otherwise.
--   * The viewer must be an active member. A signed-out call (viewer null) gives nothing.
--   * The friend must be an active member: not suspended, not deletion-pending, no deletion date. The
--     account's own rows leave every count when it is deleted (all the tables cascade).
--   * Never a blocked pair, in either direction, and never the viewer themself.
--   * Each friend's own sharing setting (public.user_profiles.privacy), the same rule as
--     ranking.can_see / private.audience_allows but for the viewer given here instead of auth.uid()
--     (and with the follow age below, which can_see does not have, so it is repeated here):
--       going  -> the friend's `plans` setting allows the viewer
--       saved  -> the friend's `visits` setting allows the viewer (docs/product/21, open point 2: there is
--                 no sharing setting for saves, so the visits setting is the nearest one), AND the two
--                 follow each other, both follows 7 days old or more, even under 'everyone'
--     For going: 'everyone' allows; 'friends' needs the two to follow each other; 'only_me' and any value
--     we do not know do not. For saved: 'everyone' and 'friends' both need the mutual follow; 'only_me'
--     and unknown values do not. No profile row means the default, 'friends'.
--   * One friend counts once per item, however many plans or saves they have.
--
-- Hardening (review pbp36 rounds 1 and 2). A viewer who sees "friends who saved this" can try to work out
-- WHO: unfollow or block one friend and ask again, or follow only one real friend and some accounts of
-- their own. Six rules make that hard. They make it hard, not impossible: see "Known limits" at the end.
--   1. Pool floor. No `going` number unless the viewer has at least 5 countable friends who share `plans`
--      with them and have a Plan of their own they are in (state in, approved); no `saved` number unless
--      at least 5 who share `visits` (mutual follow, rule 5) and have at least one item save of their own
--      (collection_id null). A countable friend is followed, an active member, not blocked, and followed
--      for at least 7 days (rule 3). Friends with no activity on a side do not pad that side's pool.
--      Each side on its own.
--   2. Bands, never exact numbers. A real count under 2 gives 0, 2 to 4 gives 2, 5 or more gives 5. The type
--      stays integer. A 2 means "at least 2" and a 5 means "at least 5". The exact number never leaves.
--      The top band (5) shows only when that side's pool is 10 or more; with a pool of 5 to 9 the side is
--      capped at 2, so a pool of exactly 5 can never be named by a `5` (round 2, major 1).
--   3. Follow age. A follow counts, for the pool and for the counts, only when `follows.created_at` is at
--      least 7 days old. With the `friends` setting the follow back must be that old too. So a new account
--      or a new follow cannot be used at once to split a count.
--   4. Narrow window. `as_of` is not trusted: it may differ from now() by 15 minutes at most. Anything
--      further out is read as now(), so a past evening, a far-future day or -infinity cannot bring back
--      finished nights or split a group. A null `as_of` is still refused.
--   5. Saved needs a mutual follow. A friend counts for `saved`, and into the saved pool, only when both
--      follows are 7 days old or more, whatever the `visits` setting says ('only_me' and unknown values
--      still refuse). A stranger on `everyone` who never follows back is not recovered (round 2, major 3).
--   6. Own activity. See rule 1: a friend with nothing on a side does not make up that side's pool.
-- A row comes back only when at least one side is above 0.
--
-- Going: a friend who is "in" (and approved) on a Plan whose decision is the item. The decision is the one
-- that stands now: the Plan is locked, booking or booked (not reopened, cancelled, expired or past), its
-- `decided_pitch_id` is an active pitch, and a plan_results row names the same pitch. A result left behind
-- by a reopen or a swap therefore never counts. The item is the pitch's event when it has one, else its
-- place (as ranking.trending_inputs does). Party plans (kind 'party') never count: their guest list is
-- private. A past event does not count (it ended at ends_at, or 6 hours after it started when no end is
-- known), nor does a past Plan (the end of its agreed window, or 06:00 the morning after its date, in the
-- Plan's city time).
--
-- Saved: a row in public.saves for the item itself. A save inside a collection (collection_id set) is a
-- collection, not an item save.
--
-- Only places and events that are live are counted (listing_status 'live'; an event also not cancelled or
-- postponed for going). Sensitive venues are handled where the reason sentence is built (pex34), not here.
--
-- items: a JSON array of {"kind": "place" | "event", "id": "<uuid>"}. Anything else in the array is
-- ignored, repeats count once, and only the first 500 are read.
-- Rights: the service key only. The API calls it with the signed-in person's ID.

create or replace function ranking.friend_counts(viewer uuid, items jsonb, as_of timestamptz)
returns table (kind text, id uuid, going integer, saved integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  band_low constant integer := 2;          -- a real count of 2 to 4 shows as 2 ("at least 2")
  band_high constant integer := 5;         -- a real count of 5 or more shows as 5 ("at least 5")
  pool_min constant integer := 5;          -- countable friends who share, before any number shows
  top_pool_min constant integer := 10;     -- the top band (5) shows only from a pool of 10; else capped at 2
  follow_age constant interval := interval '7 days';
  slack constant interval := interval '15 minutes';
  at_ timestamptz;
begin
  if as_of is null then
    raise exception 'friend_counts needs a time' using errcode = '22023';
  end if;
  -- Not trusted: the moment is now, give or take the slack. A time outside that window (a past evening,
  -- a far-future day, -infinity, infinity) is read as now(), so it gives exactly the answer for now().
  if as_of between now() - slack and now() + slack then
    at_ := as_of;
  else
    at_ := now();
  end if;
  if viewer is null or items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then
    return;
  end if;
  -- The consent switch: the latest answer decides; no answer is a no.
  if not coalesce(private.personalisation_on(viewer), false) then
    return;
  end if;
  if not exists (select 1 from public.users u
                  where u.id = viewer and u.status = 'active' and u.deleted_at is null and u.kind = 'member') then
    return;
  end if;

  return query
  with asked as (
    select distinct x ->> 'kind' as kind, ranking.as_uuid(x ->> 'id') as id
      from (select e as x from jsonb_array_elements(items) with ordinality t (e, n) order by n limit 500) q
     where x ->> 'kind' in ('place', 'event')
  ),
  -- Only items that exist and are live.
  wanted as (
    select a.kind, a.id from asked a
     where a.id is not null
       and ((a.kind = 'place' and exists (select 1 from public.places p where p.id = a.id and p.listing_status = 'live'))
         or (a.kind = 'event' and exists (select 1 from public.events e where e.id = a.id and e.listing_status = 'live')))
  ),
  -- The people the viewer follows who may be counted, and what each lets the viewer see.
  -- sees_visits (the saved side) needs the follow back, 7 days old, even under `everyone`: a stranger who
  -- never follows back is never counted as saved. has_going / has_saved: the friend has activity of their
  -- own on that side; only such a friend can make up a pool.
  friends as (
    select f.followed_id as fid,
           case coalesce(pr.privacy ->> 'plans', 'friends')
                when 'everyone' then true when 'friends' then coalesce(bk.ok, false) else false end as sees_plans,
           case coalesce(pr.privacy ->> 'visits', 'friends')
                when 'everyone' then coalesce(bk.ok, false) when 'friends' then coalesce(bk.ok, false) else false end as sees_visits,
           exists (select 1 from public.plan_members pm
                    where pm.user_id = f.followed_id and pm.state = 'in' and pm.join_approved) as has_going,
           exists (select 1 from public.saves s
                    where s.user_id = f.followed_id and s.collection_id is null
                      and num_nonnulls(s.place_id, s.event_id) = 1) as has_saved
      from public.follows f
      join public.users u on u.id = f.followed_id
      left join public.user_profiles pr on pr.user_id = f.followed_id
      left join lateral (select true as ok from public.follows b
                          where b.follower_id = f.followed_id and b.followed_id = viewer
                            and b.created_at <= now() - follow_age) bk on true
     where f.follower_id = viewer and f.followed_id <> viewer
       and f.created_at <= now() - follow_age
       and u.status = 'active' and u.deleted_at is null and u.kind = 'member'
       and not private.is_blocked_between(f.followed_id, viewer)
  ),
  -- How many countable friends share each setting with the viewer: the pool floor, for each side on its own.
  pool as (
    select (count(*) filter (where fr.sees_plans and fr.has_going))::integer as plans_n,
           (count(*) filter (where fr.sees_visits and fr.has_saved))::integer as visits_n
      from friends fr
  ),
  going_rows as (
    select distinct w.kind, w.id, fr.fid
      from friends fr
      join public.plan_members pm on pm.user_id = fr.fid and pm.state = 'in' and pm.join_approved
      join public.plans p on p.id = pm.plan_id and p.kind = 'plan' and p.status in ('locked', 'booking', 'booked')
      join public.pitches pi on pi.id = p.decided_pitch_id and pi.plan_id = p.id and pi.status = 'active'
      join wanted w on w.id = coalesce(pi.event_id, pi.place_id)
                   and w.kind = case when pi.event_id is not null then 'event' else 'place' end
      left join public.events ev on ev.id = pi.event_id
      left join public.cities ci on ci.id = coalesce(p.city_id, ev.city_id, (select pl.city_id from public.places pl where pl.id = pi.place_id))
      cross join lateral (
        select case when p.agreed_window is not null and not isempty(p.agreed_window) and upper(p.agreed_window) is not null
                    then upper(p.agreed_window)
                    when p.plan_date is not null
                    then ((p.plan_date + 1)::timestamp + interval '6 hours') at time zone coalesce(ci.time_zone, 'UTC')
               end as plan_end,
               case when pi.event_id is not null then coalesce(ev.ends_at, ev.starts_at + interval '6 hours') end as event_end
      ) t
     where fr.sees_plans
       and exists (select 1 from public.plan_results r where r.plan_id = p.id and r.winning_pitch_id = pi.id)
       and (case when pi.event_id is not null
                 then ev.status in ('scheduled', 'sold_out') and t.event_end > at_ and (t.plan_end is null or t.plan_end > at_)
                 else t.plan_end > at_ end)
  ),
  saved_rows as (
    select distinct w.kind, w.id, fr.fid
      from friends fr
      join public.saves s on s.user_id = fr.fid and s.collection_id is null
      join wanted w on w.id = coalesce(s.event_id, s.place_id)
                   and w.kind = case when s.event_id is not null then 'event' else 'place' end
     where fr.sees_visits and num_nonnulls(s.place_id, s.event_id) = 1
  ),
  going_n as (select g.kind, g.id, count(*)::integer as n from going_rows g group by g.kind, g.id),
  saved_n as (select v.kind, v.id, count(*)::integer as n from saved_rows v group by v.kind, v.id),
  -- Bands: under the pool floor nothing shows; otherwise 0 (under 2), 2 (2 to 4) or 5 (5 or more). The
  -- top band shows only when that side's pool is 10 or more; a smaller pool is capped at 2. Each side alone.
  shown as (
    select w.kind, w.id,
           case when po.plans_n < pool_min then 0
                when coalesce(g.n, 0) >= band_high and po.plans_n >= top_pool_min then band_high
                when coalesce(g.n, 0) >= band_low then band_low
                else 0 end as going_b,
           case when po.visits_n < pool_min then 0
                when coalesce(v.n, 0) >= band_high and po.visits_n >= top_pool_min then band_high
                when coalesce(v.n, 0) >= band_low then band_low
                else 0 end as saved_b
      from wanted w
      cross join pool po
      left join going_n g on g.kind = w.kind and g.id = w.id
      left join saved_n v on v.kind = w.kind and v.id = w.id
  )
  select s.kind, s.id, s.going_b, s.saved_b
    from shown s
   where s.going_b > 0 or s.saved_b > 0
   order by s.kind, s.id;
end $$;

-- Known limits (written down on purpose; never read this function as "the friend cannot be found").
-- Review round 2, major 2 is NOT fixed. It cannot be closed inside the current rules.
--   * Six or more sharing friends. A viewer with 6 or more friends who share and have activity, one of them
--     A, and an item with exactly 2 real savers (or 2 going) can unfollow A, block A, sit at the edge of a
--     band (4 to 5 real savers when the pool is 10 or more), or wait for a new friend to cross 7 days, and
--     ask again. If the row changes, A was one of them. (attacks A3 to A7). The pool stays at 5 or more, so
--     the floor does not stop it. Unfollowing costs the viewer that friendship (a new follow counts after
--     7 days).
--   * Accounts the viewer controls. A viewer who runs accounts of their own, each with activity, each
--     followed (and following back) for 7 days or more, can fill the pool and then follow one real friend:
--     a row that shows 2 for an item that an own account saved tells the viewer that the real friend saved
--     it too (A10). Mutual follows of 7 days, own activity, bands and the pool floor make this slow and
--     small, not impossible. A stranger who never follows back is no longer recovered (A11 is closed).
--   * Inside the 15 minute window an `as_of` is used as given, so a night that ended a few minutes ago can
--     still show. It names no one.
--   The tests in sql-tests/pbp36_001 run each of these and keep them as "KNOWN LIMIT" cases.
--   "A friend who shares accepts that this person can sometimes tell it was them" is a PROPOSAL, waiting
--   for Nilay's decision. It is not a rule of the product yet. Closing the risk needs a per-friend
--   permission to be counted (docs/product/20 line 311), with wording that says friends may sometimes tell
--   it was you. That decision is not made. No table, snapshot or consent setting is added here.


-- Rights: the service key only. Nothing the app roles hold can call it, because it answers for any viewer.
revoke execute on function ranking.friend_counts(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
grant execute on function ranking.friend_counts(uuid, jsonb, timestamptz) to service_role;
