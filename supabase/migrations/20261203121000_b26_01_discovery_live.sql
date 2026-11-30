-- B26 discovery go-live: what the nightly writer needs on top of B08's discovery store (b08_12).
--   1. Each discovery item knows the listing it became (places, events or venue_changes), so the
--      writer updates that listing on later runs and never publishes it twice.
--   2. Each open discovery_queue row knows its candidate and verification_queue row (the one queue
--      the console works, apps/admin on B21's branch), so a curator's decision flows back.
--   3. discovery_runs gets the numbers of the run report (published, queued, held, rejected,
--      dropped, fetches, why a source stopped) and the full report per source.
--   4. discovery_alerts: what monitoring raised (a source blocked, a run over budget, a breaker
--      tripped, a night that did not finish, an opt-out violation). One open row per alert key.
--   5. discovery_nights: one report per city per night (found, auto-published, queued, held,
--      errors, cost), the 7-night report reads these.
--   5b-5e. Change detection (discovery_page_state), the model queue (discovery_extractions), hosts that
--      pushed back (discovery_host_blocks), and two narrow jobs: is a listing under a takedown, and trip
--      the source breaker (human-only on, never off).
--   6. discovery_optouts takes social handles too (B21's open item: an opt-out by handle reached
--      source_optouts only).
--   7. A narrow database role for the writer, tonightly_discovery (plan/01 section 6: the discovery
--      writer may insert candidates and update listing tables; it cannot read users). It has no
--      login here; deployment gives it one (or the service connection runs `set role`).

-- 1. Discovery item -> listing --------------------------------------------------------------------
alter table public.discovery_items
  add column listing_table text check (listing_table in ('places', 'events', 'venue_changes')),
  add column listing_id    uuid,
  add column listing_hidden_by_discovery boolean not null default false,
  add column listing_sync_key text,                 -- fingerprint of the item the listing last reflected
  add column listing_role  text check (listing_role in ('created', 'attached')),  -- made by the writer, or a sighting on a listing someone else made
  add column listing_write_hash text,                -- fingerprint of the listing columns the writer last wrote
  add column listing_hidden_at timestamptz,          -- the listing's updated_at right after the writer hid it
  add column listing_status_written text,            -- the event status the writer last wrote (staff may set another)
  add constraint discovery_items_listing_pair check ((listing_table is null) = (listing_id is null));
create index discovery_items_listing_idx on public.discovery_items (listing_table, listing_id) where listing_id is not null;
comment on column public.discovery_items.listing_hidden_by_discovery is
  'B26: true when the writer itself hid the listing (cancelled page time over, taken down here). '
  'The writer only ever brings back a listing it hid itself; one staff hid or removed stays hidden.';

-- 2. Discovery queue -> candidate ------------------------------------------------------------------
alter table public.discovery_queue
  add column candidate_id uuid references public.candidates (id) on delete set null,
  add column pulled_at    timestamptz;                -- when the console's decision was applied here
create unique index discovery_queue_candidate_idx on public.discovery_queue (candidate_id) where candidate_id is not null;

-- Merge records and queue rows are history: a record merged into another one, or a merge undone,
-- deletes the old discovery item, and with it (by cascade) the merge record marked undone and the
-- queue row marked "merged". Keep them; they point at an item id like discovery_history does.
alter table public.discovery_merges drop constraint discovery_merges_canonical_id_fkey;
alter table public.discovery_queue drop constraint discovery_queue_item_id_fkey;
create index discovery_merges_canonical_idx on public.discovery_merges (canonical_id);
create index discovery_queue_item_idx on public.discovery_queue (item_id);

-- 3. Run numbers -----------------------------------------------------------------------------------
alter table public.discovery_runs
  add column source_key      text,
  add column city            text,
  add column trigger         text not null default 'manual' check (trigger in ('nightly', 'tick', 'manual', 'recheck')),
  add column dry_run         boolean not null default false,
  add column fetches         integer not null default 0,
  add column published       integer not null default 0,
  add column queued          integer not null default 0,
  add column held            integer not null default 0,
  add column rejected        integer not null default 0,
  add column dropped         integer not null default 0,
  add column stopped_reason  text,
  add column report          jsonb not null default '{}'::jsonb;
create index discovery_runs_started_idx on public.discovery_runs (started_at);

-- 4. Alerts ----------------------------------------------------------------------------------------
create table public.discovery_alerts (
  id           bigint generated always as identity primary key,
  key          text not null check (key ~ '^[a-z0-9_.:/-]+$'),   -- e.g. 'source_blocked:luma:nairobi'
  severity     text not null check (severity in ('info', 'warn', 'critical')),
  kind         text not null,
  message      text not null check (char_length(message) <= 500),
  detail       jsonb not null default '{}'::jsonb,
  first_at     timestamptz not null default now(),
  last_at      timestamptz not null default now(),
  times        integer not null default 1,
  notified_at  timestamptz,
  resolved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index discovery_alerts_open_key on public.discovery_alerts (key) where resolved_at is null;
create index discovery_alerts_open_idx on public.discovery_alerts (severity, last_at) where resolved_at is null;
create trigger discovery_alerts_touch before update on public.discovery_alerts
  for each row execute function public.touch_updated_at();

-- 5. Night reports ---------------------------------------------------------------------------------
create table public.discovery_nights (
  id           bigint generated always as identity primary key,
  city         text not null,
  night        date not null,                     -- the server-time date the window opened on
  started_at   timestamptz not null,
  finished_at  timestamptz,
  report       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (city, night)
);
create trigger discovery_nights_touch before update on public.discovery_nights
  for each row execute function public.touch_updated_at();

-- Staff read, like the rest of the discovery store; only the writer writes.
do $$
declare t text;
begin
  foreach t in array array['discovery_alerts', 'discovery_nights'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy %I on public.%I for select to authenticated
                      using (private.is_staff(array['curator', 'ops', 'founder']))$p$, t || '_staff_read', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 5b. Change detection (plan/10 section 3, step 2) ---------------------------------------------------
-- What each page looked like last time and what was read from it, so an unchanged page costs one
-- conditional request (or none, when its sitemap date has not moved) and never reaches a model.
-- Facts only, like discovery_item_sources. page_cache (B08) is swept after 24 hours for Tilly's page
-- reads; weekly and monthly sources need longer, so this is its own table.
create table public.discovery_page_state (
  url_hash         text primary key,              -- sha256 of the normalised URL
  url              text not null,
  source_id        text not null references public.discovery_sources (id) on delete cascade,
  etag             text,
  last_modified    text,
  sitemap_lastmod  text,
  content_hash     text,                          -- main text plus schema.org blocks
  parser_version   text,                          -- a parser change re-reads the page
  body             text check (char_length(body) <= 2000000),  -- feeds only (iCal, RSS): re-read on every run
  items            jsonb not null default '[]'::jsonb,
  checked_at       timestamptz not null,
  changed_at       timestamptz not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index discovery_page_state_source_idx on public.discovery_page_state (source_id);
alter table public.discovery_page_state enable row level security;
create policy discovery_page_state_staff_read on public.discovery_page_state for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
grant select on public.discovery_page_state to authenticated;
-- A source that is purged or opted out forgets its pages at once.
create or replace function private.discovery_forget_pages() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.opted_out and not old.opted_out then
    delete from public.discovery_page_state where source_id = new.id;
    delete from public.discovery_extractions where source_id = new.id;
  end if;
  return null;
end $$;
create trigger discovery_sources_forget_pages after update of opted_out on public.discovery_sources
  for each row execute function private.discovery_forget_pages();

-- 5c. Model extraction queue (plan/10 step 4) ---------------------------------------------------------
-- Texts rules could not read wait here for the next batch. `input` is the page's main text with phone
-- numbers and emails removed; it is cleared once read, and unread requests go after 14 days.
create table public.discovery_extractions (
  key             text primary key,               -- sha256 of prompt version and text
  source_id       text not null references public.discovery_sources (id) on delete cascade,
  url             text not null,
  tier            text not null default 'S' check (tier in ('S', 'L')),
  status          text not null default 'pending' check (status in ('pending', 'submitted', 'done', 'failed')),
  batch_id        text,
  input           text check (char_length(input) <= 12000),
  result          jsonb,
  model           text,
  error           text,
  cost_micro_usd  bigint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index discovery_extractions_status_idx on public.discovery_extractions (status, created_at);
alter table public.discovery_extractions enable row level security;
create policy discovery_extractions_staff_read on public.discovery_extractions for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
grant select on public.discovery_extractions to authenticated;

-- 5d. Hosts that pushed back (403, 429, captcha, login wall) rest before we ask again ------------------
create table public.discovery_host_blocks (
  host        text primary key,
  until       timestamptz not null,
  reason      text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.discovery_host_blocks enable row level security;
create policy discovery_host_blocks_staff_read on public.discovery_host_blocks for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
grant select on public.discovery_host_blocks to authenticated;

-- 5e. Two narrow jobs for the writer ---------------------------------------------------------------
-- Is a listing under a takedown (open or removed)? The writer never revives or adds to such a listing.
-- It reads takedown_requests through this yes/no only, never the requester's details.
create or replace function private.discovery_listing_held(p_table text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.takedown_requests t
                  where t.targets @> jsonb_build_array(jsonb_build_object('table', p_table, 'id', p_id::text))
                    and t.state in ('received', 'hidden', 'escalated', 'removed'))
$$;
-- The source breaker (plan/03 10.2): the writer may switch a source to human-only, never back.
-- Staff reset it (B21, admin_source_update).
create or replace function private.discovery_trip_breaker(p_source uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.sources set human_only = true where id = p_source and not human_only;
  return found;
end $$;
revoke execute on function private.discovery_listing_held(text, uuid), private.discovery_trip_breaker(uuid)
  from public, anon, authenticated;

-- 6. Opt-outs by social handle ---------------------------------------------------------------------
alter table public.discovery_optouts drop constraint if exists discovery_optouts_kind_check;
alter table public.discovery_optouts add constraint discovery_optouts_kind_check
  check (kind in ('domains', 'urls', 'venues', 'organisers', 'place_ids', 'handles'));

-- 7. The writer's own role -------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'tonightly_discovery') then
    create role tonightly_discovery nologin noinherit;
  end if;
end $$;
-- Let the database owner (and the service connection, which may `set role`) act as it.
grant tonightly_discovery to postgres;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant tonightly_discovery to service_role';
  end if;
end $$;

grant usage on schema public, private, extensions to tonightly_discovery;
-- The discovery store: everything except changing append-only proof.
grant select, insert, update, delete on public.discovery_sources, public.discovery_items, public.discovery_item_sources,
  public.discovery_merges, public.discovery_merge_rules, public.discovery_queue,
  public.discovery_alerts, public.discovery_nights, public.discovery_page_state, public.discovery_extractions,
  public.discovery_host_blocks to tonightly_discovery;
grant select, insert on public.discovery_history, public.discovery_takedowns, public.discovery_rechecks,
  public.discovery_optouts to tonightly_discovery;
-- Reference data and switches it reads.
grant select on public.cities, public.areas, public.categories, public.app_config, public.source_optouts
  to tonightly_discovery;
-- Its own sources (insert and keep in step; pausing, opting out and the breaker are staff's).
grant select, insert on public.sources to tonightly_discovery;
grant update (name, url_or_handle, reliability, schedule, updated_at) on public.sources to tonightly_discovery;
-- Listings and their provenance.
grant select, insert, update on public.events, public.event_sources to tonightly_discovery;
-- Places: a new place, then only its listing status and when it was last seen. A claimed venue's owner,
-- phone, hours and the rest are the venue's and staff's (place_field_values carry our values).
grant select, insert on public.places to tonightly_discovery;
grant update (listing_status, last_seen, updated_at) on public.places to tonightly_discovery;
grant select, insert on public.place_field_values, public.place_external_ids, public.venue_changes to tonightly_discovery;
-- A takedown of a sighting removes the writer's own values from a place it did not create.
grant delete on public.place_field_values, public.event_sources to tonightly_discovery;
grant update (is_current, value, fetched_at, confidence, updated_at) on public.place_field_values to tonightly_discovery;
grant select (id, place_id, system, external_id) on public.place_external_ids to tonightly_discovery;
-- The queue the console works, spot checks, runs, budgets.
grant select, insert, update on public.candidates, public.verification_queue, public.discovery_runs, public.budget_days
  to tonightly_discovery;
grant select, insert on public.spot_checks to tonightly_discovery;
-- The scheduler's heartbeat (worker_id 'discovery:<city>'), so a stopped schedule is noticed.
grant select, insert, update on public.worker_heartbeats to tonightly_discovery;
grant select (target_table, target_id, claim, created_at) on public.field_reports to tonightly_discovery;
-- Forwarded posters (B22) and form submissions (B31): read the row, mark it in review, link the candidate.
grant select (id, channel, poster_path, status, candidate_id, created_at) on public.event_submissions to tonightly_discovery;
grant update (status, candidate_id, updated_at) on public.event_submissions to tonightly_discovery;
-- Jobs it may call.
grant execute on function private.config_value(text, uuid), private.recompute_place_fields(uuid, text[], boolean),
  private.optout_violations(), private.discovery_listing_held(text, uuid), private.discovery_trip_breaker(uuid)
  to tonightly_discovery;
-- Used by the listing tables' own checks.
grant execute on function public.is_category(text) to tonightly_discovery;
-- B25's index on events (ranking.norm(organiser_name)) runs as the writer.
grant usage on schema ranking to tonightly_discovery;
grant execute on function ranking.norm(text) to tonightly_discovery;
-- Identity columns.
grant usage on all sequences in schema public to tonightly_discovery;

-- Row-level security is on for every table (B08); the writer's role gets its own policies, so it
-- reads and writes exactly the tables granted above and nothing else.
do $$
declare t text;
begin
  foreach t in array array['discovery_sources', 'discovery_items', 'discovery_item_sources', 'discovery_merges',
                           'discovery_merge_rules', 'discovery_queue', 'discovery_history', 'discovery_optouts',
                           'discovery_takedowns', 'discovery_rechecks', 'discovery_alerts', 'discovery_nights',
                           'discovery_page_state', 'discovery_extractions', 'discovery_host_blocks', 'sources', 'places', 'events', 'event_sources', 'place_field_values', 'place_external_ids',
                           'venue_changes', 'candidates', 'verification_queue', 'discovery_runs', 'budget_days',
                           'spot_checks', 'event_submissions', 'worker_heartbeats'] loop
    execute format('create policy %I on public.%I for all to tonightly_discovery using (true) with check (true)',
                   t || '_discovery_writer', t);
  end loop;
  foreach t in array array['cities', 'areas', 'categories', 'app_config', 'source_optouts', 'field_reports'] loop
    execute format('create policy %I on public.%I for select to tonightly_discovery using (true)',
                   t || '_discovery_writer', t);
  end loop;
end $$;

comment on role tonightly_discovery is
  'B26 discovery writer. No access to users, Plans, bookings, payments or messages. Deployment gives it a login '
  '(ops step); until then the writer connects with the service connection and runs `set role tonightly_discovery`.';
