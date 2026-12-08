-- pdig_01: the Instagram trends job (P2, plan/19 rows 2.8, 2.12 and 2.13; decision 46).
--
-- A slow job in services/discovery reads, with Nilay's own saved Instagram session, the posts of Nairobi
-- going-out hashtags, venues' location pages and venues' own business accounts. It stores counts only:
--   * discovery_trend_tag_days     posts per hashtag per local day
--   * discovery_trend_venue_days   posts and different posters per venue per day (location pages)
--   * discovery_trend_area_days    posts per area per day (the sum of the area's venues)
--   * discovery_trend_own_posts    dates of posts by venue business accounts
--   * discovery_trend_targets      when each target was last read (least recently read goes first)
--   * discovery_trend_runs         one row per run: requests made and how it ended
-- Every count row carries its source tag and provenance (source_id, read_target, run_id, licence, tool,
-- fetched_at). No poster, handle, caption, post id, shortcode or link has a column here.
--
-- Rights: row-level security on, nothing for anon or authenticated (service only); the writer's role
-- (tonightly_discovery) reads and writes these tables and may call exactly two functions:
--   * private.trends_record_buzz(batch): the job's venue rows into ranking.buzz_observations, forced to
--     family 'instagram', channel 'hashtag' or 'own_post', voice '*', no link, source = the trends source.
--   * private.trends_forget_buzz(place_ids, channels): a takedown removes those rows at once.
--
-- Why venue rows may reach buzz: the trending score (pltrend_01, pltrend_03) reads only channels 'mention'
-- and 'poster', so these rows never enter Trending. ranking.refresh_buzz (b46_03) gives 'hashtag' rows
-- 0.3 x ln(1 + posts) points and 'own_post' rows points only for engagement (0 here); neither counts as a
-- mention or a voice, every family is capped per day and per week, and the 'talked_about' label needs 20
-- mentions from 3 voices in 2 families. One busy account cannot make a place trend or get a label.
--
-- Purge: `discovery purge-source --source ig:trends` marks discovery_sources.opted_out, and a purge of the
-- public.sources row (private.purge_source) writes purge_runs; either deletes every row this source wrote
-- (b46_purge_buzz already deletes its buzz observations on purge_runs).

create table public.discovery_trend_tag_days (
  source_id    text not null references public.discovery_sources (id) on delete cascade,
  tag          text not null check (tag ~ '^[a-z0-9_]{2,60}$'),
  day          date not null,
  posts        integer not null default 0 check (posts between 0 and 100000),
  read_target  text not null,
  run_id       text not null,
  licence      text not null,
  tool         text not null,
  fetched_at   timestamptz not null,
  primary key (source_id, tag, day)
);

create table public.discovery_trend_venue_days (
  source_id    text not null references public.discovery_sources (id) on delete cascade,
  venue_id     text not null check (venue_id ~ '^[a-z0-9][a-z0-9_-]{1,60}$'),
  place_id     uuid,
  area         text,
  day          date not null,
  posts        integer not null default 0 check (posts between 0 and 100000),
  posters      integer not null default 0 check (posters between 0 and 100000),
  read_target  text not null,
  run_id       text not null,
  licence      text not null,
  tool         text not null,
  fetched_at   timestamptz not null,
  primary key (source_id, venue_id, day)
);

create table public.discovery_trend_area_days (
  source_id    text not null references public.discovery_sources (id) on delete cascade,
  area         text not null,
  day          date not null,
  posts        integer not null default 0 check (posts >= 0),
  venues       integer not null default 0 check (venues >= 0),
  read_target  text not null,
  run_id       text not null,
  licence      text not null,
  tool         text not null,
  fetched_at   timestamptz not null,
  primary key (source_id, area, day)
);

create table public.discovery_trend_own_posts (
  source_id    text not null references public.discovery_sources (id) on delete cascade,
  venue_id     text not null check (venue_id ~ '^[a-z0-9][a-z0-9_-]{1,60}$'),
  place_id     uuid,
  posted_at    timestamptz not null,
  day          date not null,
  read_target  text not null,
  run_id       text not null,
  licence      text not null,
  tool         text not null,
  fetched_at   timestamptz not null,
  primary key (source_id, venue_id, posted_at)
);

create table public.discovery_trend_targets (
  source_id     text not null references public.discovery_sources (id) on delete cascade,
  kind          text not null check (kind in ('hashtag', 'location', 'account')),
  target        text not null,
  last_read_at  timestamptz,
  last_outcome  text,
  updated_at    timestamptz not null,
  primary key (source_id, kind, target)
);

create table public.discovery_trend_runs (
  run_id       text primary key,
  source_id    text not null references public.discovery_sources (id) on delete cascade,
  started_at   timestamptz not null,
  finished_at  timestamptz,
  requests     integer not null default 0,
  outcome      text,
  note         text
);
create index discovery_trend_runs_started_idx on public.discovery_trend_runs (source_id, started_at);

alter table public.discovery_trend_tag_days enable row level security;
alter table public.discovery_trend_venue_days enable row level security;
alter table public.discovery_trend_area_days enable row level security;
alter table public.discovery_trend_own_posts enable row level security;
alter table public.discovery_trend_targets enable row level security;
alter table public.discovery_trend_runs enable row level security;

revoke all on public.discovery_trend_tag_days, public.discovery_trend_venue_days, public.discovery_trend_area_days,
  public.discovery_trend_own_posts, public.discovery_trend_targets, public.discovery_trend_runs
  from public, anon, authenticated;

-- The writer's role: these tables, nothing else new.
grant select, insert, update, delete on public.discovery_trend_tag_days, public.discovery_trend_venue_days,
  public.discovery_trend_area_days, public.discovery_trend_own_posts, public.discovery_trend_targets,
  public.discovery_trend_runs to tonightly_discovery;
do $$
declare t text;
begin
  foreach t in array array['discovery_trend_tag_days', 'discovery_trend_venue_days', 'discovery_trend_area_days',
                           'discovery_trend_own_posts', 'discovery_trend_targets', 'discovery_trend_runs'] loop
    execute format('create policy %I on public.%I for all to tonightly_discovery using (true) with check (true)',
                   t || '_discovery_writer', t);
  end loop;
end $$;

-- Venue rows into buzz, through one narrow door -------------------------------------------------------------
create or replace function private.trends_record_buzz(batch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  src uuid;
  clean jsonb;
begin
  if jsonb_typeof(batch) is distinct from 'array' then
    raise exception 'trends_record_buzz expects a JSON array';
  end if;
  select d.source_ref into src from public.discovery_sources d where d.id = 'ig:trends';
  if src is null then
    raise exception 'the trends source ig:trends is not registered';
  end if;
  if exists (select 1 from jsonb_array_elements(batch) x
              where x ->> 'kind' is distinct from 'place'
                 or x ->> 'family' is distinct from 'instagram'
                 or coalesce(x ->> 'channel', '') not in ('hashtag', 'own_post')
                 or x ->> 'voice_key' is distinct from '*'
                 or (x ? 'url' and jsonb_typeof(x -> 'url') <> 'null')
                 or (x ? 'source_id' and x ->> 'source_id' is distinct from src::text)) then
    raise exception 'trends rows must be Instagram counts for a place: channel hashtag or own_post, voice *, no link';
  end if;
  select coalesce(jsonb_agg(x || jsonb_build_object(
           'source_id', src, 'url', null, 'is_self', x ->> 'channel' = 'own_post', 'is_paid', false,
           'suspect', false, 'engagement', 0, 'ticket_signal', null)), '[]'::jsonb)
    into clean from jsonb_array_elements(batch) x;
  return ranking.record_buzz(clean);
end $$;

create or replace function private.trends_forget_buzz(place_ids uuid[], channels text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from ranking.buzz_observations o
   using public.discovery_sources d
   where d.id = 'ig:trends' and o.source_id = d.source_ref and o.kind = 'place'
     and o.item_id = any (place_ids) and o.family = 'instagram'
     and o.channel = any (coalesce(channels, array['hashtag', 'own_post']))
     and o.channel in ('hashtag', 'own_post');
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function private.trends_record_buzz(jsonb), private.trends_forget_buzz(uuid[], text[])
  from public, anon, authenticated;
grant execute on function private.trends_record_buzz(jsonb), private.trends_forget_buzz(uuid[], text[])
  to tonightly_discovery, service_role;

-- Purge: every row the source wrote --------------------------------------------------------------------------
create or replace function private.trends_forget_source(p_source text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.discovery_trend_tag_days where source_id = p_source;
  delete from public.discovery_trend_venue_days where source_id = p_source;
  delete from public.discovery_trend_area_days where source_id = p_source;
  delete from public.discovery_trend_own_posts where source_id = p_source;
  delete from public.discovery_trend_targets where source_id = p_source;
end $$;

-- `discovery purge-source` (store.purge_source) marks the discovery source opted out.
create or replace function private.trends_on_discovery_optout() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.opted_out and not old.opted_out then
    perform private.trends_forget_source(new.id);
    if new.adapter = 'ig_trends' and new.source_ref is not null then
      delete from ranking.buzz_observations where source_id = new.source_ref;
    end if;
  end if;
  return null;
end $$;
create trigger pdig_01_forget_trends after update of opted_out on public.discovery_sources
  for each row execute function private.trends_on_discovery_optout();

-- private.purge_source (staff, the B08 purge) writes a purge_runs row for the public.sources row.
create or replace function private.trends_on_purge_run() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d record;
begin
  for d in select id from public.discovery_sources where source_ref = new.source_id loop
    perform private.trends_forget_source(d.id);
  end loop;
  return null;
end $$;
create trigger pdig_01_purge_trends after insert on public.purge_runs
  for each row execute function private.trends_on_purge_run();

revoke execute on function private.trends_forget_source(text), private.trends_on_discovery_optout(),
  private.trends_on_purge_run() from public, anon, authenticated;
