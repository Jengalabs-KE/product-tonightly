-- ps25 (plan/17 T25): old items no longer show as if they were current. Method: docs/product/23.
--
-- 1. Events drop at start time in browse lists and feeds. ranking.event_pool (from
--    20261201120200_b25_03_feeds.sql) kept an event until it ended (or 3 hours after start); it now
--    keeps it only while it has not started: starts_at >= from_t. Every caller passes c.at or a
--    later moment as from_t, so feeds show only events still to start.
-- 2. ranking.search (from 20261201120100_b25_02_search.sql, copied whole): with no `from` filter,
--    events must start at or after the moment asked about (was: 3 hours before it). A caller who
--    sends `from` keeps the old meaning (any event on during the range).
-- 3. ranking.feed (from 20261207120600_pex31_for_you_consent.sql, copied whole): Takes older than
--    90 days leave every feed (For You's friends signal was 180 days; Friends could lift an old Take
--    that a friend reacted to; the collection quote had no limit). And an optional `area_id`
--    narrows every feed to one area of the city. An area of another city matches nothing.
-- Nothing is deleted, and a Take on its place's own page, in ratings, on the author's profile and in
-- data export is not touched (those do not read these functions).

-- Load the trigram and vector libraries in this session, so the search function may set their
-- settings for its own run (as in 20261201120100_b25_02_search.sql).
select extensions.similarity('a', 'b'),
       '[1,2]'::extensions.vector operator(extensions.<=>) '[1,2]'::extensions.vector;

-- How old a Take or user photo may be and still be pushed at people (feeds and suggestions).
-- The API's freshness module holds the same number (TAKE_MAX_AGE_DAYS); a unit test keeps them equal.
create or replace function ranking.take_max_age() returns interval
language sql immutable parallel safe as $$ select interval '90 days' $$;

-- The areas a feed is narrowed to: null when the request names none (today's behaviour); the one
-- area when it is in the feed's city; an empty list (nothing matches) when it is unknown or in
-- another city.
create or replace function ranking.feed_areas(c ranking.ctx, req jsonb) returns uuid[]
language sql stable parallel safe set search_path = '' as $$
  select case when nullif(req ->> 'area_id', '') is null then null
              else array(select a.id from public.areas a
                          where a.id = ranking.as_uuid(req ->> 'area_id') and a.city_id = c.city_id) end
$$;

create or replace function ranking.in_area(area uuid, areas uuid[]) returns boolean
language sql immutable parallel safe as $$ select areas is null or area = any (areas) $$;

revoke execute on function ranking.take_max_age(), ranking.feed_areas(ranking.ctx, jsonb), ranking.in_area(uuid, uuid[])
  from public, anon, authenticated;

-- Events drop at start time: only events that start at or after from_t (was: still on at from_t).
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
    and d.starts_at < to_t and d.starts_at >= from_t
    -- An event at a place that is not live (taken down, purged) is not shown.
    and (e.place_id is null or vp.listing_status = 'live')
    and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
$$;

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
  pers boolean := c.viewer is not null and coalesce(private.personalisation_on(c.viewer), false);
  areas uuid[] := ranking.feed_areas(c, r);  -- ps25: null = no area asked for
  take_age interval := ranking.take_max_age();  -- ps25: older Takes are not pushed at people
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
      where pers
      group by x.place_id
    ),
    bubble as (
      select z.place_id, count(distinct z.who) as n from (
        select k.place_id, k.author_id as who from public.takes k
          join public.follows f on f.follower_id = c.viewer and f.followed_id = k.author_id
         where k.overall >= 4 and k.status = 'live' and k.deleted_at is null and k.place_id is not null
           and k.created_at > c.at - take_age and ranking.can_see(c.viewer, k.author_id, 'takes')
        union
        select v.place_id, v.user_id from public.visits v
          join public.follows f on f.follower_id = c.viewer and f.followed_id = v.user_id
         where v.shared and v.place_id is not null and v.visit_date > (c.at - interval '180 days')::date
           and ranking.can_see(c.viewer, v.user_id, 'visits')) z
      where pers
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
      -- ps25: an area asked for adds its own places, so a person far from it still gets that area (no area: no rows here).
      union select ad.place_id from ranking.place_docs ad where areas is not null and ad.city_id = c.city_id and ad.area_id = any (areas)
      union select p.id from public.places p join ranking.place_docs nd on nd.place_id = p.id and not nd.is_bulk
             where p.city_id = c.city_id and p.listing_status = 'live' and p.first_seen > c.at - make_interval(days => new_days)
      union select m.id from ranking.momentum m
             where m.kind = 'place' and m.city_id = c.city_id and not m.held and m.users >= min_users and m.momentum > 0
    ),
    pool as materialized (select * from ranking.place_pool(c, null) x where (x.d).place_id in (select cand.x from cand)
                            and ranking.in_area((x.d).area_id, areas)),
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
      where ranking.in_area((ev.d).area_id, areas)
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
              + coalesce((lw ->> 'social')::real, 0.20) * case when pers and exists (select 1 from public.follows f where f.follower_id = c.viewer and f.followed_id = l.owner_id) then 1 else 0 end
              + coalesce((lw ->> 'freshness')::real, 0.15) * case when l.updated_at > c.at - interval '60 days' then 1 else 0 end)::real as total
      from lists l
      cross join lateral (select avg((pp.d).quality) as avg_q, avg(pp.taste) as avg_t, count(*) as n
                          from ranking.place_pool(c, null) pp where (pp.d).place_id = any (l.items)
                            and ranking.in_area((pp.d).area_id, areas)) q
      where q.n > 0
    )
    (select 'place'::text, (s.p).id, s.total,
            jsonb_strip_nulls(jsonb_build_object('taste', round(s.taste::numeric, 3), 'bubble', round(s.bubble::numeric, 3),
              'context', round(s.context::numeric, 3), 'quality', round(((s.d).quality)::numeric, 3), 'novelty', s.novelty,
              'momentum', round(s.mom::numeric, 3), 'cold_start', cold,
              'cold_start_reason', case when not cold then null when not c.personal and c.actions >= coalesce((fc ->> 'cold_start_actions')::int, 3)
                                        then 'not_personal' else 'new_user' end)),
            ranking.place_flags(s.d, s.p, c),
            jsonb_strip_nulls(jsonb_build_object('bubble_people', case when pers and s.bubble > 0 then round(s.bubble * 2) end,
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
        and ranking.in_area(p.area_id, areas)
        -- 60 days is inside the 90-day limit (ranking.take_max_age).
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
        -- A friend's reaction does not bring back a Take older than the limit.
        and k.created_at > c.at - take_age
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
        -- An area: only cards about a place in it (an event's place decides); lists have no area.
        and (areas is null or ranking.in_area(coalesce(p.area_id, (select ep.area_id from public.places ep where ep.id = e.place_id)), areas))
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
                  where (x.d).place_id in (select ranking.nearest_places(c, greatest(0.1, coalesce(ranking.as_num(r ->> 'radius_km'), (fc ->> 'nearby_radius_km')::float8, 3)), 2500))
                    and ranking.in_area((x.d).area_id, areas))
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
       and ranking.in_area((s.d).area_id, areas)
     order by 3 desc, 2 limit lim)
    union all
    (select 'event', (s.e).id, ranking.momentum01(s.m, min_users, mscale),
            jsonb_build_object('momentum', round(((s.m).momentum)::numeric, 3), 'people', (s.m).users),
            ranking.event_flags(s.d, s.e, c, stale_h, stale_days), '{}'::jsonb, ranking.event_display(s.d, s.e, c),
            jsonb_build_object('category', (s.e).category)
     from ranking.event_pool(c, c.at, c.at + interval '14 days') s
     where ranking.momentum01(s.m, min_users, mscale) > 0
       and ranking.in_area((s.d).area_id, areas)
     order by 3 desc, 2 limit lim)
    order by 3 desc, 2
    limit lim;

  -- Occasion collections: the list of collections, or the places and events in one. ----------------------
  when 'collections' then
    w := coalesce(private.config_value('ranking.weights.collection', c.city_id), '{}'::jsonb);
    if nullif(r ->> 'collection_id', '') is null and nullif(r ->> 'occasion', '') is null then
      return query
      with item as (
        select cc.id, cc.title, cc.occasion,
               case when ranking.as_uuid(it ->> 'event_id') is null then ranking.as_uuid(it ->> 'place_id') end as place_id,
               ranking.as_uuid(it ->> 'event_id') as event_id
          from public.curated_collections cc
          cross join lateral jsonb_array_elements(case when jsonb_typeof(cc.items) = 'array' then cc.items else '[]'::jsonb end) it
         where cc.published and cc.city_id = c.city_id and jsonb_typeof(it) = 'object'
      ),
      card as (
        select i.id, i.title, i.occasion, false as is_event, pp.taste, (pp.d).quality::real as quality
          from item i join ranking.place_pool(c, null) pp on (pp.d).place_id = i.place_id
         where ranking.in_area((pp.d).area_id, areas)
        union all
        select i.id, i.title, i.occasion, true, ev.taste,
               (case (ev.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end)::real
          from (select distinct x.id, x.title, x.occasion, x.event_id from item x where x.event_id is not null) i
          join ranking.event_pool(c, c.at, 'infinity') ev on (ev.e).id = i.event_id
         where ranking.in_area((ev.d).area_id, areas)
      ),
      counted as (
        select k.id, k.title, k.occasion,
               count(*) filter (where not k.is_event) as places, count(*) filter (where k.is_event) as events,
               avg(k.taste) as taste, avg(k.quality) as quality
          from card k
         group by k.id, k.title, k.occasion
      )
      select 'list'::text, n.id,
             (0.5 * coalesce(n.taste, 0.5) + 0.5 * coalesce(n.quality, 0.5))::real,
             jsonb_build_object('places', n.places)
               || case when n.events > 0 then jsonb_build_object('events', n.events) else '{}'::jsonb end,
             '{}'::text[],
             jsonb_build_object('occasion', n.occasion),
             jsonb_build_object('title', n.title, 'occasion', n.occasion, 'places', n.places, 'kind', 'curated')
               || case when n.events > 0 then jsonb_build_object('events', n.events) else '{}'::jsonb end,
             jsonb_build_object('category', 'list')
      from counted n
      order by 3 desc, 2
      limit lim;
      return;
    end if;
    return query
    with col as (
      select cc.id, coalesce(nullif(r ->> 'occasion', ''), cc.occasion) as occasion,
             array(select ranking.as_uuid(it ->> 'place_id') from jsonb_array_elements(cc.items) it
                   where jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'place_id') is not null
                     and ranking.as_uuid(it ->> 'event_id') is null) as items,
             array(select ranking.as_uuid(it ->> 'event_id') from jsonb_array_elements(cc.items) it
                   where jsonb_typeof(it) = 'object' and ranking.as_uuid(it ->> 'event_id') is not null) as events
        from public.curated_collections cc
       where cc.published and cc.id = ranking.as_uuid(r ->> 'collection_id') and jsonb_typeof(cc.items) = 'array'
      union all
      select co.id, null, array(select ci.place_id from public.collection_items ci where ci.collection_id = co.id and ci.place_id is not null),
             null::uuid[]
        from public.collections co
       where co.is_public and co.id = ranking.as_uuid(r ->> 'collection_id')
         and (c.viewer is null or not private.is_blocked_between(co.owner_id, c.viewer))
      union all
      select null::uuid, r ->> 'occasion', null::uuid[], null::uuid[] where ranking.as_uuid(r ->> 'collection_id') is null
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
      where ((col.items is not null and (s.d).place_id = any (col.items))
             or (col.items is null and col.occasion = any ((s.d).tag_slugs)))
        and ranking.in_area((s.d).area_id, areas)
    ),
    -- A collection's events: any date still to come (or on now).
    evs as (
      select s.*, col.occasion
      from col cross join lateral ranking.event_pool(c, c.at, 'infinity') s
      where (s.e).id = any (col.events)
        and ranking.in_area((s.d).area_id, areas)
    )
    (select 'place'::text, (s.p).id,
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
                 and k.created_at > c.at - take_age and k.created_at <= c.at
                 and k.body is not null and ranking.can_see(c.viewer, k.author_id, 'takes')
               order by k.created_at desc limit 1))),
           ranking.place_display(s.d, s.p, c),
           jsonb_build_object('category', (s.p).category)
    from pool s
    order by 3 desc, 2
    limit lim)
    union all
    (select 'event', (s.e).id,
           (coalesce((w ->> 'tag_strength')::real, 0.4) * 0.5
            + coalesce((w ->> 'quality')::real, 0.3) * case (s.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
            + coalesce((w ->> 'taste')::real, 0.2) * coalesce(s.taste, 0.5)
            + coalesce((w ->> 'momentum')::real, 0.1) * ranking.momentum01(s.m, min_users, mscale)
            - case when (s.e).status = 'sold_out' then 0.15 else 0 end)::real,
           jsonb_build_object('taste', round(s.taste::numeric, 3)),
           ranking.event_flags(s.d, s.e, c, stale_h, stale_days),
           jsonb_strip_nulls(jsonb_build_object('occasion', s.occasion)),
           ranking.event_display(s.d, s.e, c),
           jsonb_build_object('category', (s.e).category)
    from evs s
    order by 3 desc, 2
    limit lim)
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
        and ranking.in_area((s.d).area_id, areas)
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
      where ranking.in_area((s.d).area_id, areas)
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
     where feed = 'this_weekend' and dl.listing_status = 'live' and ranking.in_area((pp.d).area_id, areas)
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
        and ranking.in_area((s.d).area_id, areas)
        and coalesce((s.p).confidence, 0) >= new_conf
    ),
    ev as (
      select s.*
      from ranking.event_pool(c, c.at, c.at + interval '60 days') s
      where (s.e).first_seen between c.at - interval '7 days' and c.at
        and coalesce((s.e).confidence, 0) >= new_conf
        and ranking.in_area((s.d).area_id, areas)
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
        and ranking.in_area(p.area_id, areas)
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
      and ranking.in_area((s.d).area_id, areas)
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
      and ranking.in_area((pp.d).area_id, areas)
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

-- Search: ranking.search from 20261208170000_ps13_going_out.sql, copied whole, so its going-out rule
-- stays (an everyday place passes only when 'other' is asked). Only the event time window differs.
-- With no `from` filter, an event shows only if it starts at or after the moment asked about (events
-- drop at start time). With `from`, the caller's range is honoured as before: any event still on at
-- `from`. The window now also applies to meaning-search candidates, which had no time check.

create or replace function ranking.search(viewer uuid, req jsonb)
returns table (kind text, id uuid, score real, relevance real, parts jsonb, flags text[], display jsonb)
language plpgsql stable security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.45
set hnsw.ef_search = 100
set hnsw.iterative_scan = relaxed_order
as $$
declare
  c ranking.ctx := ranking.context(viewer, req);
  f jsonb := coalesce(req -> 'filters', '{}'::jsonb);
  w jsonb := coalesce(private.config_value('search.weights', c.city_id), '{}'::jsonb);
  q text := left(coalesce(req ->> 'q', ''), 200);
  qn text := ranking.norm(left(coalesce(req ->> 'q', ''), 200));
  words text[];
  q_or tsquery;
  q_and tsquery;
  qv extensions.vector(1024);
  kinds text[] := coalesce(ranking.json_words(req -> 'kinds'), '{}');
  lim integer := least(greatest(coalesce(ranking.as_num(req ->> 'limit'), 20), 1), 50)::int;
  off integer := least(greatest(coalesce(ranking.as_num(req ->> 'offset'), 0), 0), 500)::int;
  cats text[] := ranking.json_words(f -> 'categories');
  -- Everyday places only when asked for.
  everyday boolean := coalesce('other' = any (ranking.json_words(f -> 'categories')), false);
  subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(f -> 'subcategories')) x);
  tags_all text[] := ranking.json_words(f -> 'tags_all');
  tags_any text[] := ranking.json_words(f -> 'tags_any');
  boost_subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(req -> 'boost' -> 'subcategories')) x);
  boost_cats text[] := ranking.json_words(req -> 'boost' -> 'categories');
  want_diets text[] := array(select ranking.diet_key(x) from unnest(ranking.json_words(f -> 'diets')) x);
  want_free text[] := array(select ranking.allergen_key(x) from unnest(ranking.json_words(f -> 'allergen_free')) x);
  area_ids uuid[];
  exclude_ids uuid[] := array(select ranking.as_uuid(x) from jsonb_array_elements_text(
                          case when jsonb_typeof(req -> 'exclude_ids') = 'array' then req -> 'exclude_ids' else '[]'::jsonb end) x
                        where ranking.as_uuid(x) is not null limit 100);
  radius_m float8 := ranking.clamp(ranking.as_num(f ->> 'radius_km'), 0.05, 200) * 1000;
  max_travel real := ranking.clamp(ranking.as_num(f ->> 'max_travel_min'), 1, 600);
  open_at timestamptz := case when f ->> 'open_now' = 'true' then c.at else ranking.as_time(f ->> 'open_at') end;
  open_for integer := least(greatest(coalesce(ranking.as_num(f ->> 'open_for_min'), 60), 1), 1440)::int;
  open_min integer;
  min_q real := ranking.clamp(ranking.as_num(f ->> 'min_rating'), 0, 5) / 5;
  max_price bigint := ranking.clamp(ranking.as_num(f ->> 'max_price_minor'), 0, 1e12)::bigint;
  max_band smallint := ranking.clamp(ranking.as_num(f ->> 'max_price_band'), 1, 4)::smallint;
  bookable boolean := coalesce(f ->> 'bookable' = 'true', false);
  -- ps25: an explicit `from` keeps "on during the range"; no `from` means "starts from now on".
  ev_explicit boolean := ranking.as_time(f ->> 'from') is not null;
  ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at);
  ev_to timestamptz := coalesce(ranking.as_time(f ->> 'to'), c.at + interval '60 days');
  -- Filters only places have: with any of these set, events are left out.
  place_only boolean := jsonb_typeof(f -> 'tags_all') = 'array' and jsonb_array_length(f -> 'tags_all') > 0
                        or ranking.as_num(f ->> 'min_rating') > 0 or ranking.as_num(f ->> 'max_price_band') > 0
                        or f ->> 'bookable' = 'true'
                        or (jsonb_typeof(f -> 'diets') = 'array' and jsonb_array_length(f -> 'diets') > 0)
                        or (jsonb_typeof(f -> 'allergen_free') = 'array' and jsonb_array_length(f -> 'allergen_free') > 0);
  has_filters boolean;
  w_rel real := coalesce((w ->> 'relevance')::real, 0.55);
  w_q real := coalesce((w ->> 'quality')::real, 0.15);
  w_t real := coalesce((w ->> 'taste')::real, 0.15);
  w_d real := coalesce((w ->> 'distance')::real, 0.15);
  w_tag real := coalesce((w ->> 'tag_boost')::real, 0.25);
  w_sub real := coalesce((w ->> 'type_boost')::real, 0.25);
  pen real := coalesce((w ->> 'unconfirmed_penalty')::real, 0.10);
  browse boolean;
  use_vec boolean := false;
begin
  if cardinality(kinds) = 0 then kinds := array['place', 'event']; end if;
  if place_only then kinds := array_remove(kinds, 'event'); end if;
  if open_at is not null then open_min := ranking.week_minute(open_at, c.tz); end if;
  area_ids := array(select ranking.as_uuid(x) from jsonb_array_elements_text(case when jsonb_typeof(f -> 'area_ids') = 'array' then f -> 'area_ids' else '[]'::jsonb end) x
                    where ranking.as_uuid(x) is not null);
  if jsonb_typeof(req -> 'q_embedding') = 'array' and jsonb_array_length(req -> 'q_embedding') = 1024 then
    begin
      qv := (req ->> 'q_embedding')::extensions.vector(1024);
    exception when others then
      qv := null;  -- a broken vector: search on the words
    end;
  end if;
  has_filters := cardinality(area_ids) > 0 or cardinality(cats) > 0 or cardinality(subs) > 0 or cardinality(tags_all) > 0
                 or cardinality(want_diets) > 0 or cardinality(want_free) > 0;
  words := array(select x from unnest(string_to_array(qn, ' ')) x where length(x) >= 2 limit 12);
  browse := cardinality(words) = 0 and qv is null;
  if not browse and cardinality(words) > 0 then
    -- Every word, stemmed or whole; the last word also as a prefix while it is being typed.
    q_or := to_tsquery('ranking.en', array_to_string(words, ' | '))
         || to_tsquery('ranking.simple', array_to_string(words[1:cardinality(words) - 1]
              || case when length(words[cardinality(words)]) >= 4 then words[cardinality(words)] || ':*'
                      else words[cardinality(words)] end, ' | '));
    q_and := to_tsquery('ranking.en', array_to_string(words, ' & '));
  end if;
  -- Meaning search earns its cost when the words alone find little ("somewhere cosy for a first date").
  if qv is not null then
    select count(*) < 20 into use_vec from (
      select 1 from ranking.place_docs d
       where d.city_id = c.city_id and (everyday or private.is_going_out(d.category, d.subcategory))
         and ((q_or is not null and d.doc operator(pg_catalog.@@) q_or) or (length(qn) >= 3 and qn operator(extensions.<%) d.name_norm))
       limit 20) x;
  end if;

  if 'place' = any (kinds) then
    return query
    with cand as (
      -- Word matches: the 1,000 best by text rank go on to the full score.
      (select d.place_id from ranking.place_docs d
        where d.city_id = c.city_id and q_or is not null and d.doc operator(pg_catalog.@@) q_or
          and (everyday or private.is_going_out(d.category, d.subcategory))
        order by ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32) desc limit 1000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
      union
      select vn.id from ranking.vector_neighbours('place', case when use_vec then qv end, c.city_id, 60) vn
      union
      -- Browsing (no words): the 2,000 nearest by the location index, and, when chips are set, up to
      -- 5,000 that match the chips anywhere in the city (an area chip far away, a rare type).
      (select d.place_id from ranking.place_docs d
        where browse and d.city_id = c.city_id
          and (everyday or private.is_going_out(d.category, d.subcategory))
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 2000)
      union
      (select d.place_id from ranking.place_docs d
        where browse and has_filters and d.city_id = c.city_id
          and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
          and case when private.is_going_out(d.category, d.subcategory)
                   then cardinality(cats) = 0 or d.category = any (cats) else everyday end
          and (cardinality(subs) = 0 or d.features && array(select 't:' || x from unnest(subs) x))
          and (cardinality(tags_all) = 0 or d.features @> array(select 't:' || ranking.norm(x) from unnest(tags_all) x))
          and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
          and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 5000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(tags_any) > 0
         and d.tag_slugs && tags_any
      union
      -- A word that leans to a category ("dinner", "sundowners"): the nearest places of that category.
      (select d.place_id from ranking.place_docs d
        where cardinality(boost_cats) > 0 and d.city_id = c.city_id and d.category = any (boost_cats)
          and (everyday or private.is_going_out(d.category, d.subcategory))
        order by d.location operator(extensions.<->) c.origin limit 300)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(boost_subs) > 0
         and d.features && array(select 't:' || s from unnest(boost_subs) s)
    ),
    rows as (
      select row(d.place_id, d.city_id, d.area_id, d.category, d.subcategory, d.location, d.name_norm, d.features, d.feat_sv, d.tag_slugs, d.tag_strength, d.diet_yes, d.diet_no, d.allergen_safe, d.allergen_unsafe, d.week_open, d.specials, d.own_rating, d.take_count, d.quality, d.source_label, d.is_bulk)::ranking.pdoc as d,
             row(p.id, p.name, p.category, p.subcategory, p.location, p.area_id, p.city_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.booking_method, p.is_claimed, p.age_limit, p.group_capacity, p.first_seen, p.last_seen, p.last_verified, p.confidence, p.opens_on, p.listing_status)::ranking.prow as p,
             extensions.st_distance(p.location, c.origin) / 1000 as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0
                              when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                -- A close name match is what the person meant ("cinamon cafe").
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                -- A type the words name lifts in proportion to how much of the query it explains.
                + case when cardinality(boost_subs) > 0 and ranking.norm(d.subcategory) = any (boost_subs)
                       then w_sub * least(1, cardinality(string_to_array(ranking.norm(d.subcategory), ' '))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.place_docs d on d.place_id = cand.place_id
      join public.places p on p.id = d.place_id
      where p.listing_status = 'live' and p.status <> 'closed_permanently'
        and not (p.id = any (exclude_ids))
        and not ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
        and case when private.is_going_out(p.category, p.subcategory)
                 then cardinality(cats) = 0 or p.category = any (cats) else everyday end
        and (cardinality(subs) = 0 or ranking.norm(p.subcategory) = any (subs))
        and (cardinality(tags_all) = 0 or d.tag_slugs @> tags_all)
        and (cardinality(area_ids) = 0 or p.area_id = any (area_ids))
        and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
        and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
        and (radius_m is null or ranking.within(p.location, c.origin, radius_m))
        and (max_price is null or p.price_per_head_minor <= max_price)
        and (max_band is null or p.price_band <= max_band)
        and (min_q is null or d.quality >= min_q)
        and (not bookable or p.booking_method in ('whatsapp', 'partner', 'tickets', 'call'))
        and (open_at is null or ranking.open_from(d.week_open, d.specials, open_min, open_for, open_at, c.tz))
    ),
    scored as (
      select r.*,
             least(1, greatest(0, 1 - r.km / 15))::real as dist,
             ranking.travel_min(r.km, c) as travel,
             case when cardinality(tags_any) = 0 then 0
                  else (select count(*) from unnest(tags_any) t where t = any ((r.d).tag_slugs))::real / cardinality(tags_any) end as tagm,
             ranking.unconfirmed(r.d, c) as unconf
      from rows r
      where max_travel is null or ranking.travel_min(r.km, c) <= max_travel
    ),
    final as (
      select s.*,
             (case when browse
                   then 0.40 * (s.d).quality + 0.30 * coalesce(s.taste, 0.5) + 0.30 * s.dist
                   else w_rel * s.rel + w_q * (s.d).quality + w_t * coalesce(s.taste, 0.5) + w_d * s.dist
              end
              + w_tag * s.tagm
              - case when s.unconf then pen else 0 end
              -- Closed for now goes down, unless the person typed its name (they want its page).
              - case when (s.p).status = 'closed_temporarily'
                          and (length(qn) < 2 or extensions.word_similarity(qn, (s.d).name_norm) < 0.7) then 0.3 else 0 end)::real as total
      from scored s
      where browse or s.rel >= 0.05
    )
    select 'place'::text, (x.p).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'quality', round(((x.d).quality)::numeric, 3),
             'taste', round(x.taste::numeric, 3), 'distance', round(x.dist::numeric, 3), 'tags', round(x.tagm::numeric, 3),
             'unconfirmed_penalty', case when x.unconf then pen end)),
           ranking.place_flags(x.d, x.p, c),
           ranking.place_display(x.d, x.p, c)
    -- Flags and display only for the rows returned.
    from (select * from final f order by f.total desc, (f.p).id
          limit case when 'event' = any (kinds) then lim + off else lim end
          offset case when 'event' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.p).id;
  end if;

  if 'event' = any (kinds) then
    return query
    with cand as (
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
         and q_or is not null and d.doc operator(pg_catalog.@@) q_or
      union
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
         and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
      union
      select vn.id from ranking.vector_neighbours('event', case when use_vec then qv end, c.city_id, 60) vn
      union
      select d.event_id from ranking.event_docs d
       where browse and d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
    ),
    rows as (
      select row(d.event_id, d.city_id, d.place_id, d.area_id, d.category, d.subcategories, d.location, d.starts_at, d.ends_at, d.name_norm, d.features, d.feat_sv, d.organiser_norm, d.organiser_events, d.source_reliability)::ranking.edoc as d,
             row(e.id, e.title, e.category, e.subcategories, e.place_id, e.venue_text, e.starts_at, e.ends_at, e.time_zone, e.price_from_minor, e.currency, e.ticket_url, e.status, e.label, e.confidence, e.last_checked, e.first_seen, e.age_limit, e.organiser_name, e.series_id, e.listing_status, vp.age_limit)::ranking.erow as e,
             case when d.location is null then null else extensions.st_distance(d.location, c.origin) / 1000 end as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0 when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                + case when cardinality(boost_subs) > 0 and d.features && array(select 't:' || s from unnest(boost_subs) s)
                       then w_sub * least(1, (select max(cardinality(string_to_array(s, ' '))) from unnest(boost_subs) s
                                              where ('t:' || s) = any (d.features))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.event_docs d on d.event_id = cand.event_id
      join public.events e on e.id = d.event_id
      left join public.places vp on vp.id = e.place_id
      left join ranking.place_docs vd on vd.place_id = e.place_id
      where e.listing_status = 'live' and e.status <> 'cancelled'
        and not (e.id = any (exclude_ids))
        -- ps25: the time window holds for every candidate, meaning-search ones included.
        and d.starts_at < ev_to
        and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
        -- An event at a place that is not live (taken down, purged) is not shown.
        and (e.place_id is null or vp.listing_status = 'live')
        and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
        and (cardinality(cats) = 0 or e.category = any (cats))
        and (cardinality(subs) = 0 or d.features && array(select 't:' || s from unnest(subs) s))
        and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
        and (radius_m is null or (d.location is not null and ranking.within(d.location, c.origin, radius_m)))
        and (max_price is null or coalesce(e.price_from_minor, 0) <= max_price)
        and (open_at is null or (e.starts_at <= open_at + make_interval(mins => open_for) and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= open_at))
    ),
    final as (
      select r.*,
             (case when browse
                   then 0.35 * greatest(0, 1 - extract(epoch from ((r.e).starts_at - c.at)) / 86400 / 14)
                        + 0.25 * coalesce(r.taste, 0.5)
                        + 0.20 * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + 0.20 * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
                   else w_rel * r.rel
                        + w_q * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + w_t * coalesce(r.taste, 0.5)
                        + w_d * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
              end
              - case when (r.e).status = 'sold_out' then 0.2 else 0 end)::real as total
      from rows r
      where (browse or r.rel >= 0.05)
        and (max_travel is null or r.km is null or ranking.travel_min(r.km, c) <= max_travel)
    )
    select 'event'::text, (x.e).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'taste', round(x.taste::numeric, 3))),
           array_remove(array_remove(array[
             case when (x.e).status = 'sold_out' then 'sold_out' end,
             case when (x.e).status in ('postponed', 'moved', 'expected') then (x.e).status end,
             case when greatest((x.e).age_limit, (x.e).venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,
             case when (x.e).label = 'unconfirmed' then 'unconfirmed' end], null), null),
           ranking.event_display(x.d, x.e, c)
    from (select * from final f order by f.total desc, (f.e).id
          limit case when 'place' = any (kinds) then lim + off else lim end
          offset case when 'place' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.e).id;
  end if;
end $$;

-- Trending now: an event leaves the public row when it starts, like every other list (ps25 review round 1,
-- finding 1). ranking.trending_live (and the job's inputs) keep an event until it ends; that is unchanged,
-- so staff still see it. Copied whole from 20261206130000_pltrend_01_trending_now.sql; one added line.
-- create or replace keeps the grants.
create or replace function ranking.trending_feed(p_city uuid, p_kind text, p_limit integer default 20)
returns table (kind text, id uuid, rank integer, reasons jsonb, is_new boolean, published_at timestamptz, hour timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.kind, l.id, l.rank, l.reasons, l.is_new, q.published_at, l.hour
    from ranking.trending_entries q
    join ranking.trending_lists l on l.kind = q.kind and l.id = q.item_id
   where q.status = 'published' and q.city_id = p_city and q.kind = p_kind
     and ranking.trending_live(l.kind, l.id, now())
     and (l.kind <> 'event' or exists (select 1 from public.events e where e.id = l.id and e.starts_at >= now()))
   order by l.rank, l.id
   limit least(greatest(coalesce(p_limit, 20), 0), 50)
$$;
