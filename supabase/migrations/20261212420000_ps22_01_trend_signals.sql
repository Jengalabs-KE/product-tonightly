-- In-app trend signals and one trending score (ps22; plan/19 item 2.8, plan/17 T22).
-- ranking.trending_inputs is replaced whole (same name, arguments, security settings and rights;
-- `create or replace` keeps the grants). Everything in 20261206160100_pltrend_03_inputs_people_rsvp.sql
-- stays; this adds:
--
--   pitch: a person pitched the item in a Plan. Not Tilly's pitches, not withdrawn ones, not a pitch
--          whose pitcher is gone (null). Once per Plan (its first pitch), so the count is a count of Plans.
--   pick:  a Plan's result picked the item. One per Plan: only the Plan's latest result counts, so a
--          re-lock does not count twice. A cancelled or expired Plan does not count.
--          It counts as the organiser.
--   Both follow the same rules as the other people signals: trusted (trust >= min_trust), active
--   accounts, one per person, item, signal and day.
--
--   baseline:   each live item's counts per signal in the `baseline_days` (default 28) before the
--               window, with the same rules, so the job can score how far an item is above its normal.
--   categories: the city and category of each item the inputs hold.
--   plans:      how many different Plans stand behind each item's rsvp, pitch and pick rows, in the window
--               and in the baseline, so the job can tell one big Plan from many Plans.
--
-- Plans are private: only counts leave the function, never a Plan, pitch or person ID.

create or replace function ranking.trending_inputs(as_of timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.trending_now'), '{}'::jsonb);
  win_h int := least(greatest(coalesce((cfg ->> 'window_hours')::int, 168), 1), 24 * 60);
  min_trust real := coalesce((cfg ->> 'min_trust')::real, 0.3);
  quiet int := greatest(coalesce((cfg ->> 'rejected_quiet_days')::int, 7), 0);
  min_people int := case when jsonb_typeof(cfg -> 'min_people') = 'number'
                         then least(greatest((cfg ->> 'min_people')::numeric::int, 1), 1000) else 3 end;
  base_days int := case when jsonb_typeof(cfg -> 'baseline_days') = 'number'
                        then least(greatest((cfg ->> 'baseline_days')::numeric::int, 1), 90) else 28 end;
  since timestamptz := as_of - make_interval(hours => win_h);
  base_since timestamptz := as_of - make_interval(hours => win_h) - make_interval(days => base_days);
  auto jsonb := cfg -> 'auto_publish_score';
  obs jsonb;
  ppl jsonb;
  base jsonb;
  cats jsonb;
  plns jsonb;
  evs jsonb;
  prev jsonb;
  queued jsonb;
begin
  if as_of is null then
    raise exception 'trending_inputs needs a time' using errcode = '22023';
  end if;

  -- Every signal from the start of the baseline to the run. Rows after `since` are the window; rows
  -- before it are the baseline.
  with own as (
    select case when s.place_id is not null then 'place' else 'event' end as kind, coalesce(s.place_id, s.event_id) as id,
           s.user_id, s.created_at as t, 'save' as signal, null::uuid as plan_id
      from public.saves s
     where s.collection_id is null and s.created_at > base_since and s.created_at <= as_of
    union all
    select case when k.place_id is not null then 'place' else 'event' end, coalesce(k.place_id, k.event_id), k.author_id,
           k.created_at, 'take', null::uuid
      from public.takes k
     where k.status = 'live' and k.deleted_at is null and k.created_at > base_since and k.created_at <= as_of
    union all
    -- RSVPs: people "in" on a Plan whose result picked this event or place (the event when both are set).
    select case when pi.event_id is not null then 'event' else 'place' end, coalesce(pi.event_id, pi.place_id), pm.user_id,
           r.created_at, 'rsvp', r.plan_id
      from public.plan_results r
      join public.pitches pi on pi.id = r.winning_pitch_id
      join public.plan_members pm on pm.plan_id = r.plan_id and pm.state = 'in'
     where r.created_at > base_since and r.created_at <= as_of
    union all
    -- Pitches by people: never Tilly's, never withdrawn ones, never one whose pitcher is gone.
    select case when pi.event_id is not null then 'event' else 'place' end, coalesce(pi.event_id, pi.place_id), pi.pitched_by,
           pi.created_at, 'pitch', pi.plan_id
      from public.pitches pi
     where not pi.by_tilly and pi.status <> 'withdrawn' and pi.pitched_by is not null
       and pi.created_at > base_since and pi.created_at <= as_of
    union all
    -- Picks: the latest result of each Plan (up to the run), counted once, as the organiser. A
    -- cancelled or expired Plan does not count.
    select case when pi.event_id is not null then 'event' else 'place' end, coalesce(pi.event_id, pi.place_id), pl.organiser_id,
           lr.created_at, 'pick', lr.plan_id
      from (select distinct on (r.plan_id) r.plan_id, r.winning_pitch_id, r.created_at
              from public.plan_results r
             where r.created_at <= as_of
             order by r.plan_id, r.created_at desc, r.id desc) lr
      join public.plans pl on pl.id = lr.plan_id and pl.status not in ('cancelled', 'expired')
      join public.pitches pi on pi.id = lr.winning_pitch_id
     where lr.created_at > base_since
    union all
    select case when e.event_id is not null then 'event' else 'place' end, coalesce(e.event_id, e.place_id), pk.user_id,
           e.occurred_at, 'link_out', null::uuid
      from public.events_raw e join pseudo.pseudonym_keys pk on pk.pseudo_id = e.pseudo_user_id
     where e.name in ('outbound_link_tapped', 'ticket_link_tapped')
       and e.occurred_at > base_since and e.occurred_at <= as_of and coalesce(e.place_id, e.event_id) is not null
  ),
  -- Only people with a normal trust score and an active account count.
  own_ok as (
    select o.kind, o.id, o.signal, o.user_id, o.t, o.plan_id
      from own o join public.users u on u.id = o.user_id
     where o.id is not null and u.trust_score >= min_trust and u.status = 'active'
  ),
  -- A Plan suggests an item once, at its first pitch, however many people or days pitch it again: the app
  -- shows the pitch count as a number of Plans, and one Plan must never read as several.
  own_plan as (
    select o.kind, o.id, o.signal, o.user_id, o.t from own_ok o where o.signal <> 'pitch'
    union all
    (select distinct on (o.kind, o.id, o.plan_id) o.kind, o.id, o.signal, o.user_id, o.t
       from own_ok o where o.signal = 'pitch'
      order by o.kind, o.id, o.plan_id, o.t)
  ),
  -- One per trusted person, item, signal and day (days counted back from the run).
  own_one as (
    select o.kind, o.id, o.signal, max(o.t) as t
      from own_plan o
     group by o.kind, o.id, o.signal, o.user_id, floor(extract(epoch from (as_of - o.t)) / 86400)
  ),
  -- Outside mentions: people (voices), never the venue itself, paid posts or suspect rows.
  buzz as (
    select o.kind, o.item_id as id, greatest(o.voices, 0) as n, least(o.observed_at, as_of) as t
      from ranking.buzz_observations o
      join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
     where o.channel in ('mention', 'poster') and not o.is_self and not o.is_paid and not o.suspect
       and o.first_observed_at <= as_of and least(o.observed_at, as_of) > base_since
  ),
  -- Newly found event listings (discovery), from sources still allowed.
  found as (
    select es.event_id as id, es.source_id, es.first_seen as t
      from public.event_sources es
      join public.sources s on s.id = es.source_id and not s.opted_out and not s.paused
     where es.first_seen > base_since and es.first_seen <= as_of
  ),
  sig_all as (
    select kind, id, signal, 1 as n, t from own_one
    union all
    select kind, id, 'buzz_mention', n, t from buzz
    union all
    select 'event', id, 'new_source', 1, t from found
  ),
  sig as (
    select * from sig_all where t > since
  ),
  live as (
    select distinct g.kind, g.id from sig_all g where ranking.trending_live(g.kind, g.id, as_of)
  ),
  per_hour as (
    select g.kind, g.id, g.signal, date_trunc('hour', g.t) as at, sum(g.n)::int as n
      from sig g join live l on l.kind = g.kind and l.id = g.id
     where g.n > 0
     group by 1, 2, 3, 4
  ),
  -- The baseline: counts per item and signal before the window.
  base_counts as (
    select g.kind, g.id, g.signal, sum(g.n)::int as n
      from sig_all g join live l on l.kind = g.kind and l.id = g.id
     where g.t <= since and g.n > 0
     group by 1, 2, 3
  ),
  -- Different Plans behind an item's Plan signals (trusted rows only), in the window and before it.
  plan_counts as (
    select o.kind, o.id,
           count(distinct o.plan_id) filter (where o.t > since) as recent,
           count(distinct o.plan_id) filter (where o.t <= since) as baseline
      from own_ok o join live l on l.kind = o.kind and l.id = o.id
     where o.plan_id is not null
     group by o.kind, o.id
  ),
  -- How many different people or sources stand behind an item inside the window: accounts once each,
  -- outside voices, and listing sources once each.
  people as (
    select x.kind, x.id, sum(x.n)::int as n
      from (select o.kind, o.id, count(distinct o.user_id) as n from own_ok o where o.t > since group by o.kind, o.id
            union all
            select b.kind, b.id, sum(b.n) from buzz b where b.t > since group by b.kind, b.id
            union all
            select 'event', f.id, count(distinct f.source_id) from found f where f.t > since group by f.id) x
      join live l on l.kind = x.kind and l.id = x.id
     group by x.kind, x.id
  )
  select (select coalesce(jsonb_agg(jsonb_build_object(
                   'kind', h.kind, 'id', h.id, 'signal', h.signal, 'count', h.n, 'at', h.at,
                   'cityId', coalesce((select p.city_id from public.places p where h.kind = 'place' and p.id = h.id),
                                      (select e.city_id from public.events e where h.kind = 'event' and e.id = h.id)))
                   order by h.kind, h.id, h.signal, h.at), '[]'::jsonb)
            from per_hour h),
         (select coalesce(jsonb_object_agg(q.kind || ':' || q.id, q.n), '{}'::jsonb) from people q),
         (select coalesce(jsonb_object_agg(b.k, b.counts), '{}'::jsonb)
            from (select c.kind || ':' || c.id as k, jsonb_object_agg(c.signal, c.n) as counts
                    from base_counts c group by c.kind, c.id) b),
         (select coalesce(jsonb_object_agg(l.kind || ':' || l.id, jsonb_build_object(
                   'cityId', coalesce((select p.city_id from public.places p where l.kind = 'place' and p.id = l.id),
                                      (select e.city_id from public.events e where l.kind = 'event' and e.id = l.id)),
                   'category', coalesce((select p.category from public.places p where l.kind = 'place' and p.id = l.id),
                                        (select e.category from public.events e where l.kind = 'event' and e.id = l.id)))),
                 '{}'::jsonb)
            from live l),
         (select coalesce(jsonb_object_agg(c.kind || ':' || c.id, jsonb_build_object('recent', c.recent, 'baseline', c.baseline)),
                          '{}'::jsonb)
            from plan_counts c)
    into obs, ppl, base, cats, plns;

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
    'baseline', base, 'baselineDays', base_days, 'categories', cats, 'plans', plns,
    'autoPublishScore', case when jsonb_typeof(auto) = 'number' and (auto #>> '{}')::real > 0 then auto else 'null'::jsonb end);
end $$;
