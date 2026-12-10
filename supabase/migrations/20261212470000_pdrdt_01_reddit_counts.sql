-- pdrdt: Reddit mention counts. How often a known place or live event was named in a subreddit on a day,
-- read through Reddit's official Data API by `discovery reddit-counts` (services/discovery/src/discovery/
-- reddit_counts.py). The job ships switched off, behind a closed terms gate.
--
-- Counts only: the item, the subreddit, the day and a number, with the source, the API endpoint, the licence
-- class and when it was read. No username, author id, post or comment id, link, title or text has a column
-- here, and the checks below keep text out of the columns there are.
--
-- This is outside buzz: it does not touch ranking.buzz_observations or the trending score (plan 2.8 is its
-- own task), and it never changes a rating.
--
-- Rows go when:
--   * the source is purged (private.purge_source writes a purge_runs row: trigger below) or deleted (cascade);
--   * the discovery source is opted out (the CLI's purge-source sets discovery_sources.opted_out: trigger below);
--   * the item is taken down (discovery_items.visibility -> 'taken_down': trigger below) or deleted (cascade).
-- A paused or opted-out source refuses new rows (private.source_accepts_writes, 55000).

create table public.reddit_mention_counts (
  source_key    text not null references public.discovery_sources (id) on delete cascade,  -- 'reddit:nairobi'
  source_id     uuid not null references public.sources (id) on delete cascade,
  item_kind     text not null check (item_kind in ('place', 'event')),
  item_id       text not null references public.discovery_items (id) on delete cascade
                check (item_id ~ '^[A-Za-z0-9_:.-]{1,80}$'),
  subreddit     text not null check (subreddit ~ '^[A-Za-z0-9_]{2,21}$'),
  day           date not null,
  mentions      integer not null check (mentions > 0),
  endpoint      text not null check (endpoint ~ '^/r/[A-Za-z0-9_]{2,21}/(new|comments)$'),
  licence_class text not null check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page')),
  fetched_at    timestamptz not null,
  primary key (source_key, subreddit, endpoint, day, item_kind, item_id)
);
create index reddit_mention_counts_item_idx on public.reddit_mention_counts (item_id);
create index reddit_mention_counts_source_idx on public.reddit_mention_counts (source_id);
alter table public.reddit_mention_counts enable row level security;

-- Service-only: the writer's role and the service key. No app role reads or writes it.
revoke all on public.reddit_mention_counts from public, anon, authenticated;
grant select, insert, update, delete on public.reddit_mention_counts to tonightly_discovery;
grant select, insert, update, delete on public.reddit_mention_counts to service_role;
create policy reddit_mention_counts_discovery_writer on public.reddit_mention_counts
  for all to tonightly_discovery using (true) with check (true);

-- A paused or opted-out source refuses new rows (55000), as every table that records a source.
create trigger reddit_mention_counts_source_switch before insert or update of source_id on public.reddit_mention_counts
  for each row execute function private.source_accepts_writes();

-- A purge of the source removes its counts in the same transaction (purge_source writes purge_runs first).
create or replace function private.pdrdt_purge_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reddit_mention_counts where source_id = new.source_id;
  return null;
end $$;
create trigger pdrdt_purge_counts after insert on public.purge_runs
  for each row execute function private.pdrdt_purge_counts();

-- The discovery kill switch (`discovery purge-source`) opts the discovery source out: its counts go at once.
create or replace function private.pdrdt_source_opted_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.opted_out and not old.opted_out then
    delete from public.reddit_mention_counts where source_key = new.id;
  end if;
  return null;
end $$;
create trigger pdrdt_source_opted_out after update of opted_out on public.discovery_sources
  for each row execute function private.pdrdt_source_opted_out();

-- A takedown of an item removes its counts; the job never counts an item that is not live.
create or replace function private.pdrdt_item_taken_down() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'taken_down' and old.visibility is distinct from 'taken_down' then
    delete from public.reddit_mention_counts where item_id = new.id;
  end if;
  return null;
end $$;
create trigger pdrdt_item_taken_down after update of visibility on public.discovery_items
  for each row execute function private.pdrdt_item_taken_down();

revoke execute on function private.pdrdt_purge_counts(), private.pdrdt_source_opted_out(),
  private.pdrdt_item_taken_down() from public, anon, authenticated;

comment on table public.reddit_mention_counts is
  'pdrdt: daily counts of how often a known place or live event was named in a subreddit (Reddit Data API, '
  'application-only). Counts only: no username, author, post id, link or text. Service-only. Removed on purge, '
  'opt-out and takedown. Not part of buzz or the trending score.';
