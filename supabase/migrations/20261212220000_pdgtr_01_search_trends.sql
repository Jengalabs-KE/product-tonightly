-- pdgtr: hourly search-trend counts (plan/19 2.8 input, 2.12 "trends hourly"), written by the discovery
-- job `discovery search-trends` (services/discovery/src/discovery/search_trends.py). The source ships
-- switched off (gtrends:nairobi, enabled = false).
--
-- Counts only: the term, the area code, the hour, the approximate traffic, and provenance (source,
-- feed URL, licence class, fetched_at). Never news headlines, links or pictures, and only terms that
-- match a known place, venue, live event or going-out word (the job drops every other term, a
-- person's name included, before anything is written).
--
-- One row per source, area, term and hour: reading the same hour again changes nothing.
-- Rows belong to a source in public.sources and in the discovery store; they go when the source is
-- purged (private.purge_source -> purge_discovery_source, or the job's own purge-source, both set
-- discovery_sources.opted_out) or opted out, and when either source row is deleted.
-- This does not touch ranking.buzz_observations or the trending score (plan 2.8 is its own task).

create table public.discovery_search_trends (
  id              bigint generated always as identity primary key,
  source_key      text not null references public.discovery_sources (id) on delete cascade,  -- 'gtrends:nairobi'
  source_id       uuid not null references public.sources (id) on delete cascade,
  term            text not null check (char_length(term) between 1 and 120),
  term_key        text not null check (term_key ~ '^[a-z0-9 ]{1,120}$'),            -- normalised term
  area            text not null check (area ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$'),      -- 'KE', or a region code
  hour            timestamptz not null check (hour = date_trunc('hour', hour)),
  approx_traffic  integer not null check (approx_traffic >= 0),
  feed_url        text not null check (feed_url ~ '^https://trends\.google\.com/trending/rss\?geo=[A-Z]{2}$'),
  licence_class   text not null check (char_length(licence_class) between 1 and 60),
  fetched_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  unique (source_key, area, term_key, hour)
);
create index discovery_search_trends_hour_idx on public.discovery_search_trends (area, hour);
create index discovery_search_trends_source_idx on public.discovery_search_trends (source_id);
comment on table public.discovery_search_trends is
  'pdgtr: hourly search-trend counts per term and area, with provenance. Counts only; purged with the source.';

-- Staff read, like the rest of the discovery store; only the writer writes.
alter table public.discovery_search_trends enable row level security;
create policy discovery_search_trends_staff_read on public.discovery_search_trends for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
grant select on public.discovery_search_trends to authenticated;
revoke insert, update, delete, truncate on public.discovery_search_trends from anon, authenticated;

-- The writer's role (b26_01): read, add and remove rows (a takedown deletes them). No update: a row is
-- an observation of one hour and never changes.
grant select, insert, delete on public.discovery_search_trends to tonightly_discovery;
create policy discovery_search_trends_discovery_writer on public.discovery_search_trends
  for all to tonightly_discovery using (true) with check (true);

-- Purged or opted out: every row goes at once, whichever way the source was stopped.
create or replace function private.discovery_forget_search_trends() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'discovery_sources' then
    delete from public.discovery_search_trends where source_key = new.id;
  else
    delete from public.discovery_search_trends where source_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function private.discovery_forget_search_trends() from public, anon, authenticated;
create trigger discovery_sources_forget_search_trends after update of opted_out on public.discovery_sources
  for each row when (new.opted_out and not old.opted_out)
  execute function private.discovery_forget_search_trends();
create trigger sources_forget_search_trends after update of opted_out on public.sources
  for each row when (new.opted_out and not old.opted_out)
  execute function private.discovery_forget_search_trends();

-- A search term taken down (discovery search-trends-takedown) is kept out like a venue or a domain.
alter table public.discovery_optouts drop constraint if exists discovery_optouts_kind_check;
alter table public.discovery_optouts add constraint discovery_optouts_kind_check
  check (kind in ('domains', 'urls', 'venues', 'organisers', 'place_ids', 'handles', 'terms'));
