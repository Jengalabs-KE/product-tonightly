-- Trending now (pltrend), review round 1, findings 4 and 7. ranking.trending_inputs is replaced whole
-- (same name, arguments and rights; `create or replace` keeps the grants). Two changes:
--
--   Finding 4 (RSVPs): for a winning pitch with both an event and a place, the kind said 'place' but the
--   ID was the event's, so the RSVPs counted for nothing. Kind and ID now use the same order: the event
--   when there is one, else the place (as link-outs do).
--
--   Finding 7 (one account alone): the job now also gets, per item, how many different people or
--   sources stand behind the counts: trusted, active accounts (one each, however many actions), plus
--   outside voices (B46), plus, for events, listing sources. The job needs at least `min_people` of them
--   (app_config ranking.trending_now, default 3) before an item may trend, so one account tapping its own
--   venue's link every day can no longer put it on the list. Counts only: no ID of a person leaves the
--   function.
--
-- Everything else is as in 20261206130000_pltrend_01_trending_now.sql.

create or replace function ranking.trending_inputs(as_of timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.trending_now'), '{}'::jsonb);
  win_h int := least(greatest(coalesce((cfg ->> 'window_hours')::int, 168), 1), 24 * 60);
  min_trust real := coalesce((cfg ->> 'min_trust')::real, 0.3);
  quiet int := greatest(coalesce((cfg ->> 'rejected_quiet_days')::int, 7), 0);
  min_people int := case when jsonb_typeof(cfg -> 'min_people') = 'number'
                         then least(greatest((cfg ->> 'min_people')::numeric::int, 1), 1000) else 3 end;
  since timestamptz := as_of - make_interval(hours => win_h);
  auto jsonb := cfg -> 'auto_publish_score';
  obs jsonb;
  ppl jsonb;
  evs jsonb;
  prev jsonb;
  queued jsonb;
begin
  if as_of is null then
    raise exception 'trending_inputs needs a time' using errcode = '22023';
  end if;

  with own as (
    select case when s.place_id is not null then 'place' else 'event' end as kind, coalesce(s.place_id, s.event_id) as id,
           s.user_id, s.created_at as t, 'save' as signal
      from public.saves s
     where s.collection_id is null and s.created_at > since and s.created_at <= as_of
    union all
    select case when k.place_id is not null then 'place' else 'event' end, coalesce(k.place_id, k.event_id), k.author_id,
           k.created_at, 'take'
      from public.takes k
     where k.status = 'live' and k.deleted_at is null and k.created_at > since and k.created_at <= as_of
    union all
    -- RSVPs: people "in" on a Plan whose result picked this event or place (the event when both are set).
    select case when pi.event_id is not null then 'event' else 'place' end, coalesce(pi.event_id, pi.place_id), pm.user_id,
           r.created_at, 'rsvp'
      from public.plan_results r
      join public.pitches pi on pi.id = r.winning_pitch_id
      join public.plan_members pm on pm.plan_id = r.plan_id and pm.state = 'in'
     where r.created_at > since and r.created_at <= as_of
    union all
    select case when e.event_id is not null then 'event' else 'place' end, coalesce(e.event_id, e.place_id), pk.user_id,
           e.occurred_at, 'link_out'
      from public.events_raw e join pseudo.pseudonym_keys pk on pk.pseudo_id = e.pseudo_user_id
     where e.name in ('outbound_link_tapped', 'ticket_link_tapped')
       and e.occurred_at > since and e.occurred_at <= as_of and coalesce(e.place_id, e.event_id) is not null
  ),
  -- Only people with a normal trust score and an active account count.
  own_ok as (
    select o.kind, o.id, o.signal, o.user_id, o.t
      from own o join public.users u on u.id = o.user_id
     where o.id is not null and u.trust_score >= min_trust and u.status = 'active'
  ),
  -- One per trusted person, item, signal and day (days counted back from the run).
  own_one as (
    select o.kind, o.id, o.signal, max(o.t) as t
      from own_ok o
     group by o.kind, o.id, o.signal, o.user_id, floor(extract(epoch from (as_of - o.t)) / 86400)
  ),
  -- Outside mentions: people (voices), never the venue itself, paid posts or suspect rows.
  buzz as (
    select o.kind, o.item_id as id, greatest(o.voices, 0) as n, least(o.observed_at, as_of) as t
      from ranking.buzz_observations o
      join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
     where o.channel in ('mention', 'poster') and not o.is_self and not o.is_paid and not o.suspect
       and o.first_observed_at <= as_of and least(o.observed_at, as_of) > since
  ),
  -- Newly found event listings (discovery), from sources still allowed.
  found as (
    select es.event_id as id, es.source_id, es.first_seen as t
      from public.event_sources es
      join public.sources s on s.id = es.source_id and not s.opted_out and not s.paused
     where es.first_seen > since and es.first_seen <= as_of
  ),
  sig as (
    select kind, id, signal, 1 as n, t from own_one
    union all
    select kind, id, 'buzz_mention', n, t from buzz
    union all
    select 'event', id, 'new_source', 1, t from found
  ),
  live as (
    select distinct g.kind, g.id from sig g where ranking.trending_live(g.kind, g.id, as_of)
  ),
  per_hour as (
    select g.kind, g.id, g.signal, date_trunc('hour', g.t) as at, sum(g.n)::int as n
      from sig g join live l on l.kind = g.kind and l.id = g.id
     where g.n > 0
     group by 1, 2, 3, 4
  ),
  -- How many different people or sources stand behind an item: accounts once each, outside voices,
  -- and listing sources once each.
  people as (
    select x.kind, x.id, sum(x.n)::int as n
      from (select o.kind, o.id, count(distinct o.user_id) as n from own_ok o group by o.kind, o.id
            union all
            select b.kind, b.id, sum(b.n) from buzz b group by b.kind, b.id
            union all
            select 'event', f.id, count(distinct f.source_id) from found f group by f.id) x
      join live l on l.kind = x.kind and l.id = x.id
     group by x.kind, x.id
  )
  select (select coalesce(jsonb_agg(jsonb_build_object(
                   'kind', h.kind, 'id', h.id, 'signal', h.signal, 'count', h.n, 'at', h.at,
                   'cityId', coalesce((select p.city_id from public.places p where h.kind = 'place' and p.id = h.id),
                                      (select e.city_id from public.events e where h.kind = 'event' and e.id = h.id)))
                   order by h.kind, h.id, h.signal, h.at), '[]'::jsonb)
            from per_hour h),
         (select coalesce(jsonb_object_agg(q.kind || ':' || q.id, q.n), '{}'::jsonb) from people q)
    into obs, ppl;

  select coalesce(jsonb_object_agg(e.id, jsonb_build_object('startsAt', e.starts_at,
           'endsAt', coalesce(e.ends_at, e.starts_at + interval '6 hours'),
           'firstSeenAt', least(e.first_seen, coalesce((select min(es.first_seen) from public.event_sources es where es.event_id = e.id), e.first_seen)))),
         '{}'::jsonb)
    into evs
    from public.events e
   where e.id in (select (x ->> 'id')::uuid from jsonb_array_elements(obs) x where x ->> 'kind' = 'event');

  -- The list before this hour: the stored list if it is from an earlier hour, or, when this hour is run
  -- again, the "before" that the first run of the hour kept.
  select coalesce(jsonb_object_agg(x.k, jsonb_build_object('rank', x.rank, 'score', x.score)), '{}'::jsonb)
    into prev
    from (select l.kind || ':' || l.id as k,
                 case when l.hour < date_trunc('hour', as_of) then l.rank else l.prev_rank end as rank,
                 case when l.hour < date_trunc('hour', as_of) then l.score else l.prev_score end as score
            from ranking.trending_lists l) x
   where x.rank is not null;

  select coalesce(jsonb_agg(distinct q.kind || ':' || q.item_id), '[]'::jsonb)
    into queued from ranking.trending_entries q
   where q.status in ('waiting', 'published')
      or (q.status in ('rejected', 'withdrawn') and q.decided_at > as_of - make_interval(days => quiet));

  return jsonb_build_object(
    'asOf', as_of, 'windowHours', win_h, 'observations', obs, 'events', evs, 'previous', prev, 'queued', queued,
    'people', ppl, 'minPeople', min_people,
    'autoPublishScore', case when jsonb_typeof(auto) = 'number' and (auto #>> '{}')::real > 0 then auto else 'null'::jsonb end);
end $$;
