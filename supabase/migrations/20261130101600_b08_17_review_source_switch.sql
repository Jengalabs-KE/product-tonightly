-- B08 schema v1, part 17 (final review, fix 3): the source switch stops writes, not only reads.
-- plan/03 11.5: "One flag per source in `sources` stops all reads at once." Until now `paused` and
-- `opted_out` only hid a source's values when they were read. Nothing stopped new rows:
--   * a vendor load still running when purge_source ran committed afterwards, and
--   * the vendor's next scheduled run (an adapter that forgot to check the flag)
-- both put the purged vendor's places straight back on the public map, after the purge report said
-- they were gone.
-- Now every table that records where a row came from refuses a new row from a source that is
-- paused or opted out. The check takes a shared lock on the source's row. Pausing a source (the
-- first step of a purge) needs that row for itself, so it waits for loads already writing, and
-- any write that starts later sees the flag and is refused. After a purge the source stays paused;
-- unpausing it (a founder decision) lets it write again.
-- Error code 55000 (object_not_in_prerequisite_state), so a loader can tell this from bad data.

create or replace function private.refuse_stopped_source(s_key text, paused boolean, opted_out boolean, tbl text) returns void
language plpgsql set search_path = '' as $$
begin
  if paused or opted_out then
    raise exception 'source % is %: nothing new from it is stored in %', s_key,
      case when opted_out then 'opted out' else 'paused' end, tbl
      using errcode = 'object_not_in_prerequisite_state';
  end if;
end $$;

-- Tables with `source_id uuid references sources`.
create or replace function private.source_accepts_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  if new.source_id is null then
    return new;
  end if;
  select key, paused, opted_out into s from public.sources where id = new.source_id for share;
  if found then
    perform private.refuse_stopped_source(s.key, s.paused, s.opted_out, tg_table_name);
  end if;
  return new;
end $$;

-- place_sources names its source by key (schema v0).
create or replace function private.source_key_accepts_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  select key, paused, opted_out into s from public.sources where key = new.source for share;
  if found then
    perform private.refuse_stopped_source(s.key, s.paused, s.opted_out, tg_table_name);
  end if;
  return new;
end $$;

-- B02's discovery store: its own opt-out flag, and the plan/02 source it is linked to.
create or replace function private.discovery_source_accepts_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d record;
  s record;
begin
  select id, opted_out, source_ref into d from public.discovery_sources where id = new.source_id for share;
  if not found then
    return new;
  end if;
  perform private.refuse_stopped_source(d.id, false, d.opted_out, tg_table_name);
  if d.source_ref is not null then
    select key, paused, opted_out into s from public.sources where id = d.source_ref for share;
    if found then
      perform private.refuse_stopped_source(s.key, s.paused, s.opted_out, tg_table_name);
    end if;
  end if;
  return new;
end $$;

-- The two tables a bulk load fills (half a million field values for Nairobi) are checked once per
-- statement, not once per row: the per-row check made a full city load 40% slower.
create or replace function private.sources_accept_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  if tg_table_name = 'place_sources' then
    for s in select key, paused, opted_out from public.sources
              where key in (select distinct n.source from new_rows n) for share loop
      perform private.refuse_stopped_source(s.key, s.paused, s.opted_out, tg_table_name);
    end loop;
  else
    for s in select key, paused, opted_out from public.sources
              where id in (select distinct n.source_id from new_rows n) for share loop
      perform private.refuse_stopped_source(s.key, s.paused, s.opted_out, tg_table_name);
    end loop;
  end if;
  return null;
end $$;
create trigger place_field_values_source_switch after insert on public.place_field_values
  referencing new table as new_rows for each statement execute function private.sources_accept_writes();
create trigger place_field_values_source_moved before update of source_id on public.place_field_values
  for each row execute function private.source_accepts_writes();
create trigger place_sources_source_switch after insert on public.place_sources
  referencing new table as new_rows for each statement execute function private.sources_accept_writes();
create trigger place_sources_source_moved before update of source on public.place_sources
  for each row execute function private.source_key_accepts_writes();

do $$
declare t text;
begin
  foreach t in array array['place_ratings_external', 'place_review_excerpts', 'place_photos',
                           'event_sources', 'deals', 'candidates', 'venue_changes', 'page_cache'] loop
    -- venue_changes cannot be updated at all; the others may not move a row to a stopped source.
    execute format('create trigger %I before insert %s on public.%I for each row execute function private.source_accepts_writes()',
                   t || '_source_switch', case when t = 'venue_changes' then '' else 'or update of source_id' end, t);
  end loop;
end $$;
create trigger discovery_item_sources_source_switch before insert or update of source_id on public.discovery_item_sources
  for each row execute function private.discovery_source_accepts_writes();

comment on column public.sources.paused is
  'Whole-source kill switch. Stops the source''s values being served and refuses any new row from it (55000), in every table that records a source.';
