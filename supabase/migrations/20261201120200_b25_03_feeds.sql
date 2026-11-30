-- B25 search, feeds and ranking v1, part 3: momentum and the MVP feeds (docs/product/05).
--
-- ranking.feed(viewer, feed, req) returns scored candidates for one feed, best first, with the score
-- parts, flags, a reason (why the card is here) and `mix` facts. The API hands the rows to
-- packages/ranking, which applies the mix rules (For You, Friends, This weekend, Nearby) and pages.
-- Every feed applies the hard limits from ranking.context. Weights live in app_config
-- (ranking.weights.<feed>) and change without a release.

-- Who may see a person's visits, Takes or plans: the same rule as private.audience_allows (B08), for
-- a viewer given by the API instead of auth.uid(). sql-tests/b25_002 proves the two agree.
create or replace function ranking.can_see(viewer uuid, owner uuid, setting text) returns boolean
language sql stable parallel safe as $$
  select case
    when owner is null then true
    when owner = viewer then true
    when viewer is not null and private.is_blocked_between(owner, viewer) then false
    else case coalesce((select p.privacy ->> setting from public.user_profiles p where p.user_id = owner),
                       case setting when 'takes' then 'everyone' else 'friends' end)
           when 'everyone' then true
           when 'friends' then viewer is not null
                and exists (select 1 from public.follows a where a.follower_id = owner and a.followed_id = viewer)
                and exists (select 1 from public.follows b where b.follower_id = viewer and b.followed_id = owner)
           else false end
  end
$$;

-- Momentum ---------------------------------------------------------------------------------------------
-- Trending (docs/product/05): momentum = (this week − expected) / sqrt(expected + 10), with actions
-- weighted plan win 5, booking 4, verified Take 3, save 2, page view 0.2. Only people with a normal
-- trust score count; one action of each kind per person, item and day; at least 15 different people;
-- an item's score is capped per day; an item that jumps 10× in a day is held for a human look.

create table ranking.momentum (
  kind         text not null check (kind in ('place', 'event')),
  id           uuid not null,
  city_id      uuid,
  week_score   real not null,
  expected     real not null,
  momentum     real not null,
  users        integer not null,
  day_score    real not null,
  held         boolean not null default false,
  held_reason  text,
  computed_at  timestamptz not null,
  primary key (kind, id)
);
create index momentum_city_idx on ranking.momentum (city_id, momentum desc);
alter table ranking.momentum enable row level security;

-- Items ops have looked at and released: not held again for a day.
create table ranking.momentum_releases (
  kind        text not null check (kind in ('place', 'event')),
  id          uuid not null,
  released_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table ranking.momentum_releases enable row level security;

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.trending', '{"weights":{"plan_win":5,"booking":4,"verified_take":3,"save":2,"view":0.2},"min_trust":0.3,"min_users":15,"day_cap":40,"jump_factor":10,"jump_min":20,"baseline_weeks":4,"scale":2}', false,
   'B25. docs/product/05 Trending. scale: momentum m maps to m / (m + scale) for scoring.')
on conflict (scope, key) do nothing;

create or replace function ranking.refresh_momentum(as_of timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.trending'), '{}'::jsonb);
  wt jsonb := coalesce(cfg -> 'weights', '{}'::jsonb);
  min_trust real := coalesce((cfg ->> 'min_trust')::real, 0.3);
  day_cap real := coalesce((cfg ->> 'day_cap')::real, 40);
  jump real := coalesce((cfg ->> 'jump_factor')::real, 10);
  jump_min real := coalesce((cfg ->> 'jump_min')::real, 20);
  weeks int := greatest(coalesce((cfg ->> 'baseline_weeks')::int, 4), 1);
  since timestamptz := as_of - make_interval(days => 7 * (weeks + 1));
  written integer;
begin
  delete from ranking.momentum;
  with raw as (
    select case when pi.place_id is not null then 'place' else 'event' end as kind, coalesce(pi.place_id, pi.event_id) as id,
           pl.organiser_id as user_id, r.created_at as t, 'plan_win' as what
      from public.plan_results r join public.pitches pi on pi.id = r.winning_pitch_id
      join public.plans pl on pl.id = r.plan_id
     where r.created_at >= since and r.created_at < as_of
    union all
    select 'place', b.place_id, b.requested_by, b.updated_at, 'booking'
      from public.bookings b where b.state in ('confirmed', 'completed') and b.updated_at >= since and b.updated_at < as_of
    union all
    select case when k.place_id is not null then 'place' else 'event' end, coalesce(k.place_id, k.event_id), k.author_id, k.created_at, 'verified_take'
      from public.takes k where k.verification_level in ('v2', 'v3') and k.status = 'live' and k.deleted_at is null
       and k.created_at >= since and k.created_at < as_of
    union all
    select case when s.place_id is not null then 'place' else 'event' end, coalesce(s.place_id, s.event_id), s.user_id, s.created_at, 'save'
      from public.saves s where s.collection_id is null and s.created_at >= since and s.created_at < as_of
  ),
  trusted as (
    select r.* from raw r join public.users u on u.id = r.user_id
     where r.id is not null and u.trust_score >= min_trust and u.status = 'active'
  ),
  -- Days are counted back from the moment of the run (0 = the last 24 hours), so "this week" is
  -- exactly 7 days and the baseline exactly the 4 weeks before, whatever time the job runs.
  -- One of each kind per person, item and day.
  dedup as (
    select distinct kind, id, user_id, what, floor(extract(epoch from (as_of - t)) / 86400)::int as day from trusted
  ),
  views as (
    select case when e.place_id is not null then 'place' else 'event' end as kind, coalesce(e.place_id, e.event_id) as id,
           floor(extract(epoch from (as_of - e.occurred_at)) / 86400)::int as day,
           count(distinct coalesce(e.pseudo_user_id, e.session_id)) as n
      from public.events_raw e
     where e.name in ('place_viewed', 'event_viewed') and e.occurred_at >= since and e.occurred_at < as_of
       and coalesce(e.place_id, e.event_id) is not null
     group by 1, 2, 3
  ),
  daily as (
    select kind, id, day, sum(score) as score from (
      select kind, id, day, coalesce((wt ->> what)::real, 0) as score from dedup
      union all
      select kind, id, day, n * coalesce((wt ->> 'view')::real, 0.2) from views
    ) x group by kind, id, day
  ),
  capped as (
    select kind, id, day, least(score, day_cap) as score from daily
  ),
  agg as (
    select c.kind, c.id,
           sum(c.score) filter (where c.day between 0 and 6) as week_score,
           coalesce(sum(c.score) filter (where c.day between 7 and 7 * (weeks + 1) - 1), 0) / weeks as expected,
           coalesce(sum(c.score) filter (where c.day = 0), 0) as day_score,
           coalesce(sum(c.score) filter (where c.day between 1 and 28), 0) / 28 as day_avg
      from capped c group by c.kind, c.id
  ),
  people as (
    select kind, id, count(distinct user_id) as users from dedup
     where day between 0 and 6 group by kind, id
  )
  insert into ranking.momentum (kind, id, city_id, week_score, expected, momentum, users, day_score, held, held_reason, computed_at)
  select a.kind, a.id,
         coalesce((select city_id from public.places where id = a.id), (select city_id from public.events where id = a.id)),
         coalesce(a.week_score, 0), a.expected,
         ((coalesce(a.week_score, 0) - a.expected) / sqrt(a.expected + 10))::real,
         coalesce(p.users, 0), a.day_score,
         a.day_score >= jump_min and a.day_score >= jump * greatest(a.day_avg, 0.5) and rel.id is null,
         case when a.day_score >= jump_min and a.day_score >= jump * greatest(a.day_avg, 0.5)
              then case when rel.id is null then 'jumped_in_a_day' else 'released' end end,
         as_of
    from agg a left join people p on p.kind = a.kind and p.id = a.id
    left join ranking.momentum_releases rel on rel.kind = a.kind and rel.id = a.id and rel.released_at > as_of - interval '1 day'
   where coalesce(a.week_score, 0) > 0 or a.expected > 0;
  get diagnostics written = row_count;
  return written;
end $$;

-- A person in ops has looked at a held item and says it is real.
create or replace function ranking.release_momentum_hold(item_kind text, item_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- The release counts from the run that held it (which may be for another moment than now).
  insert into ranking.momentum_releases (kind, id, released_at)
  values (item_kind, item_id, greatest(now(), coalesce((select computed_at from ranking.momentum where kind = item_kind and id = item_id), now())))
  on conflict (kind, id) do update set released_at = excluded.released_at;
  update ranking.momentum set held = false, held_reason = 'released' where kind = item_kind and id = item_id and held;
  return found;
end $$;

-- Momentum mapped to 0-1 for scores; 0 unless enough people and not held.
create or replace function ranking.momentum01(m ranking.momentum, min_users integer, scale real) returns real
language sql immutable parallel safe as $$
  select case when m.kind is null or m.held or m.users < min_users or m.momentum <= 0 then 0
              else (m.momentum / (m.momentum + scale))::real end
$$;

-- Weights and settings ---------------------------------------------------------------------------------

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'search.weights', '{"relevance":0.55,"quality":0.15,"taste":0.15,"distance":0.15,"tag_boost":0.25,"type_boost":0.25,"unconfirmed_penalty":0.10}', false, 'B25. Search order.'),
  ('global', 'ranking.weights.friends', '{"social":0.40,"freshness":0.20,"taste":0.15,"quality":0.15,"engagement":0.10}', false, 'docs/product/05 Friends feed.'),
  ('global', 'ranking.weights.for_you', '{"taste":0.30,"bubble":0.20,"context":0.15,"quality":0.15,"novelty":0.10,"momentum":0.10}', false, 'docs/product/05 For You.'),
  ('global', 'ranking.weights.for_you_cold', '{"taste":0.10,"bubble":0.10,"context":0.15,"quality":0.40,"novelty":0.05,"momentum":0.20,"curated_boost":0.15}', false,
   'B25. Before the person has 3 actions: city-wide quality and team collections first (docs/product/05, cold start).'),
  ('global', 'ranking.weights.nearby', '{"distance":0.35,"taste":0.25,"quality":0.20,"open_now":0.10,"freshness":0.10}', false, 'docs/product/05 Nearby.'),
  ('global', 'ranking.weights.collection', '{"tag_strength":0.4,"quality":0.3,"taste":0.2,"momentum":0.1}', false, 'docs/product/05 Occasion collections.'),
  ('global', 'ranking.weights.lists', '{"quality":0.35,"taste":0.30,"social":0.20,"freshness":0.15}', false, 'docs/product/05 Creators'' lists.'),
  ('global', 'ranking.weights.right_now', '{"space":0.35,"travel":0.25,"taste":0.25,"quality":0.15,"unknown_hours_penalty":0.15}', false, 'docs/product/05 Right Now.'),
  ('global', 'ranking.weights.events', '{"taste":0.30,"social":0.25,"travel":0.20,"momentum":0.15,"price":0.10,"stale_penalty":0.2}', false, 'docs/product/05 Events tonight and This weekend.'),
  ('global', 'ranking.weights.new_this_week', '{"taste":0.35,"confidence":0.25,"momentum":0.20,"travel":0.20}', false, 'docs/product/05 New this week.'),
  ('global', 'ranking.weights.business', '{"interest":0.35,"reliability":0.25,"proximity":0.20,"travel":0.20}', false, 'docs/product/05 Business this month.'),
  ('global', 'ranking.feeds', '{"cold_start_actions":3,"pool_radius_km":20,"nearby_radius_km":3,"right_now_open_min":90,"right_now_travel_min":30,"right_now_unknown_hours":true,"friends_days":14,"friends_engaged_days":7,"new_place_days":30,"tag_min_takes":2,"list_min_items":5,"trusted_reviewer":0.8}', false,
   'B25. right_now_unknown_hours: places with no known hours may appear in Right Now, after the known ones, flagged.')
on conflict (scope, key) do nothing;

-- Taste neighbours: each person's nearest places by taste vector, refreshed by the embeddings job.
create table ranking.taste_neighbours (
  user_id     uuid not null references public.users (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  sim         real not null,
  computed_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
alter table ranking.taste_neighbours enable row level security;

create or replace function ranking.refresh_taste_neighbours(person uuid default null, n integer default 100) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  u record;
  total integer := 0;
  k integer;
begin
  for u in select t.user_id, t.taste_vector, us.city_id from public.taste_profiles t join public.users us on us.id = t.user_id
            where (person is null or t.user_id = person) loop
    -- Personalisation off: no neighbours are kept.
    delete from ranking.taste_neighbours where user_id = u.user_id;
    if u.taste_vector is not null and extensions.vector_dims(u.taste_vector) = 1024
       and (select t2.personalisation from public.taste_profiles t2 where t2.user_id = u.user_id) then
      insert into ranking.taste_neighbours (user_id, place_id, sim)
      select u.user_id, vn.id, vn.sim
        from ranking.vector_neighbours('place', u.taste_vector, coalesce(u.city_id, (select id from public.cities where launched order by created_at limit 1)), least(greatest(n, 1), 500)) vn;
      get diagnostics k = row_count;
      total := total + k;
    end if;
  end loop;
  return total;
end $$;

-- Does the place (or event) behind a card break the viewer's limits? For feeds whose cards are about
-- something else (a friend's Take or visit).
create or replace function ranking.place_id_breaks(pid uuid, c ranking.ctx) returns boolean
language sql stable parallel safe as $$
  select coalesce((select ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
                     from ranking.place_docs d join public.places p on p.id = d.place_id where d.place_id = pid), false)
$$;
create or replace function ranking.event_id_breaks(eid uuid, c ranking.ctx) returns boolean
language sql stable parallel safe as $$
  select coalesce((select ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
                     from public.events e
                     left join ranking.event_docs d on d.event_id = e.id
                     left join public.places vp on vp.id = e.place_id
                     left join ranking.place_docs vd on vd.place_id = e.place_id
                    where e.id = eid), false)
$$;

-- Pools --------------------------------------------------------------------------------------------------
-- Live places in the city that pass every hard limit, with distance, taste and momentum. Plain SQL so
-- the planner inlines it into each feed.

create or replace function ranking.place_pool(c ranking.ctx, radius_km float8)
returns table (d ranking.pdoc, p ranking.prow, km float8, taste real, unconf boolean, m ranking.momentum)
language sql stable as $$
  select row(d.place_id, d.city_id, d.area_id, d.category, d.subcategory, d.location, d.name_norm, d.features, d.feat_sv, d.tag_slugs, d.tag_strength, d.diet_yes, d.diet_no, d.allergen_safe, d.allergen_unsafe, d.week_open, d.specials, d.own_rating, d.take_count, d.quality, d.source_label, d.is_bulk)::ranking.pdoc,
         row(p.id, p.name, p.category, p.subcategory, p.location, p.area_id, p.city_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.booking_method, p.is_claimed, p.age_limit, p.group_capacity, p.first_seen, p.last_seen, p.last_verified, p.confidence, p.opens_on, p.listing_status)::ranking.prow,
         extensions.st_distance(p.location, c.origin) / 1000, ranking.taste_of(d.feat_sv, c),
         (cardinality(c.diets) > 0 and not (c.diets <@ d.diet_yes)) or (cardinality(c.allergies) > 0 and not (c.allergies <@ d.allergen_safe)),
         m
  from ranking.place_docs d
  join public.places p on p.id = d.place_id
  left join ranking.momentum m on m.kind = 'place' and m.id = d.place_id
  where d.city_id = c.city_id and p.listing_status = 'live' and p.status in ('open', 'unverified')
    and (radius_km is null or ranking.within(d.location, c.origin, radius_km * 1000))
    and not ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
$$;

create or replace function ranking.event_pool(c ranking.ctx, from_t timestamptz, to_t timestamptz)
returns table (d ranking.edoc, e ranking.erow, km float8, taste real, m ranking.momentum)
language sql stable as $$
  select row(d.event_id, d.city_id, d.place_id, d.area_id, d.category, d.subcategories, d.location, d.starts_at, d.ends_at, d.name_norm, d.features, d.feat_sv, d.organiser_norm, d.organiser_events, d.source_reliability)::ranking.edoc,
         row(e.id, e.title, e.category, e.subcategories, e.place_id, e.venue_text, e.starts_at, e.ends_at, e.time_zone, e.price_from_minor, e.currency, e.ticket_url, e.status, e.label, e.confidence, e.last_checked, e.first_seen, e.age_limit, e.organiser_name, e.series_id, e.listing_status, vp.age_limit)::ranking.erow,
         case when d.location is null then null else extensions.st_distance(d.location, c.origin) / 1000 end,
         ranking.taste_of(d.feat_sv, c), m
  from ranking.event_docs d
  join public.events e on e.id = d.event_id
  left join public.places vp on vp.id = e.place_id
  left join ranking.place_docs vd on vd.place_id = e.place_id
  left join ranking.momentum m on m.kind = 'event' and m.id = d.event_id
  where d.city_id = c.city_id and e.listing_status = 'live' and e.status <> 'cancelled'
    and d.starts_at < to_t and coalesce(d.ends_at, d.starts_at + interval '3 hours') > from_t
    -- An event at a place that is not live (taken down, purged) is not shown.
    and (e.place_id is null or vp.listing_status = 'live')
    and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
$$;

create or replace function ranking.event_flags(d ranking.edoc, e ranking.erow, c ranking.ctx, stale_h integer, stale_days integer) returns text[]
language sql immutable parallel safe as $$
  select array_remove(array[
    case when e.status = 'sold_out' then 'sold_out' end,
    case when e.status in ('postponed', 'moved', 'expected') then e.status end,
    case when greatest(e.age_limit, e.venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,
    case when e.label = 'unconfirmed' then 'unconfirmed' end,
    case when e.starts_at < c.at + make_interval(days => stale_days)
              and (e.last_checked is null or e.last_checked < c.at - make_interval(hours => stale_h)) then 'not_rechecked' end
  ], null)
$$;

-- Local times: the end of tonight (05:00 the next morning) and this weekend (Friday 17:00 to Sunday
-- night) in the city's time zone.
create or replace function ranking.tonight_end(at timestamptz, tz text) returns timestamptz
language sql immutable parallel safe as $$
  select ((case when extract(hour from at at time zone tz) < 5 then (at at time zone tz)::date
                else (at at time zone tz)::date + 1 end) + time '05:00') at time zone tz
$$;

create or replace function ranking.weekend(at timestamptz, tz text, out starts timestamptz, out ends timestamptz)
language sql immutable parallel safe as $$
  with d as (select (at at time zone tz)::date as today, extract(isodow from at at time zone tz)::int as dow)
  -- Monday to Thursday: the coming Friday 17:00. Friday to Sunday: this Friday 17:00, or now if later
  -- (so Saturday and Sunday daytime stay in). Ends at Monday 00:00.
  select greatest(at, ((d.today + (5 - d.dow)) + time '17:00') at time zone tz),
         ((d.today + (7 - d.dow)) + 1 + time '00:00') at time zone tz
  from d
$$;

-- The feeds ------------------------------------------------------------------------------------------------
-- feed: for_you | friends | nearby | trending | collections | right_now | events_tonight | new_this_week |
--       opening_soon | this_weekend | business_this_month | deals
-- req: the context keys (at, city, lat, lng, plan_id, limits, travel) plus per feed: limit (max 300),
--      radius_km (nearby), max_travel_min (right_now), include_weekend (events_tonight),
--      collection_id or occasion (collections).

create or replace function ranking.feed(viewer uuid, feed text, req jsonb)
returns table (kind text, id uuid, score real, parts jsonb, flags text[], reason jsonb, display jsonb, mix jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  c ranking.ctx := ranking.context(viewer, req);
  r jsonb := coalesce(req, '{}'::jsonb);
  fc jsonb := coalesce(private.config_value('ranking.feeds', c.city_id), '{}'::jsonb);
  tc jsonb := coalesce(private.config_value('ranking.trending', c.city_id), '{}'::jsonb);
  stale jsonb := coalesce(private.config_value('stale', c.city_id), '{}'::jsonb);
  w jsonb;
  lim integer := least(greatest(coalesce(ranking.as_num(r ->> 'limit'), 100), 1), 300)::int;
  min_users integer := coalesce((tc ->> 'min_users')::int, 15);
  mscale real := coalesce((tc ->> 'scale')::real, 2);
  pool_km float8 := coalesce((fc ->> 'pool_radius_km')::float8, 20);
  new_days integer := coalesce((fc ->> 'new_place_days')::int, 30);
  stale_h integer := coalesce((stale ->> 'event_recheck_h')::int, 48);
  stale_days integer := coalesce((stale ->> 'event_start_within_days')::int, 3);
  local_today date := (c.at at time zone c.tz)::date;
  lw jsonb := coalesce(private.config_value('ranking.weights.lists', c.city_id), '{}'::jsonb);
  new_conf real := coalesce((private.config_value('feeds.new_this_week_min_confidence', c.city_id) #>> '{}')::real, 0.8);
  cold boolean;
  wk record;
begin
  case feed

  -- For You: places, events and lists for this person's taste and moment. --------------------------
  when 'for_you' then
    cold := c.actions < coalesce((fc ->> 'cold_start_actions')::int, 3) or not c.personal;
    w := coalesce(private.config_value(case when cold then 'ranking.weights.for_you_cold' else 'ranking.weights.for_you' end, c.city_id), '{}'::jsonb);
    return query
    with curated as (
      select distinct ranking.as_uuid(it ->> 'place_id') as place_id
        from public.curated_collections cc,
             jsonb_array_elements(case when jsonb_typeof(cc.items) = 'array' then cc.items else '[]'::jsonb end) it
       where cc.published and cc.city_id = c.city_id and jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'place_id') is not null
    ),
    mine as (
      select x.place_id,
             bool_or(x.what = 'save') as saved, max(x.day) filter (where x.what in ('visit', 'take')) as last_been
      from (select s.place_id, 'save' as what, null::date as day from public.saves s where s.user_id = c.viewer and s.place_id is not null
            union all select v.place_id, 'visit', v.visit_date from public.visits v where v.user_id = c.viewer and v.place_id is not null
            union all select k.place_id, 'take', k.created_at::date from public.takes k where k.author_id = c.viewer and k.place_id is not null) x
      group by x.place_id
    ),
    bubble as (
      select z.place_id, count(distinct z.who) as n from (
        select k.place_id, k.author_id as who from public.takes k
          join public.follows f on f.follower_id = c.viewer and f.followed_id = k.author_id
         where k.overall >= 4 and k.status = 'live' and k.deleted_at is null and k.place_id is not null
           and k.created_at > c.at - interval '180 days' and ranking.can_see(c.viewer, k.author_id, 'takes')
        union
        select v.place_id, v.user_id from public.visits v
          join public.follows f on f.follower_id = c.viewer and f.followed_id = v.user_id
         where v.shared and v.place_id is not null and v.visit_date > (c.at - interval '180 days')::date
           and ranking.can_see(c.viewer, v.user_id, 'visits')) z
      where c.viewer is not null
      group by z.place_id
    ),
    -- Meaning: the 100 places closest to the person's taste vector get a lift of up to 0.2 on taste.
    -- The embeddings job works them out (ranking.refresh_taste_neighbours); For You only reads them.
    -- Everyone else is matched on features alone.
    near_taste as (
      select tn.place_id, greatest(0, tn.sim)::real as sim from ranking.taste_neighbours tn
       where c.personal and tn.user_id = c.viewer
    ),
    -- Two stages, so the cost stays flat as the city grows: candidates by index first (the 2,500
    -- nearest within reach, team picks, friends' places, the taste-vector neighbours, new places and
    -- rising places), then the full score for those only.
    cand as (
      select x from ranking.nearest_places(c, pool_km, 2500) x
      union select place_id from curated
      union select place_id from bubble
      union select place_id from near_taste
      union select p.id from public.places p join ranking.place_docs nd on nd.place_id = p.id and not nd.is_bulk
             where p.city_id = c.city_id and p.listing_status = 'live' and p.first_seen > c.at - make_interval(days => new_days)
      union select m.id from ranking.momentum m
             where m.kind = 'place' and m.city_id = c.city_id and not m.held and m.users >= min_users and m.momentum > 0
    ),
    pool as materialized (select * from ranking.place_pool(c, null) x where (x.d).place_id in (select cand.x from cand)),
    places as (
      select pl.d, pl.p, pl.km,
             case when nt.sim is null then pl.taste else least(1, coalesce(pl.taste, 0) + 0.2 * nt.sim)::real end as taste,
             pl.unconf, pl.m,
             least(1, coalesce(b.n, 0) / 2.0)::real as bubble,
             (0.4 * coalesce(case ranking.open_from((pl.d).week_open, (pl.d).specials, c.week_min, 60, c.at, c.tz) when true then 1 when false then 0 end, 0.5)
              + 0.4 * greatest(0, 1 - coalesce(ranking.travel_min(pl.km, c), 60) / 60))::real as context,
             case when mi.place_id is null then 1
                  when mi.last_been is null then 0.4
                  when mi.last_been > (c.at - interval '60 days')::date then 0.1 else 0.5 end::real as novelty,
             ranking.momentum01(pl.m, min_users, mscale) as mom,
             cu.place_id is not null as is_curated,
             (pl.p).first_seen > c.at - make_interval(days => new_days) and not (pl.d).is_bulk as is_new
      from pool pl
      left join near_taste nt on nt.place_id = (pl.d).place_id
      left join bubble b on b.place_id = (pl.d).place_id
      left join mine mi on mi.place_id = (pl.d).place_id
      left join curated cu on cu.place_id = (pl.d).place_id
    ),
    scored_places as (
      select x.*,
             (coalesce((w ->> 'taste')::real, 0.3) * coalesce(x.taste, 0.5)
              + coalesce((w ->> 'bubble')::real, 0.2) * x.bubble
              + coalesce((w ->> 'context')::real, 0.15) * x.context
              + coalesce((w ->> 'quality')::real, 0.15) * (x.d).quality
              + coalesce((w ->> 'novelty')::real, 0.1) * x.novelty
              + coalesce((w ->> 'momentum')::real, 0.1) * x.mom
              + case when x.is_curated then coalesce((w ->> 'curated_boost')::real, 0) else 0 end
              - case when x.unconf then 0.1 else 0 end)::real as total
      from places x
    ),
    events as (
      select ev.d, ev.e, ev.km, ev.taste, ranking.momentum01(ev.m, min_users, mscale) as mom
      from ranking.event_pool(c, c.at, c.at + interval '7 days') ev
    ),
    scored_events as (
      select y.*,
             (coalesce((w ->> 'taste')::real, 0.3) * coalesce(y.taste, 0.5)
              + coalesce((w ->> 'context')::real, 0.15)
                * (0.5 * greatest(0, 1 - extract(epoch from ((y.e).starts_at - c.at)) / 86400 / 7)
                   + 0.5 * greatest(0, 1 - coalesce(ranking.travel_min(y.km, c), 60) / 60))
              + coalesce((w ->> 'quality')::real, 0.15) * case (y.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
              + coalesce((w ->> 'novelty')::real, 0.1)
              + coalesce((w ->> 'momentum')::real, 0.1) * y.mom
              - case when (y.e).status = 'sold_out' then 0.15 else 0 end)::real as total
      from events y
    ),
    lists as (
      select 'curated' as src, cc.id, cc.title, null::uuid as owner_id, cc.updated_at, false as paid_partnership,
             array(select ranking.as_uuid(it ->> 'place_id') from jsonb_array_elements(cc.items) it
                   where jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'place_id') is not null) as items
        from public.curated_collections cc where cc.published and cc.city_id = c.city_id and jsonb_typeof(cc.items) = 'array'
      union all
      select 'list', co.id, co.title, co.owner_id, co.updated_at, co.paid_partnership,
             array(select ci.place_id from public.collection_items ci where ci.collection_id = co.id and ci.place_id is not null)
        from public.collections co
       -- A list needs at least 5 places, with a note on each (docs/product/05).
       where co.is_public
         and (select count(*) from public.collection_items ci where ci.collection_id = co.id) >= coalesce((fc ->> 'list_min_items')::int, 5)
         and not exists (select 1 from public.collection_items ci where ci.collection_id = co.id and (ci.note is null or btrim(ci.note) = ''))
         and (c.viewer is null or not private.is_blocked_between(co.owner_id, c.viewer))
    ),
    scored_lists as (
      select l.*, q.avg_q, q.avg_t, q.n,
             (coalesce((lw ->> 'quality')::real, 0.35) * coalesce(q.avg_q, 0.5) + coalesce((lw ->> 'taste')::real, 0.30) * coalesce(q.avg_t, 0.5)
              + coalesce((lw ->> 'social')::real, 0.20) * case when exists (select 1 from public.follows f where f.follower_id = c.viewer and f.followed_id = l.owner_id) then 1 else 0 end
              + coalesce((lw ->> 'freshness')::real, 0.15) * case when l.updated_at > c.at - interval '60 days' then 1 else 0 end)::real as total
      from lists l
      cross join lateral (select avg((pp.d).quality) as avg_q, avg(pp.taste) as avg_t, count(*) as n
                          from ranking.place_pool(c, null) pp where (pp.d).place_id = any (l.items)) q
      where q.n > 0
    )
    (select 'place'::text, (s.p).id, s.total,
            jsonb_strip_nulls(jsonb_build_object('taste', round(s.taste::numeric, 3), 'bubble', round(s.bubble::numeric, 3),
              'context', round(s.context::numeric, 3), 'quality', round(((s.d).quality)::numeric, 3), 'novelty', s.novelty,
              'momentum', round(s.mom::numeric, 3), 'cold_start', cold,
              'cold_start_reason', case when not cold then null when not c.personal and c.actions >= coalesce((fc ->> 'cold_start_actions')::int, 3)
                                        then 'not_personal' else 'new_user' end)),
            ranking.place_flags(s.d, s.p, c),
            jsonb_strip_nulls(jsonb_build_object('bubble_people', case when s.bubble > 0 then round(s.bubble * 2) end,
              'curated', case when s.is_curated then true end, 'new_place', case when s.is_new then true end)),
            ranking.place_display(s.d, s.p, c),
            jsonb_build_object('category', (s.p).category, 'new_to_viewer', s.novelty >= 0.9, 'new_place', s.is_new,
              'curated', s.is_curated, 'outside_top3', not ((s.p).category = any (coalesce(c.top_categories, '{}'))),
              'cat_weight', coalesce((c.feats ->> ('cat:' || (s.p).category))::real, 0))
     from scored_places s order by s.total desc, (s.p).id limit greatest(lim, 150))
    union all
    (select 'event', (s.e).id, s.total,
            jsonb_strip_nulls(jsonb_build_object('taste', round(s.taste::numeric, 3), 'momentum', round(s.mom::numeric, 3))),
            ranking.event_flags(s.d, s.e, c, stale_h, stale_days), '{}'::jsonb,
            ranking.event_display(s.d, s.e, c),
            jsonb_build_object('category', (s.e).category, 'new_to_viewer', true, 'new_place', false, 'curated', false,
              'outside_top3', not ((s.e).category = any (coalesce(c.top_categories, '{}'))),
              'cat_weight', coalesce((c.feats ->> ('cat:' || (s.e).category))::real, 0))
     from scored_events s order by s.total desc, (s.e).id limit 30)
    union all
    (select 'list', s.id, s.total,
            jsonb_build_object('quality', round(s.avg_q::numeric, 3), 'taste', round(s.avg_t::numeric, 3)), '{}'::text[],
            jsonb_build_object('source', s.src),
            -- A paid list always says so (docs/product/05 anti-gaming).
            jsonb_build_object('title', s.title, 'places', s.n, 'kind', s.src, 'paid_partnership', s.paid_partnership),
            jsonb_build_object('category', 'list', 'new_to_viewer', false, 'new_place', false, 'curated', s.src = 'curated',
              'outside_top3', false, 'author', s.owner_id)
     from scored_lists s order by s.total desc, s.id limit 10);

  -- Friends (Seen): what people you follow did, as far as each of them allows. -----------------------
  when 'friends' then
    w := coalesce(private.config_value('ranking.weights.friends', c.city_id), '{}'::jsonb);
    if c.viewer is null then
      return;
    end if;
    if not exists (select 1 from public.follows f where f.follower_id = c.viewer) then
      -- Cold start: "People with your taste": public Takes by trusted local reviewers.
      return query
      select 'take'::text, k.id,
             (0.5 * coalesce(ranking.taste_of(d.feat_sv, c), 0.5) + 0.3 * d.quality
              + 0.2 * greatest(0, 1 - extract(epoch from (c.at - k.created_at)) / 86400 / 30))::real,
             jsonb_build_object('quality', round(d.quality::numeric, 3)),
             ranking.place_flags(ranking.pdoc_by_id(p.id), ranking.prow_by_id(p.id), c),
             jsonb_build_object('cold_start', 'no_follows', 'prompt', 'start_plan', 'why', 'people_with_your_taste'),
             jsonb_strip_nulls(jsonb_build_object('author_id', k.author_id, 'author', u.first_name, 'place_id', p.id,
               'place', p.name, 'overall', k.overall, 'text', left(k.body, 280), 'tags', to_jsonb(k.tags),
               'verification', k.verification_level, 'posted_at', k.created_at, 'area', (select a.name from public.areas a where a.id = p.area_id))),
             jsonb_build_object('category', p.category, 'author', k.author_id)
      from public.takes k
      join public.users u on u.id = k.author_id
      join public.user_profiles pr on pr.user_id = k.author_id
      join public.places p on p.id = k.place_id and p.listing_status = 'live' and p.city_id = c.city_id
      join ranking.place_docs d on d.place_id = p.id
      where k.status = 'live' and k.deleted_at is null and k.author_id <> c.viewer
        and u.trust_score >= coalesce((fc ->> 'trusted_reviewer')::real, 0.8) and u.status = 'active'
        -- Only people who show up in public (B08's public_profiles): members, not hidden, not leaving.
        and u.kind = 'member' and u.deleted_at is null
        and not coalesce((pr.privacy ->> 'hide_from_search')::boolean, false)
        and coalesce(pr.privacy ->> 'takes', 'everyone') = 'everyone'
        and not ranking.place_id_breaks(p.id, c)
        and not private.is_blocked_between(k.author_id, c.viewer)
        and k.created_at > c.at - interval '60 days' and k.created_at <= c.at
      order by 3 desc, k.id
      limit lim;
      return;
    end if;
    return query
    with follows as (
      select f.followed_id as who,
             case when exists (select 1 from public.follows b where b.follower_id = f.followed_id and b.followed_id = c.viewer)
                    or exists (select 1 from public.plan_members m1 join public.plan_members m2 on m2.plan_id = m1.plan_id
                               join public.plans pl on pl.id = m1.plan_id
                               where m1.user_id = c.viewer and m2.user_id = f.followed_id and m1.state = 'in' and m2.state = 'in'
                                 and pl.status = 'happened' and pl.plan_date > (c.at - interval '180 days')::date)
                  then 1.0 else 0.6 end::real as closeness
      from public.follows f
      where f.follower_id = c.viewer and not private.is_blocked_between(f.followed_id, c.viewer)
    ),
    engaged as (
      select tr.take_id, count(distinct tr.user_id) as n
      from public.take_reactions tr join follows fo on fo.who = tr.user_id
      where tr.created_at > c.at - make_interval(days => coalesce((fc ->> 'friends_engaged_days')::int, 7))
      group by tr.take_id
    ),
    items as (
      select 'take'::text as kind, k.id, k.author_id as who, k.created_at as at, k.place_id, k.event_id,
             jsonb_strip_nulls(jsonb_build_object('overall', k.overall, 'text', left(k.body, 280), 'tags', to_jsonb(k.tags),
               'verification', k.verification_level)) as body,
             coalesce(en.n, 0) as engaged
      from public.takes k join follows fo on fo.who = k.author_id
      left join engaged en on en.take_id = k.id
      where k.status = 'live' and k.deleted_at is null and k.created_at <= c.at
        and ranking.can_see(c.viewer, k.author_id, 'takes')
        and (k.created_at > c.at - make_interval(days => coalesce((fc ->> 'friends_days')::int, 14)) or coalesce(en.n, 0) > 0)
      union all
      select 'visit', v.id, v.user_id, (v.visit_date + time '20:00') at time zone c.tz, v.place_id, v.event_id,
             jsonb_build_object('visit_date', v.visit_date, 'evidence', v.evidence), 0
      from public.visits v join follows fo on fo.who = v.user_id
      where v.shared and v.visit_date <= (c.at at time zone c.tz)::date
        and v.visit_date > (c.at - make_interval(days => coalesce((fc ->> 'friends_days')::int, 14)))::date
        and ranking.can_see(c.viewer, v.user_id, 'visits')
      union all
      select 'list', co.id, co.owner_id, co.updated_at, null, null,
             jsonb_build_object('title', co.title, 'paid_partnership', co.paid_partnership), 0
      from public.collections co join follows fo on fo.who = co.owner_id
      where co.is_public and co.updated_at > c.at - make_interval(days => coalesce((fc ->> 'friends_days')::int, 14))
        and co.updated_at <= c.at
    ),
    scored as (
      select i.*, fo.closeness, d.feat_sv, d.quality, p.name as place_name, p.category as place_category,
             e.title as event_title, e.category as event_category,
             exp(-greatest(0, extract(epoch from (c.at - i.at))) / 86400 / 7)::real as fresh,
             least(1, i.engaged / 3.0)::real as eng
      from items i join follows fo on fo.who = i.who
      left join public.places p on p.id = i.place_id
      left join ranking.place_docs d on d.place_id = i.place_id
      left join public.events e on e.id = i.event_id
      where (i.place_id is null or p.listing_status = 'live')
        and (i.event_id is null or e.listing_status = 'live')
        -- Hard limits apply here too: a friend's Take on an 18+ bar is not shown to someone under 18.
        and (i.place_id is null or not ranking.place_id_breaks(i.place_id, c))
        and (i.event_id is null or not ranking.event_id_breaks(i.event_id, c))
    )
    select s.kind, s.id,
           (coalesce((w ->> 'social')::real, 0.4) * s.closeness
            + coalesce((w ->> 'freshness')::real, 0.2) * s.fresh
            + coalesce((w ->> 'taste')::real, 0.15) * coalesce(case when s.feat_sv is not null then ranking.taste_of(s.feat_sv, c) end, 0.5)
            + coalesce((w ->> 'quality')::real, 0.15) * coalesce(s.quality, 0.5)
            + coalesce((w ->> 'engagement')::real, 0.1) * s.eng)::real,
           jsonb_build_object('social', s.closeness, 'freshness', round(s.fresh::numeric, 3), 'engagement', round(s.eng::numeric, 3)),
           case when s.place_id is not null then ranking.place_flags(ranking.pdoc_by_id(s.place_id), ranking.prow_by_id(s.place_id), c) else '{}'::text[] end,
           jsonb_build_object('why', case when s.closeness >= 1 then 'close_friend' else 'you_follow' end),
           jsonb_strip_nulls(s.body || jsonb_build_object('author_id', s.who,
             'author', (select u.first_name from public.users u where u.id = s.who),
             'place_id', s.place_id, 'place', s.place_name, 'event_id', s.event_id, 'event', s.event_title, 'posted_at', s.at)),
           jsonb_build_object('category', coalesce(s.place_category, s.event_category, 'list'), 'author', s.who)
    from scored s
    order by 3 desc, s.id
    limit lim;

  -- Nearby: places around you by fit and distance. -----------------------------------------------------
  when 'nearby' then
    w := coalesce(private.config_value('ranking.weights.nearby', c.city_id), '{}'::jsonb);
    return query
    with pool as (select * from ranking.place_pool(c, null) x
                  where (x.d).place_id in (select ranking.nearest_places(c, greatest(0.1, coalesce(ranking.as_num(r ->> 'radius_km'), (fc ->> 'nearby_radius_km')::float8, 3)), 2500)))
    select 'place'::text, (s.p).id,
           (coalesce((w ->> 'distance')::real, 0.35) * greatest(0, 1 - s.km / greatest(0.1, coalesce(ranking.as_num(r ->> 'radius_km'), (fc ->> 'nearby_radius_km')::float8, 3)))
            + coalesce((w ->> 'taste')::real, 0.25) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'quality')::real, 0.2) * (s.d).quality
            + coalesce((w ->> 'open_now')::real, 0.1) * coalesce(case ranking.open_from((s.d).week_open, (s.d).specials, c.week_min, 30, c.at, c.tz) when true then 1 when false then 0 end, 0.5)
            + coalesce((w ->> 'freshness')::real, 0.1) * ranking.freshness(coalesce((s.p).last_verified, (s.p).last_seen), c.at)
            - case when s.unconf then 0.1 else 0 end)::real,
           jsonb_build_object('distance_km', round(s.km::numeric, 2), 'taste', round(s.taste::numeric, 3), 'quality', round(((s.d).quality)::numeric, 3)),
           ranking.place_flags(s.d, s.p, c),
           jsonb_build_object('from', c.origin_kind),
           ranking.place_display(s.d, s.p, c),
           jsonb_build_object('category', (s.p).category, 'new_place', (s.p).first_seen > c.at - make_interval(days => new_days) and not (s.d).is_bulk,
             'new_to_viewer', true)
    from pool s
    order by 3 desc, 2
    limit lim;

  -- Trending: rising this week in the city. ------------------------------------------------------------
  when 'trending' then
    return query
    (select 'place'::text, (s.p).id, ranking.momentum01(s.m, min_users, mscale),
            jsonb_build_object('momentum', round(((s.m).momentum)::numeric, 3), 'people', (s.m).users,
                               'this_week', (s.m).week_score, 'expected', round(((s.m).expected)::numeric, 2)),
            ranking.place_flags(s.d, s.p, c), '{}'::jsonb, ranking.place_display(s.d, s.p, c),
            jsonb_build_object('category', (s.p).category)
     from ranking.place_pool(c, null) s
     where (s.d).place_id in (select m.id from ranking.momentum m where m.kind = 'place' and m.city_id = c.city_id
                                and not m.held and m.users >= min_users and m.momentum > 0)
     order by 3 desc, 2 limit lim)
    union all
    (select 'event', (s.e).id, ranking.momentum01(s.m, min_users, mscale),
            jsonb_build_object('momentum', round(((s.m).momentum)::numeric, 3), 'people', (s.m).users),
            ranking.event_flags(s.d, s.e, c, stale_h, stale_days), '{}'::jsonb, ranking.event_display(s.d, s.e, c),
            jsonb_build_object('category', (s.e).category)
     from ranking.event_pool(c, c.at, c.at + interval '14 days') s
     where ranking.momentum01(s.m, min_users, mscale) > 0
     order by 3 desc, 2 limit lim)
    order by 3 desc, 2
    limit lim;

  -- Occasion collections: the list of collections, or the places in one. ---------------------------------
  when 'collections' then
    w := coalesce(private.config_value('ranking.weights.collection', c.city_id), '{}'::jsonb);
    if nullif(r ->> 'collection_id', '') is null and nullif(r ->> 'occasion', '') is null then
      return query
      select 'list'::text, cc.id,
             (0.5 * coalesce(avg(pp.taste), 0.5) + 0.5 * coalesce(avg((pp.d).quality), 0.5))::real,
             jsonb_build_object('places', count(pp.p)), '{}'::text[],
             jsonb_build_object('occasion', cc.occasion),
             jsonb_build_object('title', cc.title, 'occasion', cc.occasion, 'places', count(pp.p), 'kind', 'curated'),
             jsonb_build_object('category', 'list')
      from (select cc.id, cc.title, cc.occasion, ranking.as_uuid(it ->> 'place_id') as place_id
              from public.curated_collections cc
              cross join lateral jsonb_array_elements(case when jsonb_typeof(cc.items) = 'array' then cc.items else '[]'::jsonb end) it
             where cc.published and cc.city_id = c.city_id and jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'place_id') is not null) cc
      join ranking.place_pool(c, null) pp on (pp.d).place_id = cc.place_id
      group by cc.id, cc.title, cc.occasion
      order by 3 desc, 2
      limit lim;
      return;
    end if;
    return query
    with col as (
      select cc.id, coalesce(nullif(r ->> 'occasion', ''), cc.occasion) as occasion,
             array(select ranking.as_uuid(it ->> 'place_id') from jsonb_array_elements(cc.items) it
                   where jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'place_id') is not null) as items
        from public.curated_collections cc
       where cc.published and cc.id = ranking.as_uuid(r ->> 'collection_id') and jsonb_typeof(cc.items) = 'array'
      union all
      select co.id, null, array(select ci.place_id from public.collection_items ci where ci.collection_id = co.id and ci.place_id is not null)
        from public.collections co
       where co.is_public and co.id = ranking.as_uuid(r ->> 'collection_id')
         and (c.viewer is null or not private.is_blocked_between(co.owner_id, c.viewer))
      union all
      select null::uuid, r ->> 'occasion', null::uuid[] where ranking.as_uuid(r ->> 'collection_id') is null
    ),
    pool as (
      select s.*, col.occasion,
             case when col.occasion is null then null
                  when (s.d).tag_strength ? col.occasion
                       and coalesce(((s.d).take_count * ((s.d).tag_strength ->> col.occasion)::real), 0) >= coalesce((fc ->> 'tag_min_takes')::real, 2)
                  then ((s.d).tag_strength ->> col.occasion)::real
                  when col.occasion = any ((s.d).tag_slugs) then 0.3
                  else 0 end::real as strength
      from col cross join lateral ranking.place_pool(c, null) s
      where (col.items is not null and (s.d).place_id = any (col.items))
         or (col.items is null and col.occasion = any ((s.d).tag_slugs))
    )
    select 'place'::text, (s.p).id,
           (coalesce((w ->> 'tag_strength')::real, 0.4) * coalesce(s.strength, 0.5)
            + coalesce((w ->> 'quality')::real, 0.3) * (s.d).quality
            + coalesce((w ->> 'taste')::real, 0.2) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'momentum')::real, 0.1) * ranking.momentum01(s.m, min_users, mscale)
            - case when s.unconf then 0.1 else 0 end)::real,
           jsonb_build_object('tag_strength', round(s.strength::numeric, 3), 'quality', round(((s.d).quality)::numeric, 3), 'taste', round(s.taste::numeric, 3)),
           ranking.place_flags(s.d, s.p, c),
           jsonb_strip_nulls(jsonb_build_object('occasion', s.occasion, 'quote',
             (select jsonb_build_object('take_id', k.id, 'text', left(k.body, 140))
                from public.takes k
               where k.place_id = (s.p).id and k.status = 'live' and k.deleted_at is null and s.occasion = any (k.tags)
                 and k.body is not null and ranking.can_see(c.viewer, k.author_id, 'takes')
               order by k.created_at desc limit 1))),
           ranking.place_display(s.d, s.p, c),
           jsonb_build_object('category', (s.p).category)
    from pool s
    order by 3 desc, 2
    limit lim;

  -- Right Now: open for the next 90 minutes, easy to walk in or book within the hour, close by. ----------
  when 'right_now' then
    w := coalesce(private.config_value('ranking.weights.right_now', c.city_id), '{}'::jsonb);
    return query
    with pool as (
      select s.*, ranking.open_from((s.d).week_open, (s.d).specials, c.week_min, coalesce((fc ->> 'right_now_open_min')::int, 90), c.at, c.tz) as open90,
             ranking.travel_min(s.km, c) as travel, st.reply_median_min
      -- Only as far as the travel limit allows, so the location index does the narrowing.
      from ranking.place_pool(c, null) s
      left join public.place_stats st on st.place_id = (s.d).place_id
      where (s.d).place_id in (select ranking.nearest_places(c, greatest(0.5, (coalesce(ranking.clamp(ranking.as_num(r ->> 'max_travel_min'), 1, 600)::real, (fc ->> 'right_now_travel_min')::real, 30)
                                                 - 2 * c.overhead_min) * c.speed_kmh / 60 / c.detour), 2500))
        and ((s.p).booking_method in ('walk_in', 'call')
             or ((s.p).booking_method in ('whatsapp', 'partner', 'tickets') and coalesce(st.reply_median_min, 30) <= 60))
    )
    select 'place'::text, (s.p).id,
           (coalesce((w ->> 'space')::real, 0.35) * 0.5
            + coalesce((w ->> 'travel')::real, 0.25) * greatest(0, 1 - s.travel / 60)
            + coalesce((w ->> 'taste')::real, 0.25) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'quality')::real, 0.15) * (s.d).quality
            - case when s.open90 is null then coalesce((w ->> 'unknown_hours_penalty')::real, 0.15) else 0 end
            - case when s.unconf then 0.1 else 0 end)::real,
           jsonb_build_object('travel_min', round(s.travel::numeric), 'taste', round(s.taste::numeric, 3), 'quality', round(((s.d).quality)::numeric, 3)),
           ranking.place_flags(s.d, s.p, c) || array['no_live_info'],
           jsonb_build_object('space', 'unknown', 'hours', case when s.open90 then 'open' else 'not_confirmed' end,
                              'walk_in', (s.p).booking_method = 'walk_in'),
           ranking.place_display(s.d, s.p, c),
           jsonb_build_object('category', (s.p).category)
    from pool s
    where s.travel <= coalesce(ranking.clamp(ranking.as_num(r ->> 'max_travel_min'), 1, 600)::real, (fc ->> 'right_now_travel_min')::real, 30)
      and (s.open90 or (s.open90 is null and coalesce((fc ->> 'right_now_unknown_hours')::boolean, true)))
    order by (s.open90 is null), 3 desc, 2
    limit lim;

  -- Events tonight (and this weekend): coverage first; ranking only orders. --------------------------
  when 'events_tonight', 'this_weekend' then
    w := coalesce(private.config_value('ranking.weights.events', c.city_id), '{}'::jsonb);
    select * into wk from ranking.weekend(c.at, c.tz);
    return query
    with win as (
      select case when feed = 'this_weekend' then wk.starts else c.at end as f,
             case when feed = 'this_weekend' then wk.ends
                  when coalesce(r ->> 'include_weekend' = 'true', false) then greatest(wk.ends, ranking.tonight_end(c.at, c.tz))
                  else ranking.tonight_end(c.at, c.tz) end as t
    ),
    social as (
      select coalesce(pi.event_id, pi.place_id) as target, count(distinct pi.plan_id) as n
      from public.pitches pi join public.plan_members m on m.plan_id = pi.plan_id and m.user_id = c.viewer
      where pi.status = 'active' and c.viewer is not null
      group by 1
    ),
    ev as (
      select s.*, coalesce(so.n, 0) as plans, ranking.travel_min(s.km, c) as travel
      from win cross join lateral ranking.event_pool(c, win.f, win.t) s
      left join social so on so.target = (s.e).id
    )
    (select 'event'::text, (s.e).id,
           (coalesce((w ->> 'taste')::real, 0.3) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'social')::real, 0.25) * least(1, s.plans)
            + coalesce((w ->> 'travel')::real, 0.2) * coalesce(greatest(0, 1 - s.travel / 60), 0.5)
            + coalesce((w ->> 'momentum')::real, 0.15) * ranking.momentum01(s.m, min_users, mscale)
            + coalesce((w ->> 'price')::real, 0.1) * case when coalesce((s.e).price_from_minor, 0) = 0 then 1
                                                            when c.usual_spend is null then 0.5
                                                            else greatest(0, least(1, 2 - (s.e).price_from_minor::real / c.usual_spend)) end
            - case when 'not_rechecked' = any (ranking.event_flags(s.d, s.e, c, stale_h, stale_days)) then coalesce((w ->> 'stale_penalty')::real, 0.2) else 0 end
            - case when (s.e).label = 'unconfirmed' then 0.1 else 0 end)::real,
           jsonb_build_object('taste', round(s.taste::numeric, 3), 'in_your_plans', s.plans,
                              'momentum', round(ranking.momentum01(s.m, min_users, mscale)::numeric, 3)),
           ranking.event_flags(s.d, s.e, c, stale_h, stale_days),
           jsonb_build_object('window', feed),
           ranking.event_display(s.d, s.e, c),
           jsonb_build_object('category', (s.e).category, 'sold_out', (s.e).status = 'sold_out',
             'outside_top3', not ((s.e).category = any (coalesce(c.top_categories, '{}'))),
             'cat_weight', coalesce((c.feats ->> ('cat:' || (s.e).category))::real, 0))
     from ev s order by 3 desc, 2 limit lim)
    union all
    -- This weekend also carries offers on Friday to Sunday (brunches, staycations, getaway deals).
    (select 'deal', dl.id,
            (0.4 * coalesce(pp.taste, 0.5) + 0.3 * (pp.d).quality + 0.3 * greatest(0, 1 - coalesce(ranking.travel_min(pp.km, c), 60) / 60))::real,
            jsonb_build_object('taste', round(pp.taste::numeric, 3)),
            ranking.place_flags(pp.d, pp.p, c) || array['offer'],
            jsonb_build_object('valid_to', dl.valid_to),
            ranking.place_display(pp.d, pp.p, c) || jsonb_build_object('deal_title', dl.title, 'terms', dl.terms, 'valid_to', dl.valid_to, 'place_id', (pp.p).id),
            jsonb_build_object('category', (pp.p).category,
              'outside_top3', not ((pp.p).category = any (coalesce(c.top_categories, '{}'))),
              'cat_weight', coalesce((c.feats ->> ('cat:' || (pp.p).category))::real, 0))
     from public.deals dl
     join ranking.place_pool(c, null) pp on (pp.d).place_id = dl.place_id
     where feed = 'this_weekend' and dl.listing_status = 'live'
       and coalesce(dl.valid_from, local_today) <= (wk.ends at time zone c.tz)::date
       and coalesce(dl.valid_to, local_today) >= (wk.starts at time zone c.tz)::date
       and (cardinality(dl.days) = 0 or dl.days && array[4, 5, 6]::smallint[])
     order by 3 desc, 2 limit lim)
    order by 3 desc, 2
    limit lim;

  -- New this week: venues and events first seen, opened or changed in the last 7 days, checked. ----------
  when 'new_this_week' then
    w := coalesce(private.config_value('ranking.weights.new_this_week', c.city_id), '{}'::jsonb);
    return query
    with changes as (
      select distinct on (vc.place_id) vc.place_id, vc.type, vc.created_at, vc.checked_by is not null as staff_checked,
             s.type as source_type, s.name as source_name
      from public.venue_changes vc left join public.sources s on s.id = vc.source_id and not s.paused and not s.opted_out
      -- Only changes a person has checked (B08 makes only those public).
      where vc.type in ('opening', 'pop_up', 'new_menu', 'chef_move') and vc.checked_by is not null
        and coalesce(vc.effective_date, vc.created_at::date) between (c.at - interval '7 days')::date and local_today
      order by vc.place_id, vc.created_at desc
    ),
    fresh as (
      select p.id as pid from public.places p
       where not exists (select 1 from ranking.place_docs bd where bd.place_id = p.id and bd.is_bulk)
         and p.city_id = c.city_id and p.listing_status = 'live' and p.first_seen between c.at - interval '7 days' and c.at
      union
      select ch2.place_id from changes ch2
    ),
    pl as (
      select s.*, ch.type as change, ch.staff_checked, ch.source_type, ch.source_name, ch.created_at as change_at
      from ranking.place_pool(c, null) s
      left join changes ch on ch.place_id = (s.d).place_id
      where (s.d).place_id in (select f.pid from fresh f) and s.km <= pool_km
        and coalesce((s.p).confidence, 0) >= new_conf
    ),
    ev as (
      select s.*
      from ranking.event_pool(c, c.at, c.at + interval '60 days') s
      where (s.e).first_seen between c.at - interval '7 days' and c.at
        and coalesce((s.e).confidence, 0) >= new_conf
    )
    (select 'place'::text, (s.p).id,
            (coalesce((w ->> 'taste')::real, 0.35) * coalesce(s.taste, 0.5)
             + coalesce((w ->> 'confidence')::real, 0.25) * coalesce((s.p).confidence, 0)
             + coalesce((w ->> 'momentum')::real, 0.2) * ranking.momentum01(s.m, min_users, mscale)
             + coalesce((w ->> 'travel')::real, 0.2) * greatest(0, 1 - coalesce(ranking.travel_min(s.km, c), 60) / 60)
             - case when s.unconf then 0.1 else 0 end)::real,
            jsonb_build_object('taste', round(s.taste::numeric, 3), 'confidence', (s.p).confidence),
            ranking.place_flags(s.d, s.p, c),
            jsonb_strip_nulls(jsonb_build_object('change', coalesce(s.change, 'new_listing'),
              'found_via', coalesce(s.source_type, (s.d).source_label),
              'found_days_ago', floor(extract(epoch from (c.at - coalesce(s.change_at, (s.p).first_seen))) / 86400),
              'confirmed_by_team', case when s.change is not null then coalesce(s.staff_checked, false) else (s.p).last_verified is not null end)),
            ranking.place_display(s.d, s.p, c),
            jsonb_build_object('category', (s.p).category)
     from pl s order by 3 desc, 2 limit lim)
    union all
    (select 'event', (s.e).id,
            (coalesce((w ->> 'taste')::real, 0.35) * coalesce(s.taste, 0.5)
             + coalesce((w ->> 'confidence')::real, 0.25) * coalesce((s.e).confidence, 0)
             + coalesce((w ->> 'momentum')::real, 0.2) * ranking.momentum01(s.m, min_users, mscale)
             + coalesce((w ->> 'travel')::real, 0.2) * coalesce(greatest(0, 1 - ranking.travel_min(s.km, c) / 60), 0.5))::real,
            jsonb_build_object('taste', round(s.taste::numeric, 3), 'confidence', (s.e).confidence),
            ranking.event_flags(s.d, s.e, c, stale_h, stale_days),
            jsonb_strip_nulls(jsonb_build_object('change', 'new_event',
              'found_via', (select so.type from public.event_sources es join public.sources so on so.id = es.source_id and not so.paused and not so.opted_out
                             where es.event_id = (s.e).id order by es.first_seen limit 1),
              'found_days_ago', floor(extract(epoch from (c.at - (s.e).first_seen)) / 86400),
              'confirmed_by_team', (s.e).label = 'verified')),
            ranking.event_display(s.d, s.e, c),
            jsonb_build_object('category', (s.e).category)
     from ev s order by 3 desc, 2 limit lim)
    order by 3 desc, 2
    limit lim;

  -- Opening soon: dated future openings a person has checked. Ordered by date, then taste. ------------------
  when 'opening_soon' then
    return query
    with vc as (
      select distinct on (v.place_id) v.place_id, v.effective_date, v.checked_by
      from public.venue_changes v
      where v.type in ('opening_soon', 'opening') and v.effective_date >= local_today and v.checked_by is not null
        and (v.city_id = c.city_id or v.city_id is null)
      order by v.place_id, v.created_at desc
    ),
    cand as (
      select p.id as pid from public.places p where p.city_id = c.city_id and p.status = 'opening_soon' and p.listing_status = 'live'
      union
      select vc.place_id from vc
    ),
    o as (
      select d.place_id, p.category, coalesce(p.opens_on, vc.effective_date) as opens, ranking.taste_of(d.feat_sv, c) as taste
      from cand
      join ranking.place_docs d on d.place_id = cand.pid
      join public.places p on p.id = d.place_id
      left join vc on vc.place_id = p.id
      where d.city_id = c.city_id and p.listing_status = 'live'
        and (p.status = 'opening_soon' or vc.effective_date is not null)
        and coalesce(p.opens_on, vc.effective_date) >= local_today
        and (p.last_verified is not null or vc.checked_by is not null)
        and not ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
    )
    select 'place'::text, o.place_id, coalesce(o.taste, 0.5)::real,
           jsonb_build_object('opens_on', o.opens, 'taste', round(o.taste::numeric, 3)),
           ranking.place_flags(ranking.pdoc_by_id(o.place_id), ranking.prow_by_id(o.place_id), c) || array['date_may_change'],
           jsonb_build_object('opens_on', o.opens, 'notify_me', true),
           ranking.place_display(ranking.pdoc_by_id(o.place_id), ranking.prow_by_id(o.place_id), c) || jsonb_build_object('opens_on', o.opens),
           jsonb_build_object('category', o.category)
    from (select * from o order by o.opens, o.taste desc nulls last, o.place_id limit lim) o
    order by o.opens, o.taste desc nulls last, o.place_id;

  -- Business this month: conferences, expos, networking and meetups in the next 30 days. -------------------
  when 'business_this_month' then
    w := coalesce(private.config_value('ranking.weights.business', c.city_id), '{}'::jsonb);
    return query
    select 'event'::text, (s.e).id,
           (coalesce((w ->> 'interest')::real, 0.35) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'reliability')::real, 0.25)
              * least(1, coalesce((s.d).source_reliability, 0.5) + case when (s.e).series_id is not null or (s.d).organiser_events > 0 then 0.2 else 0 end)
            + coalesce((w ->> 'proximity')::real, 0.2) * greatest(0, 1 - extract(epoch from ((s.e).starts_at - c.at)) / 86400 / 30)
            + coalesce((w ->> 'travel')::real, 0.2) * coalesce(greatest(0, 1 - ranking.travel_min(s.km, c) / 60), 0.5))::real,
           jsonb_build_object('interest', round(s.taste::numeric, 3), 'reliability', (s.d).source_reliability,
                              'organiser_events', (s.d).organiser_events),
           ranking.event_flags(s.d, s.e, c, stale_h, stale_days),
           jsonb_build_object('sectors', to_jsonb((s.e).subcategories)),
           ranking.event_display(s.d, s.e, c),
           jsonb_build_object('category', (s.e).category)
    from ranking.event_pool(c, c.at, c.at + interval '30 days') s
    where (s.e).category = 'business'
      -- Paid registration from an organiser we do not know: only once checked.
      and not (coalesce((s.e).price_from_minor, 0) > 0 and (s.e).series_id is null and (s.d).organiser_events = 0
               and (s.e).label <> 'verified')
    order by 3 desc, 2
    limit lim;

  -- Deals and staycations: soonest expiry first among offers that fit budget and interests. -----------------
  when 'deals' then
    return query
    select 'deal'::text, dl.id, coalesce(pp.taste, 0.5)::real,
           jsonb_build_object('valid_to', dl.valid_to, 'taste', round(pp.taste::numeric, 3)),
           ranking.place_flags(pp.d, pp.p, c) || array['offer']
             || case when cardinality(dl.days) = 0 or (extract(isodow from c.at at time zone c.tz)::int - 1) = any (dl.days)
                     then array['on_today'] else '{}'::text[] end,
           jsonb_build_object('valid_to', dl.valid_to, 'days', to_jsonb(dl.days)),
           ranking.place_display(pp.d, pp.p, c) || jsonb_build_object('deal_title', dl.title, 'terms', dl.terms,
             'valid_from', dl.valid_from, 'valid_to', dl.valid_to, 'place_id', (pp.p).id),
           jsonb_build_object('category', (pp.p).category)
    from public.deals dl
    join ranking.place_pool(c, null) pp on (pp.d).place_id = dl.place_id
    where dl.listing_status = 'live'
      and coalesce(dl.valid_to, local_today) >= local_today
      and coalesce(dl.valid_from, local_today) <= local_today + 14
      and ((pp.p).price_per_head_minor is null
           or (pp.p).price_per_head_minor <= coalesce(c.cap_minor * 1.1, c.usual_spend * 1.25, (pp.p).price_per_head_minor))
      and (not c.personal or coalesce((c.feats ->> ('cat:' || (pp.p).category))::real, 0) > 0 or coalesce(pp.taste, 0) >= 0.3)
    order by dl.valid_to nulls last, pp.taste desc nulls last, dl.id
    limit lim;

  else
    raise exception 'unknown feed %', feed using errcode = 'invalid_parameter_value';
  end case;
end $$;
