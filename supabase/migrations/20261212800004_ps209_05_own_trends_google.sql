-- ps209 part 5: trend rows, buzz and trending caches, and the Google content check (plan/20 S11, S12).
--
-- S11. Own trend rows are counts only: `voice_key = '*'` and no link, so no person can be traced.
--      Buzz and trending count an own source's rows only where its market switch is on. A source
--      paused or purged (any source, not only own ones) clears the buzz labels and trending rows of
--      the items it spoke about at once, instead of at the next hourly run.
-- S12. `private.google_content_on()`: true while vendor data or a running google_maps own source is
--      on. A service that holds a Google Places key must refuse to start while it is true.
-- ranking.refresh_buzz and ranking.trending_inputs are replaced whole from their latest definitions
-- (b46_03_buzz_first_seen.sql, ps22_01_trend_signals.sql); only lines marked "ps209" change.

-- S11. Rows --------------------------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select c.conname from pg_catalog.pg_constraint c
            where c.conrelid = 'ranking.buzz_observations'::regclass and c.contype = 'c'
              and pg_catalog.pg_get_constraintdef(c.oid) like '%''mention''::text) OR (voice_key%' loop
    execute format('alter table ranking.buzz_observations drop constraint %I', r.conname);
  end loop;
end $$;
-- '*' is now allowed on mention rows; the trigger below allows it only for own sources.
alter table ranking.buzz_observations add constraint buzz_observations_mention_voice_check
  check (channel <> 'mention' or voice_key not in ('few_left', 'tier_sold_out', 'extra_date'));

create or replace function ranking.buzz_own_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare own boolean;
begin
  select s.type = 'own' into own from public.sources s where s.id = new.source_id;
  if coalesce(own, false) then
    if new.voice_key <> '*' or new.url is not null then
      raise exception 'rows from an own source are counts only: voice_key ''*'' and no link' using errcode = '23514';
    end if;
    -- S11: the importer stores net mentions (mentions - self posts - paid posts), so an own row
    -- is never a venue's own post and never a paid one.
    if new.is_self or new.is_paid then
      raise exception 'rows from an own source never count self or paid posts as mentions' using errcode = '23514';
    end if;
  elsif new.channel = 'mention' and new.voice_key = '*' then
    raise exception 'a mention row needs a voice fingerprint' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger buzz_observations_own_rows before insert or update on ranking.buzz_observations
  for each row execute function ranking.buzz_own_rows();

-- S11. Caches cleared at once --------------------------------------------------------------------------
create or replace function ranking.clear_item_caches(p_kind text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from ranking.buzz b where b.kind = p_kind and b.id = any (p_ids);
  get diagnostics n = row_count;
  delete from ranking.trending_lists l where l.kind = p_kind and l.id = any (p_ids);
  update ranking.trending_entries q set status = 'ended', ended_at = now()
   where q.kind = p_kind and q.item_id = any (p_ids) and q.status in ('waiting', 'published');
  return n;
end $$;

create or replace function ranking.clear_source_caches(p_source uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  k text;
begin
  foreach k in array array['place', 'event'] loop
    n := n + ranking.clear_item_caches(k, coalesce((select array_agg(distinct o.item_id) from ranking.buzz_observations o
                                                     where o.source_id = p_source and o.kind = k), '{}'));
  end loop;
  return n;
end $$;

-- Named to run before B46's b46_purge_buzz, which deletes the observations this needs.
create or replace function ranking.on_purge_run_caches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.clear_source_caches(new.source_id);
  return null;
end $$;
create trigger a_ps209_purge_caches after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_caches();

create or replace function ranking.on_source_stopped_caches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.clear_source_caches(new.id);
  return null;
end $$;
create trigger sources_ps209_stopped_caches after update of paused, opted_out on public.sources
  for each row when ((new.paused or new.opted_out) and not (old.paused or old.opted_out))
  execute function ranking.on_source_stopped_caches();

-- S11. Buzz, with own sources' market switches ----------------------------------------------------------
create or replace function ranking.refresh_buzz(as_of timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.buzz'), '{}'::jsonb);
  wt jsonb := coalesce(cfg -> 'weights', '{}'::jsonb);
  win int := greatest(coalesce((cfg ->> 'window_days')::int, 7), 1);
  weeks int := greatest(coalesce((cfg ->> 'baseline_weeks')::int, 4), 1);
  half real := greatest(coalesce((cfg ->> 'half_life_days')::real, 3), 0.1);
  min_trust real := coalesce((cfg ->> 'min_trust')::real, 0.3);
  self_w real := coalesce((cfg ->> 'self_weight')::real, 0.2);
  paid_w real := coalesce((cfg ->> 'paid_weight')::real, 0.2);
  eng_scale real := greatest(coalesce((cfg ->> 'engagement_scale')::real, 50), 1);
  per_voice int := greatest(coalesce((cfg ->> 'max_mentions_per_voice_day')::int, 3), 1);
  day_cap real := coalesce((cfg ->> 'family_day_cap')::real, 30);
  week_cap real := coalesce((cfg ->> 'family_week_cap')::real, 100);
  min_mentions int := coalesce((cfg ->> 'min_mentions')::int, 20);
  min_families int := coalesce((cfg ->> 'min_families')::int, 2);
  min_voices int := coalesce((cfg ->> 'min_family_voices')::int, 3);
  min_score real := coalesce((cfg ->> 'min_score')::real, 10);
  max_age interval := make_interval(hours => coalesce((cfg ->> 'max_age_hours')::int, 72));
  rise real := coalesce((cfg ->> 'rise_factor')::real, 2);
  min_base real := coalesce((cfg ->> 'min_baseline')::real, 1);
  min_people int := coalesce((cfg ->> 'min_plansy_people')::int, 15);
  fast interval := make_interval(hours => coalesce((cfg ->> 'selling_fast_hours')::int, 48));
  jump real := coalesce((cfg ->> 'jump_factor')::real, 10);
  jump_min real := coalesce((cfg ->> 'jump_min')::real, 20);
  max_suspect real := coalesce((cfg ->> 'max_suspect_share')::real, 0.3);
  suspect_min real := coalesce((cfg ->> 'suspect_min_points')::real, 10);
  since timestamptz := as_of - make_interval(days => 7 * weeks + win);
  written integer;
begin
  delete from ranking.buzz;
  drop table if exists pg_temp.b46_sig;
  drop table if exists pg_temp.b46_items;

  -- Outside signals, from sources still allowed, as points per row. Days count back from the run
  -- (0 = the last 24 hours), as Trending does.
  create temp table b46_sig on commit drop as
  with ext as (
    select o.kind, o.item_id as id, o.family, o.channel, o.voice_key, o.voices, o.mentions, o.engagement, o.ticket_signal,
           o.is_self, o.is_paid, o.suspect, least(o.observed_at, as_of) as observed_at, s.name as source_name,
           floor(extract(epoch from (as_of - least(o.observed_at, as_of))) / 86400)::int as d
      from ranking.buzz_observations o
      join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
     where least(o.observed_at, as_of) >= since and o.first_observed_at <= as_of
       and (s.type <> 'own' or private.own_item_market_on(s.id, o.kind, o.item_id))      -- ps209
  )
  select kind, id, family, channel, d, observed_at, suspect, source_name, ticket_signal,
         (case channel
            when 'mention' then coalesce((wt ->> 'mention')::real, 1) * least(mentions, per_voice * greatest(voices, 1))
                                * case when is_self then self_w else 1 end
            when 'own_post' then coalesce((wt ->> 'own_post')::real, 0.5) * ln(1 + engagement / eng_scale)
            when 'hashtag' then coalesce((wt ->> 'hashtag')::real, 0.3) * ln(1 + mentions)
            when 'poster' then coalesce((wt ->> 'poster')::real, 1) * voices
            when 'ticket_signal' then coalesce((wt ->> ticket_signal)::real, 3)
          end * case when is_paid then paid_w else 1 end)::real as points,
         case when channel in ('mention', 'poster') and not is_self and not is_paid then greatest(voices, 0) else 0 end as mentions,
         case when channel in ('mention', 'poster') and not is_self and not is_paid then voice_key end as voice,
         -- ps209: own counted rows ('*' mentions) give their day's people the way posters do.
         case when (channel = 'poster' or (channel = 'mention' and voice_key = '*' and not is_self)) and not is_paid
              then greatest(voices, 0) else 0 end as poster_voices
    from ext;

  -- Plansy's own signals: trusted, active people; one per person, item, kind and day.
  insert into b46_sig (kind, id, family, channel, d, observed_at, suspect, source_name, ticket_signal, points, mentions, voice, poster_voices)
  with raw as (
    select case when s.place_id is not null then 'place' else 'event' end as kind, coalesce(s.place_id, s.event_id) as id,
           s.user_id, s.created_at as t, 'save' as what
      from public.saves s where s.created_at >= since and s.created_at <= as_of
    union all
    select case when k.place_id is not null then 'place' else 'event' end, coalesce(k.place_id, k.event_id), k.author_id,
           k.created_at, 'take'
      from public.takes k where k.status = 'live' and k.deleted_at is null and k.created_at >= since and k.created_at <= as_of
    union all
    select case when e.place_id is not null then 'place' else 'event' end, coalesce(e.place_id, e.event_id), pk.user_id,
           e.occurred_at, case when e.name = 'share_to_whatsapp' then 'share' else 'search' end
      from public.events_raw e join pseudo.pseudonym_keys pk on pk.pseudo_id = e.pseudo_user_id
     where e.occurred_at >= since and e.occurred_at <= as_of and coalesce(e.place_id, e.event_id) is not null
       and (e.name = 'share_to_whatsapp'
            or (e.name in ('place_viewed', 'event_viewed') and e.properties ->> 'from' in ('search', 'ask')))
  ),
  trusted as (
    select r.kind, r.id, r.user_id, r.what, floor(extract(epoch from (as_of - r.t)) / 86400)::int as d, max(r.t) as t
      from raw r join public.users u on u.id = r.user_id
     where r.id is not null and u.trust_score >= min_trust and u.status = 'active'
     group by 1, 2, 3, 4, 5
  )
  select kind, id, 'plansy', what, d, t, false, 'Plansy', null, coalesce((wt ->> what)::real, 1), 1, user_id::text, 0
    from trusted;

  create temp table b46_items on commit drop as
  with live as (
    select distinct g.kind, g.id from b46_sig g
     where not exists (select 1 from ranking.buzz_optouts x where x.kind = g.kind and x.id = g.id)
       and ((g.kind = 'place' and exists (select 1 from public.places p where p.id = g.id and p.listing_status = 'live'
                                             and p.status <> 'closed_permanently'))
         or (g.kind = 'event' and exists (select 1 from public.events e where e.id = g.id and e.listing_status = 'live'
                                             and e.status not in ('cancelled')
                                             and coalesce(e.ends_at, e.starts_at + interval '6 hours') > as_of)))
  ),
  clean as (select g.* from b46_sig g join live l on l.kind = g.kind and l.id = g.id),
  -- Capped points per family and day; decayed points; this week and the weeks before.
  fam_day as (
    select kind, id, family, d, least(sum(points) filter (where not suspect), day_cap) as pts
      from clean where d < 7 * weeks + win group by kind, id, family, d
  ),
  fam as (
    select kind, id, family,
           least(coalesce(sum(pts * power(0.5, d / half)) filter (where d < win), 0), week_cap) as score,
           least(coalesce(sum(pts) filter (where d < win), 0), week_cap) as week_pts,
           coalesce(sum(pts) filter (where d >= win), 0) as before_pts,
           coalesce(sum(pts) filter (where d = 0), 0) as today_pts,
           coalesce(sum(pts) filter (where d between 1 and 28), 0) as month_pts
      from fam_day group by kind, id, family
  ),
  fam_count as (
    select kind, id, family,
           sum(mentions) filter (where d < win and not suspect) as mentions,
           -- different voices this week; posters are counted per day, so the busiest day stands in
           greatest(count(distinct voice) filter (where d < win and not suspect and voice is not null and voice <> '*'),
                    coalesce(max(poster_voices) filter (where d < win and not suspect), 0)) as voices,
           max(observed_at) filter (where d < win and not suspect) as newest,
           sum(points) filter (where d < win and suspect) as suspect_pts,
           sum(points) filter (where d < win) as all_pts
      from clean group by kind, id, family
  ),
  joined as (
    select f.kind, f.id, f.family, f.score, f.week_pts, f.before_pts, f.today_pts, f.month_pts,
           coalesce(c.mentions, 0) as mentions, coalesce(c.voices, 0) as voices, c.newest,
           coalesce(c.suspect_pts, 0) as suspect_pts, coalesce(c.all_pts, 0) as all_pts
      from fam f left join fam_count c using (kind, id, family)
  )
  select kind, id,
         sum(score)::real as score, sum(week_pts)::real as week_pts,
         (sum(least(before_pts, week_cap * weeks)) / weeks)::real as baseline,
         sum(today_pts)::real as day_pts, (sum(month_pts) / 28)::real as day_avg,
         sum(mentions)::int as mentions,
         coalesce(array_agg(family order by mentions desc, score desc, family)
                    filter (where voices >= min_voices and mentions > 0), '{}') as families,
         jsonb_object_agg(family, jsonb_build_object('mentions', mentions, 'voices', voices,
                                                     'points', round(week_pts::numeric, 2))) as by_family,
         coalesce(max(voices) filter (where family = 'plansy'), 0)::int as plansy_people,
         max(newest) as newest_at,
         max(newest) filter (where family = 'plansy') as plansy_newest,
         (sum(suspect_pts) / nullif(sum(all_pts), 0))::real as suspect_share,
         sum(all_pts)::real as all_pts
    from joined group by kind, id;

  insert into ranking.buzz (kind, id, city_id, label, mentions, families, by_family, score, week_points, baseline, rising,
                            plansy_people, ticket, newest_at, day_points, suspect_share, held, held_reason, computed_at)
  select i.kind, i.id,
         coalesce((select city_id from public.places where i.kind = 'place' and id = i.id),
                  (select city_id from public.events where i.kind = 'event' and id = i.id)),
         case
           when h.reason is not null then null
           when t.signal is not null then 'selling_fast'
           when i.mentions >= min_mentions and cardinality(i.families) >= min_families and i.score >= min_score
                and i.newest_at >= as_of - max_age then 'talked_about'
           when i.plansy_people >= min_people and i.plansy_newest >= as_of - max_age then 'saved_on_plansy'
         end,
         i.mentions, i.families, i.by_family, i.score, i.week_pts, i.baseline,
         i.baseline >= min_base and i.week_pts >= rise * i.baseline,
         i.plansy_people,
         case when t.signal is not null then jsonb_build_object('signal', t.signal, 'source', t.source_name, 'seen_at', t.seen_at) end,
         i.newest_at, i.day_pts, coalesce(i.suspect_share, 0),
         h.reason is not null, coalesce(h.reason, case when rel.id is not null and h.would_hold then 'released' end),
         as_of
    from b46_items i
    -- Selling fast: the newest ticket signal in the window, for an event still on sale.
    left join lateral (
      select g.ticket_signal as signal, g.source_name, g.observed_at as seen_at
        from b46_sig g join public.events e on e.id = g.id
       where i.kind = 'event' and g.kind = 'event' and g.id = i.id and g.channel = 'ticket_signal' and not g.suspect
         and g.observed_at >= as_of - fast and e.status not in ('sold_out', 'cancelled', 'postponed')
       order by g.observed_at desc limit 1) t on true
    left join ranking.buzz_releases rel on rel.kind = i.kind and rel.id = i.id and rel.released_at > as_of - interval '1 day'
    cross join lateral (
      select case when i.day_pts >= jump_min and i.day_pts >= jump * greatest(i.day_avg, 0.5) then 'jumped_in_a_day'
                  when i.all_pts >= suspect_min and coalesce(i.suspect_share, 0) > max_suspect then 'suspect_signals' end as why
    ) j
    cross join lateral (
      select j.why is not null as would_hold, case when rel.id is null then j.why end as reason
    ) h;
  get diagnostics written = row_count;
  return written;
end $$;

-- S11. Trending inputs, with own sources' market switches -----------------------------------------------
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
       and (s.type <> 'own' or private.own_item_market_on(s.id, o.kind, o.item_id))      -- ps209
  ),
  -- Newly found event listings (discovery), from sources still allowed.
  found as (
    select es.event_id as id, es.source_id, es.first_seen as t
      from public.event_sources es
      join public.sources s on s.id = es.source_id and not s.opted_out and not s.paused
     where es.first_seen > base_since and es.first_seen <= as_of
       and (s.type <> 'own' or private.own_item_market_on(s.id, 'event', es.event_id))   -- ps209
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

-- S12. Google content check ---------------------------------------------------------------------------
-- Is Google Maps content obtained outside Google switched on anywhere: bought vendor data (B27), or a
-- running own source collected from Google Maps? A service holding a Google Places key must refuse to
-- start while this is true (Google's platform terms; plan/20 section 8).
create or replace function private.google_content_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.vendor_source_on()
      or exists (select 1 from public.sources s join public.own_sources o on o.source_id = s.id
                  where s.type = 'own' and o.platform = 'google_maps' and not s.paused and not s.opted_out)
$$;

-- Rights -----------------------------------------------------------------------------------------------
revoke execute on function ranking.buzz_own_rows(), ranking.clear_item_caches(text, uuid[]),
  ranking.clear_source_caches(uuid), ranking.on_purge_run_caches(), ranking.on_source_stopped_caches(),
  private.google_content_on() from public, anon, authenticated;
revoke execute on function ranking.buzz_own_rows(), ranking.on_purge_run_caches(), ranking.on_source_stopped_caches()
  from service_role;
grant execute on function private.google_content_on(), ranking.clear_item_caches(text, uuid[]),
  ranking.clear_source_caches(uuid) to service_role;
