-- pdmus: music chart trend counts (Apple Music and Spotify, Kenya), for music-night suggestions later.
--
-- What this adds (services/discovery/src/discovery/charts.py writes it; README "Music charts"):
--   * public.discovery_music_charts: one row per chart source and chart date: the chart link, country,
--     licence or terms note, credit line, fetch time, entry count and the track counts by genre
--     (a short list; unknown kept as "other").
--   * public.discovery_music_chart_entries: each entry's rank, public track id, link and mapped genre.
--     No artist name, track title, artwork or anything about listeners: there is no column for them.
--   * public.discovery_music_feed_state: the last feed fingerprint per source, so an unchanged feed is
--     not parsed again.
--   * A guard: rows from a stopped source (discovery_sources.opted_out, or its sources row paused or
--     opted out) are refused (error 55000, as B08 does), so a later run cannot bring them back.
--   * Purge: opting a discovery source out, or a purge run on its sources row (private.purge_source),
--     deletes every chart row of that source in the same transaction.
--
-- ranking.buzz_observations holds counts per place or event; a chart is about neither, so it has its
-- own small tables, next to the rest of the discovery store.

create table public.discovery_music_charts (
  id             bigint generated always as identity primary key,
  source_id      text not null references public.discovery_sources (id) on delete cascade,
  chart_date     date not null,                               -- the chart's own date, in the city's time zone
  chart_url      text not null check (chart_url ~ '^https://'),
  country        text not null check (country ~ '^[a-z]{2}$'),
  licence        text not null check (char_length(licence) between 1 and 500),   -- licence or terms note
  credit         text not null check (char_length(credit) between 1 and 200),    -- credit line shown with any use
  fetched_at     timestamptz not null,
  entry_count    integer not null check (entry_count between 1 and 1000),
  genre_counts   jsonb not null check (jsonb_typeof(genre_counts) = 'object'),  -- {"afro": 41, "other": 3}
  content_hash   text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (source_id, chart_date)
);
create index discovery_music_charts_date_idx on public.discovery_music_charts (chart_date);
create trigger discovery_music_charts_touch before update on public.discovery_music_charts
  for each row execute function public.touch_updated_at();

create table public.discovery_music_chart_entries (
  source_id      text not null,
  chart_date     date not null,
  rank           integer not null check (rank between 1 and 1000),
  track_id       text not null check (track_id ~ '^[A-Za-z0-9]{1,64}$'),         -- the store's public id
  track_url      text not null check (track_url ~ '^https://'),
  genre          text not null check (genre in ('afro', 'hip_hop', 'rnb_soul', 'pop', 'gospel', 'reggae_dancehall',
                                                    'electronic_dance', 'rock', 'latin', 'jazz_blues', 'country', 'other')),
  created_at     timestamptz not null default now(),
  primary key (source_id, chart_date, rank),
  foreign key (source_id, chart_date) references public.discovery_music_charts (source_id, chart_date) on delete cascade
);

create table public.discovery_music_feed_state (
  source_id      text primary key references public.discovery_sources (id) on delete cascade,
  etag           text,
  content_hash   text check (content_hash is null or content_hash ~ '^[0-9a-f]{64}$'),
  checked_at     timestamptz not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger discovery_music_feed_state_touch before update on public.discovery_music_feed_state
  for each row execute function public.touch_updated_at();

-- The guard: nothing is written for a stopped source. -----------------------------------------------
create or replace function private.discovery_music_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.discovery_sources d
               left join public.sources s on s.id = d.source_ref
              where d.id = new.source_id
                and (d.opted_out or coalesce(s.paused, false) or coalesce(s.opted_out, false))) then
    raise exception 'source % is paused or opted out; no chart rows are written', new.source_id
      using errcode = '55000';
  end if;
  return new;
end $$;
create trigger discovery_music_charts_guard before insert or update on public.discovery_music_charts
  for each row execute function private.discovery_music_guard();
create trigger discovery_music_chart_entries_guard before insert or update on public.discovery_music_chart_entries
  for each row execute function private.discovery_music_guard();

-- Purge: opting the discovery source out, or a purge run on its sources row, removes every chart row. -
create or replace function private.discovery_music_forget(p_source text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.discovery_music_chart_entries where source_id = p_source;
  delete from public.discovery_music_charts where source_id = p_source;
  get diagnostics n = row_count;
  delete from public.discovery_music_feed_state where source_id = p_source;
  return n;
end $$;

create or replace function private.discovery_music_on_optout() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.opted_out and not old.opted_out then
    perform private.discovery_music_forget(new.id);
  end if;
  return null;
end $$;
create trigger discovery_sources_forget_music after update of opted_out on public.discovery_sources
  for each row execute function private.discovery_music_on_optout();

create or replace function private.discovery_music_on_purge_run() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d text;
begin
  for d in select id from public.discovery_sources where source_ref = new.source_id loop
    perform private.discovery_music_forget(d);
  end loop;
  return null;
end $$;
create trigger pdmus_purge_music after insert on public.purge_runs
  for each row execute function private.discovery_music_on_purge_run();

-- Rights: staff read, like the rest of the discovery store; only the discovery writer writes. ------
do $$
declare t text;
begin
  foreach t in array array['discovery_music_charts', 'discovery_music_chart_entries', 'discovery_music_feed_state'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy %I on public.%I for select to authenticated
                      using (private.is_staff(array['curator', 'ops', 'founder']))$p$, t || '_staff_read', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to tonightly_discovery', t);
    -- The job always runs as tonightly_discovery (no BYPASSRLS), so it needs its own policy, as in b26_01.
    execute format('create policy %I on public.%I for all to tonightly_discovery using (true) with check (true)',
                   t || '_discovery_writer', t);
  end loop;
end $$;
revoke execute on function private.discovery_music_guard(), private.discovery_music_forget(text),
  private.discovery_music_on_optout(), private.discovery_music_on_purge_run()
  from public, anon, authenticated, service_role;
