-- B46 social buzz label, step 2: the signal (docs/product/19).
--
-- Buzz answers "are people out there talking about this, right now?" It is a separate score from
-- Trending (ranking.momentum): it is shown as a label, it changes no rating, no group score and, in v1,
-- no feed order (ranking.buzz.feed_weight is 0).
--
-- What this adds:
--   * ranking.buzz_observations: outside signals the discovery adapters write (Instagram Business
--     Discovery once approved, connected venue accounts, ticket pages, press, forwarded posters), as
--     counts. An outside account is a keyed fingerprint, never a handle; a forwarded poster is a count
--     of people, never a number. Written only through ranking.record_buzz().
--   * ranking.buzz: one row per place or event, rebuilt by ranking.refresh_buzz() every hour, with the
--     label it may show (selling_fast, talked_about, saved_on_plansy, or none).
--   * ranking.buzz_releases (a person looked at a held item) and ranking.buzz_optouts (a venue asked
--     for no label).
--   * ranking.buzz_labels() and ranking.buzz_sources() for the API to decorate cards and the buzz sheet.
--   * A purge of a source deletes its buzz observations in the same transaction.
--   * wh_export.buzz_observations for the warehouse: counts and flags only, no link, no fingerprint.
--
-- Plansy's own signals (saves, Takes, shares to WhatsApp, searches and Ask that led to the page) are
-- read from their own tables at refresh time and never copied here. Only people with a normal trust
-- score count, one per person, item, kind and day, as Trending.

-- Outside observations -----------------------------------------------------------------------------------

create table ranking.buzz_observations (
  id             bigint generated always as identity primary key,
  kind           text not null check (kind in ('place', 'event')),
  item_id        uuid not null,
  source_id      uuid not null references public.sources (id) on delete cascade,
  family         text not null check (family in ('instagram', 'facebook', 'tiktok', 'ticketing', 'press', 'whatsapp')),
  channel        text not null check (channel in ('mention', 'own_post', 'hashtag', 'ticket_signal', 'poster')),
  day            date not null,                       -- the local day of the signal (Nairobi, or the city's)
  -- Who: a keyed fingerprint (hex) of the outside account or outlet; '*' for a counted channel (posters);
  -- the signal's own name for ticket signals. A handle, name or number cannot pass the check.
  voice_key      text not null check (voice_key ~ '^([0-9a-f]{16,128}|\*|few_left|tier_sold_out|extra_date)$'),
  voices         integer not null default 1 check (voices between 0 and 100000),     -- people behind the row
  mentions       integer not null default 0 check (mentions between 0 and 100000),  -- posts or pieces that day
  engagement     integer not null default 0 check (engagement >= 0),   -- likes and comments above the account's normal
  ticket_signal  text check (ticket_signal in ('few_left', 'tier_sold_out', 'extra_date')),
  is_self        boolean not null default false,      -- the venue or promoter about itself
  is_paid        boolean not null default false,      -- marked as a paid partnership
  suspect        boolean not null default false,      -- bot patterns seen by the adapter: never counts
  url            text check (url is null or url ~ '^https?://'),   -- credit link for the buzz sheet; never exported
  observed_at    timestamptz not null,                -- the newest post or page check counted in this row
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (kind, item_id, source_id, channel, day, voice_key),
  check ((channel = 'ticket_signal') = (ticket_signal is not null)),
  check (channel <> 'ticket_signal' or (family = 'ticketing' and voice_key = ticket_signal)),
  check (channel <> 'poster' or (family = 'whatsapp' and voice_key = '*')),
  check (channel <> 'mention' or voice_key not in ('*', 'few_left', 'tier_sold_out', 'extra_date'))
);
create index buzz_observations_item_idx on ranking.buzz_observations (kind, item_id, observed_at);
create index buzz_observations_time_idx on ranking.buzz_observations (observed_at);
create index buzz_observations_source_idx on ranking.buzz_observations (source_id);
create trigger buzz_observations_touch before update on ranking.buzz_observations
  for each row execute function public.touch_updated_at();
alter table ranking.buzz_observations enable row level security;

-- A venue that asked for no buzz label. Ops add rows; the label goes at the next run.
create table ranking.buzz_optouts (
  kind        text not null check (kind in ('place', 'event')),
  id          uuid not null,
  reason      text not null default '',
  created_at  timestamptz not null default now(),
  primary key (kind, id)
);
alter table ranking.buzz_optouts enable row level security;

-- Items ops have looked at and released: not held again for a day (as ranking.momentum_releases).
create table ranking.buzz_releases (
  kind        text not null check (kind in ('place', 'event')),
  id          uuid not null,
  released_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table ranking.buzz_releases enable row level security;

-- One row per item with any buzz signal in the window.
create table ranking.buzz (
  kind            text not null check (kind in ('place', 'event')),
  id              uuid not null,
  city_id         uuid,
  label           text check (label in ('selling_fast', 'talked_about', 'saved_on_plansy')),
  mentions        integer not null,      -- shown count: one per account or person per day, 7 days, not self, paid or suspect
  families        text[] not null,       -- families with enough voices, loudest first
  by_family       jsonb not null,        -- {"instagram": {"mentions": 41, "voices": 23, "points": 30.5}, ...}
  score           real not null,         -- decayed and capped points (for a later ranking test)
  week_points     real not null,         -- capped points this week, not decayed
  baseline        real not null,         -- average week of the weeks before
  rising          boolean not null,
  plansy_people   integer not null,      -- trusted people on Plansy this week
  ticket          jsonb,                 -- {"signal": "few_left", "source": "Mookh", "seen_at": ...}
  newest_at       timestamptz,
  day_points      real not null,
  suspect_share   real not null,
  held            boolean not null default false,
  held_reason     text,
  computed_at     timestamptz not null,
  primary key (kind, id)
);
create index buzz_label_idx on ranking.buzz (city_id, label) where label is not null;
alter table ranking.buzz enable row level security;

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.buzz', $j${
     "window_days": 7, "baseline_weeks": 4, "half_life_days": 3, "min_trust": 0.3,
     "weights": {"mention": 1, "own_post": 0.5, "hashtag": 0.3, "poster": 1,
                 "few_left": 3, "tier_sold_out": 4, "extra_date": 4,
                 "save": 1, "take": 2, "share": 1.5, "search": 0.5},
     "self_weight": 0.2, "paid_weight": 0.2, "engagement_scale": 50, "max_mentions_per_voice_day": 3,
     "family_day_cap": 30, "family_week_cap": 100,
     "min_mentions": 20, "min_families": 2, "min_family_voices": 3, "min_score": 10, "max_age_hours": 72,
     "rise_factor": 2, "min_baseline": 1, "min_plansy_people": 15, "selling_fast_hours": 48,
     "jump_factor": 10, "jump_min": 20, "max_suspect_share": 0.3, "suspect_min_points": 10,
     "scale": 20, "feed_weight": 0
   }$j$::jsonb, false,
   'B46. docs/product/19 buzz label. feed_weight stays 0 until an A/B test (docs/product/18).')
on conflict (scope, key) do nothing;

-- Writing observations ---------------------------------------------------------------------------------
-- The discovery writer sends a batch as a JSON array. Re-sending the same row is safe: counts keep the
-- larger value and flags stay set. Rows for an unknown item, an unknown, paused or opted-out source, or
-- a source the item's market switches off, are skipped and counted. Returns {"written": n, "skipped": n}.
create or replace function ranking.record_buzz(batch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  written integer;
  total integer;
begin
  if jsonb_typeof(batch) is distinct from 'array' then
    raise exception 'record_buzz expects a JSON array';
  end if;
  total := jsonb_array_length(batch);
  with r as (
    select x.kind, x.item_id, x.source_id, x.family, x.channel, x.voice_key,
           coalesce(x.voices, 1) as voices, coalesce(x.mentions, case when x.channel in ('mention', 'own_post') then 1 else 0 end) as mentions,
           coalesce(x.engagement, 0) as engagement, x.ticket_signal,
           coalesce(x.is_self, x.channel = 'own_post') as is_self, coalesce(x.is_paid, false) as is_paid,
           coalesce(x.suspect, false) as suspect, x.url, x.observed_at,
           coalesce(x.day, (x.observed_at at time zone coalesce(
             (select c.time_zone from public.cities c
               where c.id = coalesce((select p.city_id from public.places p where x.kind = 'place' and p.id = x.item_id),
                                     (select e.city_id from public.events e where x.kind = 'event' and e.id = x.item_id))),
             'Africa/Nairobi'))::date) as day
      from jsonb_to_recordset(batch) as x(kind text, item_id uuid, source_id uuid, family text, channel text, voice_key text,
                                          voices integer, mentions integer, engagement integer, ticket_signal text,
                                          is_self boolean, is_paid boolean, suspect boolean, url text,
                                          observed_at timestamptz, day date)
  ),
  ok as (
    select r.* from r join public.sources s on s.id = r.source_id and not s.opted_out and not s.paused
     where r.observed_at is not null
       and ((r.kind = 'place' and exists (select 1 from public.places p where p.id = r.item_id))
         or (r.kind = 'event' and exists (select 1 from public.events e where e.id = r.item_id)))
  ),
  -- One row per key in a batch (the largest counts win), so the upsert never touches a row twice.
  one as (
    select kind, item_id, source_id, family, channel, day, voice_key,
           max(voices) as voices, max(mentions) as mentions, max(engagement) as engagement,
           max(ticket_signal) as ticket_signal, bool_or(is_self) as is_self, bool_or(is_paid) as is_paid,
           bool_or(suspect) as suspect, max(url) as url, max(observed_at) as observed_at
      from ok group by kind, item_id, source_id, family, channel, day, voice_key
  )
  insert into ranking.buzz_observations as o (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions,
                                              engagement, ticket_signal, is_self, is_paid, suspect, url, observed_at)
  select kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, engagement, ticket_signal,
         is_self, is_paid, suspect, url, observed_at from one
  on conflict (kind, item_id, source_id, channel, day, voice_key) do update set
    voices = greatest(o.voices, excluded.voices),
    mentions = greatest(o.mentions, excluded.mentions),
    engagement = greatest(o.engagement, excluded.engagement),
    is_self = o.is_self or excluded.is_self,
    is_paid = o.is_paid or excluded.is_paid,
    suspect = o.suspect or excluded.suspect,
    url = coalesce(excluded.url, o.url),
    observed_at = greatest(o.observed_at, excluded.observed_at);
  get diagnostics written = row_count;
  return jsonb_build_object('written', written, 'skipped', total - written);
end $$;

-- A purge of a source takes its buzz with it, in the same transaction (private.purge_source starts by
-- writing its purge_runs row). The warehouse drops the rows from the lake (specs.py, purged with source).
create or replace function ranking.on_purge_run_buzz() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.buzz_observations where source_id = new.source_id;
  return null;
end $$;
create trigger b46_purge_buzz after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_buzz();

-- Computing buzz ---------------------------------------------------------------------------------------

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
           o.is_self, o.is_paid, o.suspect, o.observed_at, s.name as source_name,
           floor(extract(epoch from (as_of - o.observed_at)) / 86400)::int as d
      from ranking.buzz_observations o
      join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
     where o.observed_at >= since and o.observed_at <= as_of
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

-- A person in ops has looked at a held item and says the buzz is real.
create or replace function ranking.release_buzz_hold(item_kind text, item_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into ranking.buzz_releases (kind, id, released_at)
  values (item_kind, item_id, greatest(now(), coalesce((select computed_at from ranking.buzz where kind = item_kind and id = item_id), now())))
  on conflict (kind, id) do update set released_at = excluded.released_at;
  update ranking.buzz set held = false, held_reason = 'released' where kind = item_kind and id = item_id and held;
  return found;
end $$;

-- Buzz mapped to 0-1 for a later ranking test; 0 when held. Not used by any feed while feed_weight is 0.
create or replace function ranking.buzz01(b ranking.buzz, scale real) returns real
language sql immutable parallel safe as $$
  select case when b.kind is null or b.held or b.score <= 0 then 0 else (b.score / (b.score + greatest(scale, 1)))::real end
$$;

-- Reading buzz -----------------------------------------------------------------------------------------
-- The labels for a page of cards. Items with no label, held, opted out or no longer live return nothing.
-- `items` is a JSON array of {"kind": "place"|"event", "id": uuid}.
create or replace function ranking.buzz_labels(items jsonb) returns table (kind text, id uuid, buzz jsonb)
language sql stable security definer set search_path = '' as $$
  select b.kind, b.id,
         jsonb_build_object(
           'label', b.label, 'mentions', b.mentions, 'families', to_jsonb(b.families), 'rising', b.rising,
           'plansy_people', b.plansy_people, 'ticket', b.ticket, 'by_family', b.by_family,
           'newest_at', b.newest_at, 'as_of', b.computed_at)
    from jsonb_to_recordset(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) as x(kind text, id uuid)
    join ranking.buzz b on b.kind = x.kind and b.id = x.id
   where b.label is not null and not b.held
     and not exists (select 1 from ranking.buzz_optouts o where o.kind = b.kind and o.id = b.id)
     and ((b.kind = 'place' and exists (select 1 from public.places p where p.id = b.id and p.listing_status = 'live'))
       or (b.kind = 'event' and exists (select 1 from public.events e where e.id = b.id and e.listing_status = 'live'
                                            and e.status not in ('cancelled'))))
$$;

-- The buzz sheet: the outside posts and pages we counted this week, newest first, with links for credit.
-- Self-posts, paid posts and suspect rows are not listed (they are not counted as mentions either).
create or replace function ranking.buzz_sources(item_kind text, item_id uuid, max_rows integer default 30)
returns table (family text, channel text, source text, url text, mentions integer, observed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.family, o.channel, s.name, o.url, o.mentions, o.observed_at
    from ranking.buzz_observations o join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
   where o.kind = item_kind and o.item_id = buzz_sources.item_id
     and o.observed_at >= now() - make_interval(days => coalesce((private.config_value('ranking.buzz') ->> 'window_days')::int, 7))
     and o.channel in ('mention', 'poster', 'ticket_signal') and not o.is_self and not o.is_paid and not o.suspect
     and exists (select 1 from ranking.buzz b where b.kind = item_kind and b.id = buzz_sources.item_id
                   and b.label is not null and not b.held)
   order by o.observed_at desc
   limit least(greatest(max_rows, 0), 100)
$$;

-- Rights: as the rest of schema ranking, the service key only.
revoke all on ranking.buzz_observations, ranking.buzz, ranking.buzz_releases, ranking.buzz_optouts
  from public, anon, authenticated, service_role;
revoke execute on function ranking.record_buzz(jsonb), ranking.refresh_buzz(timestamptz),
  ranking.release_buzz_hold(text, uuid), ranking.buzz_labels(jsonb), ranking.buzz_sources(text, uuid, integer),
  ranking.on_purge_run_buzz(), ranking.buzz01(ranking.buzz, real)
  from public, anon, authenticated;
grant execute on function ranking.record_buzz(jsonb), ranking.refresh_buzz(timestamptz),
  ranking.release_buzz_hold(text, uuid), ranking.buzz_labels(jsonb), ranking.buzz_sources(text, uuid, integer)
  to service_role;

-- The warehouse: counts and flags only. No link, no fingerprint (voice_key) reaches the lake.
create view wh_export.buzz_observations with (security_barrier = true) as
  select o.id, o.kind, o.item_id, case when o.kind = 'place' then o.item_id end as place_id,
         case when o.kind = 'event' then o.item_id end as event_id, o.source_id, o.family, o.channel, o.day,
         o.voices, o.mentions, o.engagement, o.ticket_signal, o.is_self, o.is_paid, o.suspect, o.observed_at,
         o.created_at, o.updated_at as _changed_at
    from ranking.buzz_observations o;
grant select on wh_export.buzz_observations to tonightly_warehouse;
