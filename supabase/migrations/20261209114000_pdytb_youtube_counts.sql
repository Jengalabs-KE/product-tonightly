-- pdytb: YouTube trend counts per place or event (services/ingest/YOUTUBE.md).
--
-- The job `python -m tonightly_ingest.youtube` reads the official YouTube Data API with an API key.
-- Its verdict on YouTube's developer policies is `forbidden` (derived metrics, mixing with other
-- data), so today it writes nothing. The tables exist so the job, its takedown path and its tests are
-- complete if Nilay gets YouTube's written approval.
--
-- What this adds:
--   * ranking.youtube_counts: one row per (place or event, Nairobi day, source): how many recent
--     videos name the item and the total of their views, the query and API method used, and when it
--     was fetched. Never a video id, title, channel, author, description or thumbnail. Each row
--     expires 30 days after it was fetched at the latest (policy III.E.4.b and d); the job deletes
--     expired rows on every run.
--   * ranking.youtube_optouts: items taken down from this source. No later run reads them.
--   * ranking.youtube_calls: the call ledger the daily quota budget is counted from (no content).
--   * The source switch (b08_17): a paused or opted-out source cannot add or move rows (55000).
--   * A purge of the source deletes its counts in the same transaction (as b46_01 does for buzz).
-- It does not touch ranking.buzz_observations. Nothing reads these counts yet; the trending score
-- (ps208) must not, while the verdict is not `allowed`.

create schema if not exists ranking;

create table ranking.youtube_counts (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('place', 'event')),
  item_id      uuid not null,
  day          date not null,                                   -- Nairobi (the city's) local day of the fetch
  source_id    uuid not null references public.sources (id) on delete cascade,
  video_count  integer not null check (video_count between 0 and 1000),
  view_total   bigint not null check (view_total >= 0),
  query        text not null check (length(query) between 1 and 200),
  api_method   text not null check (api_method in ('search.list', 'search.list+videos.list')),
  fetched_at   timestamptz not null,
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (kind, item_id, day, source_id),
  check (expires_at > fetched_at and expires_at <= fetched_at + interval '30 days'),
  check (video_count > 0 or view_total = 0)
);
create index youtube_counts_item_idx on ranking.youtube_counts (kind, item_id, fetched_at);
create index youtube_counts_expiry_idx on ranking.youtube_counts (expires_at);
create index youtube_counts_source_idx on ranking.youtube_counts (source_id);
create trigger youtube_counts_touch before update on ranking.youtube_counts
  for each row execute function public.touch_updated_at();
create trigger youtube_counts_source_switch before insert or update of source_id on ranking.youtube_counts
  for each row execute function private.source_accepts_writes();
alter table ranking.youtube_counts enable row level security;

comment on table ranking.youtube_counts is
  'pdytb. YouTube Data API counts per place or event and day. Counts only; expires within 30 days (YouTube developer policies III.E.4). Not to be mixed into any score while services/ingest/YOUTUBE.md says forbidden.';

-- Taken down from this source: the job never searches these again.
create table ranking.youtube_optouts (
  kind        text not null check (kind in ('place', 'event')),
  id          uuid not null,
  request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (kind, id)
);
alter table ranking.youtube_optouts enable row level security;

-- One row per API call, written before the call, so a crash still counts it. Kept 7 days.
create table ranking.youtube_calls (
  id         bigint generated always as identity primary key,
  quota_day  date not null,                                      -- Pacific day: YouTube's quota resets at midnight PT
  method     text not null check (method in ('search.list', 'videos.list')),
  units      integer not null check (units between 1 and 100),
  called_at  timestamptz not null default now()
);
create index youtube_calls_day_idx on ranking.youtube_calls (quota_day, method);
alter table ranking.youtube_calls enable row level security;

-- A purge of the source takes its counts with it (private.purge_source writes purge_runs first).
create or replace function ranking.on_purge_run_youtube() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.youtube_counts where source_id = new.source_id;
  return null;
end $$;
create trigger pdytb_purge_youtube after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_youtube();

-- An opt-out row removes the item's counts in the same transaction, whoever adds it.
create or replace function ranking.on_optout_youtube() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.youtube_counts where kind = new.kind and item_id = new.id;
  return null;
end $$;
create trigger pdytb_optout_youtube after insert on ranking.youtube_optouts
  for each row execute function ranking.on_optout_youtube();

-- Rights: as the rest of schema ranking, nothing for app roles.
revoke all on ranking.youtube_counts, ranking.youtube_optouts, ranking.youtube_calls
  from public, anon, authenticated, service_role;
revoke execute on function ranking.on_purge_run_youtube(), ranking.on_optout_youtube()
  from public, anon, authenticated, service_role;
