-- B46 review fix 1 (docs/product/19). Two majors from review round 1.
--
-- 1. The hourly run is pinned to the start of the hour, but a signal seen again later in that hour moved
--    observed_at past as_of, so the run dropped it and labels blinked off (and a retry of the hour gave
--    different labels). Now each row keeps first_observed_at (set once, never moved). A run counts a row
--    when it was first seen by as_of, and reads its time as least(observed_at, as_of). The same hour run
--    twice gives the same rows, whatever was seen again in between.
-- 2. ranking.buzz_runs held a select grant to service_role, against the B25 rule that no role holds a
--    right on a ranking table. The grant is revoked; ops read the log through ranking.buzz_run_log().

alter table ranking.buzz_observations add column first_observed_at timestamptz;
update ranking.buzz_observations set first_observed_at = observed_at where first_observed_at is null;
alter table ranking.buzz_observations alter column first_observed_at set not null;

create or replace function ranking.set_buzz_first_seen() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_observed_at := new.observed_at;
  return new;
end $$;
create trigger b46_first_seen before insert on ranking.buzz_observations
  for each row execute function ranking.set_buzz_first_seen();
create or replace function ranking.keep_buzz_first_seen() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_observed_at := old.first_observed_at;
  return new;
end $$;
create trigger b46_keep_first_seen before update on ranking.buzz_observations
  for each row execute function ranking.keep_buzz_first_seen();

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
         case when channel = 'poster' and not is_paid then greatest(voices, 0) else 0 end as poster_voices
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

revoke select on ranking.buzz_runs from service_role;

create or replace function ranking.buzz_run_log(max_rows integer default 48)
returns table (hour timestamptz, items integer, labels integer, held integer, runs integer, first_run_at timestamptz, last_run_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.hour, r.items, r.labels, r.held, r.runs, r.first_run_at, r.last_run_at
    from ranking.buzz_runs r order by r.hour desc limit least(greatest(coalesce(max_rows, 48), 1), 2200)
$$;
revoke execute on function ranking.buzz_run_log(integer) from public, anon, authenticated;
grant execute on function ranking.buzz_run_log(integer) to service_role;

revoke execute on function ranking.set_buzz_first_seen(), ranking.keep_buzz_first_seen() from public, anon, authenticated, service_role;
