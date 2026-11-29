-- B08 schema v1, part 12: B02's discovery queue and history (services/discovery/sql/
-- 001_discovery_queue_and_history.sql), folded in with the same table and column names, so the
-- discovery writer (B26) can use it as it is. What B08 adds:
--   * row-level security on every table; staff (curator, ops, founder) read; only the service key
--     (the discovery writer) writes;
--   * discovery_history, discovery_takedowns and discovery_rechecks are append-only ("merges,
--     takedowns and re-checks are append-only", B02);
--   * discovery_sources.source_ref links each B02 source to a row in `sources`, so purge by source
--     and the pause switch reach the discovery store too.
-- Published items still become rows in places, events and venue_changes (plan/02); B26 does that.

create table public.discovery_sources (
  id            text primary key,                 -- e.g. 'luma:nairobi'
  adapter       text not null,                    -- luma, ical, rss, jsonld, vendor, poster, submissions
  source_type   text not null,                    -- sets the starting reliability
  licence       text not null,                    -- licence class, e.g. 'vendor-google-maps'
  risk_tier     text not null default 'low',
  onboarded     boolean not null default false,   -- true once a person has checked 20 items
  checks        integer not null default 0,       -- items a person has checked from this source
  corrections   integer not null default 0,       -- of those, how many needed an edit or a reject
  opted_out     boolean not null default false,
  source_ref    uuid references public.sources (id) on delete restrict,   -- B08: the plan/02 source
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index discovery_sources_ref_idx on public.discovery_sources (source_ref);

create table public.discovery_items (
  id              text primary key,               -- evt_..., plc_..., chg_...
  kind            text not null check (kind in ('event', 'place', 'venue_change')),
  title           text not null,
  category        text not null,
  start_at        timestamptz,
  end_at          timestamptz,
  venue_name      text,
  location        extensions.geography(point, 4326),
  status          text not null,
  confidence      numeric(4, 3) not null,
  decision        text not null check (decision in ('publish', 'queue', 'reject')),
  visibility      text not null check (visibility in ('live', 'pending', 'held', 'off', 'taken_down')),
  human_resolved  boolean not null default false,
  payload         jsonb not null,                 -- the full record: facts, sources, evidence, flags
  score_parts     jsonb not null default '{}',
  reasons         jsonb not null default '[]',
  spot_check      boolean not null default false,
  first_seen      timestamptz not null,
  last_checked    timestamptz not null,
  next_check_at   timestamptz,
  stale           boolean not null default false,
  hold_until      timestamptz,
  page_until      timestamptz,
  hidden_reason   text,
  checked_status  text,
  checked_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index discovery_items_live_idx on public.discovery_items (visibility, start_at);
create index discovery_items_next_check_idx on public.discovery_items (next_check_at) where visibility in ('live', 'pending');
create index discovery_items_location_idx on public.discovery_items using gist (location);

create table public.discovery_item_sources (
  item_id      text not null references public.discovery_items (id) on delete cascade,
  source_id    text not null references public.discovery_sources (id),
  member_id    text not null,
  url          text not null,
  licence      text not null,
  fetched_at   timestamptz not null,
  facts        jsonb not null,                    -- this source's own record, so a source can be purged
  hidden       boolean not null default false,
  hidden_at    timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (item_id, source_id, member_id)
);
create index discovery_item_sources_source_idx on public.discovery_item_sources (source_id);

create table public.discovery_merges (
  id             bigint generated always as identity primary key,
  canonical_id   text not null references public.discovery_items (id) on delete cascade,
  member_ids     jsonb not null,
  kind           text not null,
  score          numeric(4, 3) not null,
  reasons        jsonb not null,
  field_winners  jsonb not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  undone_at      timestamptz
);

create table public.discovery_merge_rules (
  a           text not null,
  b           text not null,
  rule        text not null check (rule in ('keep_apart', 'same')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  text not null,                      -- staff handle
  primary key (a, b)
);

create table public.discovery_queue (
  id           bigint generated always as identity primary key,
  item_id      text not null references public.discovery_items (id) on delete cascade,
  reasons      jsonb not null,
  confidence   numeric(4, 3) not null,
  priority     integer not null default 2,        -- 1: event in the next 48 hours
  due_by       timestamptz not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolution   text check (resolution in ('approved', 'edited', 'merged', 'rejected')),
  reviewer     text                               -- staff handle, never a member of the public
);
create unique index discovery_queue_open_idx on public.discovery_queue (item_id) where resolved_at is null;

create table public.discovery_history (
  id          bigint generated always as identity primary key,
  item_id     text not null,
  at          timestamptz not null default now(),
  action      text not null,
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index discovery_history_item_idx on public.discovery_history (item_id, at);

create table public.discovery_optouts (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('domains', 'urls', 'venues', 'organisers', 'place_ids')),
  value         text not null,
  reason        text not null default '',
  requested_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (kind, value)
);

create table public.discovery_takedowns (
  id              bigint generated always as identity primary key,
  target_kind     text not null check (target_kind in ('item', 'domain', 'url', 'venue', 'organiser', 'source')),
  target          text not null,
  reason          text not null,
  requested_by    text not null,                  -- role only
  requested_at    timestamptz not null,
  completed_at    timestamptz not null,
  items_hidden    integer not null default 0,
  sources_hidden  integer not null default 0,
  created_at      timestamptz not null default now()
);

create table public.discovery_rechecks (
  id               bigint generated always as identity primary key,
  item_id          text not null references public.discovery_items (id) on delete cascade,
  checked_at       timestamptz not null,
  url              text,
  http_status      integer,
  detected_status  text,
  changed          boolean not null default false,
  created_at       timestamptz not null default now()
);
create index discovery_rechecks_item_idx on public.discovery_rechecks (item_id, checked_at);

-- Append-only (B02's rule). A purge may delete a purged source's rows from discovery_history.
-- Re-checks cannot be edited; they are deleted only with their item.
create or replace function private.discovery_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Only discovery_history, and only inside a purge of a real source.
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history'
     and exists (select 1 from public.purge_runs r
                 where r.source_id::text = current_setting('tonightly.purging_source', true) and r.finished_at is null) then
    return old;
  end if;
  raise exception 'table % is append-only (% refused)', tg_table_name, lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;
create trigger discovery_history_append_only before update or delete on public.discovery_history
  for each row execute function private.discovery_append_only();
create trigger discovery_takedowns_append_only before update or delete on public.discovery_takedowns
  for each row execute function private.discovery_append_only();
create trigger discovery_rechecks_append_only before update on public.discovery_rechecks
  for each row execute function private.discovery_append_only();
create trigger discovery_history_no_truncate before truncate on public.discovery_history
  for each statement execute function private.block_truncate();
create trigger discovery_takedowns_no_truncate before truncate on public.discovery_takedowns
  for each statement execute function private.block_truncate();
do $$
declare t text;
begin
  foreach t in array array['discovery_sources', 'discovery_items', 'discovery_item_sources', 'discovery_merges',
                           'discovery_merge_rules', 'discovery_queue', 'discovery_optouts'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()',
                   t || '_touch', t);
  end loop;
end $$;

-- Purge by source reaches the discovery store: the source's sightings go, items left with no
-- sighting are taken down and emptied, and their history goes. Called by private.purge_source.
create or replace function private.purge_discovery_source(p_source uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ids text[];
  items text[];
  n bigint;
  rep jsonb := '{}'::jsonb;
begin
  select coalesce(array_agg(id), '{}') into ids from public.discovery_sources where source_ref = p_source;
  if cardinality(ids) = 0 then
    return rep;
  end if;
  update public.discovery_sources set opted_out = true where id = any (ids);
  select coalesce(array_agg(distinct item_id), '{}') into items from public.discovery_item_sources where source_id = any (ids);
  delete from public.discovery_item_sources where source_id = any (ids);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('discovery_item_sources', n);
  -- Items with no sighting left are taken down and emptied.
  update public.discovery_items i set visibility = 'taken_down', payload = '{}'::jsonb, score_parts = '{}'::jsonb,
         reasons = '[]'::jsonb, venue_name = null, hidden_reason = 'source purged'
   where i.id = any (items) and not exists (select 1 from public.discovery_item_sources s where s.item_id = i.id);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('discovery_items_taken_down', n);
  -- Items other sources also saw: the merged record mixes every source, so it is emptied and the
  -- item goes back for a re-merge from the sightings that remain (their facts are kept per source).
  update public.discovery_items i set visibility = 'pending', payload = '{}'::jsonb, score_parts = '{}'::jsonb,
         reasons = '[]'::jsonb, hidden_reason = 'source purged: re-merge from the remaining sources'
   where i.id = any (items) and exists (select 1 from public.discovery_item_sources s where s.item_id = i.id);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('discovery_items_remerge', n);
  update public.discovery_merges set field_winners = '{}'::jsonb where canonical_id = any (items);
  perform set_config('tonightly.purging_source', p_source::text, true);
  delete from public.discovery_history h where h.item_id = any (items);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('discovery_history', n);
  perform set_config('tonightly.purging_source', '', true);
  return rep;
end $$;

-- Row-level security --------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['discovery_sources', 'discovery_items', 'discovery_item_sources', 'discovery_merges',
                           'discovery_merge_rules', 'discovery_queue', 'discovery_history', 'discovery_optouts',
                           'discovery_takedowns', 'discovery_rechecks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy %I on public.%I for select to authenticated
                      using (private.is_staff(array['curator', 'ops', 'founder']))$p$, t || '_staff_read', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;
grant execute on function private.actor(), private.caller_role(), private.is_staff(text[]),
  private.is_blocked_between(uuid, uuid), private.flag_on(text, uuid), private.flag_on_country(text, char),
  private.place_is_live(uuid), private.source_readable(uuid), private.is_venue_staff(uuid, text[]),
  private.review_text_on(uuid, char), private.event_is_live(uuid), private.is_crew_member(uuid),
  private.is_plan_member(uuid), private.is_plan_host(uuid), private.is_plan_organiser(uuid),
  private.plan_setting(uuid, text), private.has_accepted_rsvp(uuid), private.audience_allows(uuid, text),
  private.take_visible(uuid), private.booking_plan(uuid), private.shares_group(uuid)
  to anon, authenticated;
