-- Tonightly discovery pipeline (brief B02): sources, items, queue and history.
-- Postgres 15+ with PostGIS. B01 owns supabase/migrations; this file moves there at merge time.
-- The local SQLite store (src/discovery/store.py) uses the same table and column names.
--
-- History rule (docs/product/18): nothing is overwritten without a trace. Every change to an
-- item writes a row to discovery_history; merges, takedowns and re-checks are append-only.

create extension if not exists postgis;

-- One row per source we read (a feed, a seed list, a vendor, an inbox).
create table if not exists discovery_sources (
  id            text primary key,                 -- e.g. 'luma:nairobi'
  adapter       text not null,                    -- luma, ical, rss, jsonld, vendor, poster, submissions
  source_type   text not null,                    -- sets the starting reliability
  licence       text not null,                    -- licence class, e.g. 'vendor-google-maps'
  risk_tier     text not null default 'low',
  onboarded     boolean not null default false,   -- true once a person has checked 20 items
  checks        integer not null default 0,       -- items a person has checked from this source
  corrections   integer not null default 0,       -- of those, how many needed an edit or a reject
  opted_out     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- One row per clean record (event, place or venue change), after merging.
create table if not exists discovery_items (
  id              text primary key,               -- evt_..., plc_..., chg_...
  kind            text not null check (kind in ('event', 'place', 'venue_change')),
  title           text not null,
  category        text not null,
  start_at        timestamptz,
  end_at          timestamptz,
  venue_name      text,
  location        geography(point, 4326),
  status          text not null,                  -- scheduled, sold_out, cancelled, ... / open, closed, ...
  confidence      numeric(4, 3) not null,
  decision        text not null check (decision in ('publish', 'queue', 'reject')),
  visibility      text not null check (visibility in ('live', 'pending', 'held', 'off', 'taken_down')),
  human_resolved  boolean not null default false, -- a person approved or edited it; reruns keep their call
  payload         jsonb not null,                 -- the full record: facts, sources, evidence, flags
  score_parts     jsonb not null default '{}',
  reasons         jsonb not null default '[]',
  spot_check      boolean not null default false,
  first_seen      timestamptz not null,
  last_checked    timestamptz not null,
  next_check_at   timestamptz,
  stale           boolean not null default false, -- "Not re-checked yet"
  hold_until      timestamptz,                    -- held items are dropped after this
  page_until      timestamptz,                    -- cancelled events keep their page 7 days
  hidden_reason   text,
  checked_status  text,                           -- what the last re-check found; later runs keep it
  checked_at      timestamptz,
  updated_at      timestamptz not null default now()
);
create index if not exists discovery_items_live_idx on discovery_items (visibility, start_at);
create index if not exists discovery_items_next_check_idx on discovery_items (next_check_at) where visibility in ('live', 'pending');
create index if not exists discovery_items_location_idx on discovery_items using gist (location);

-- Every place we saw an item ("Also seen on ..."), with the facts from that source.
create table if not exists discovery_item_sources (
  item_id      text not null references discovery_items (id) on delete cascade,
  source_id    text not null references discovery_sources (id),
  member_id    text not null,                    -- the record ID this source produced
  url          text not null,
  licence      text not null,
  fetched_at   timestamptz not null,
  facts        jsonb not null,                    -- this source's own record, so a merge can be undone or a source purged
  hidden       boolean not null default false,
  hidden_at    timestamptz,
  primary key (item_id, source_id, member_id)
);
create index if not exists discovery_item_sources_source_idx on discovery_item_sources (source_id);

-- Merge records: which records became one, why, and which source won each field.
create table if not exists discovery_merges (
  id             bigint generated always as identity primary key,
  canonical_id   text not null references discovery_items (id) on delete cascade,
  member_ids     jsonb not null,
  kind           text not null,
  score          numeric(4, 3) not null,
  reasons        jsonb not null,
  field_winners  jsonb not null,
  created_at     timestamptz not null default now(),
  undone_at      timestamptz
);

-- A person's decisions on pairs of records: keep apart (an undone merge) or the same.
create table if not exists discovery_merge_rules (
  a           text not null,
  b           text not null,
  rule        text not null check (rule in ('keep_apart', 'same')),
  created_at  timestamptz not null default now(),
  created_by  text not null,
  primary key (a, b)
);

-- The human check queue (O15).
create table if not exists discovery_queue (
  id           bigint generated always as identity primary key,
  item_id      text not null references discovery_items (id) on delete cascade,
  reasons      jsonb not null,
  confidence   numeric(4, 3) not null,
  priority     integer not null default 2,        -- 1: event in the next 48 hours (target 2 hours, 9am to 11pm)
  due_by       timestamptz not null,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolution   text check (resolution in ('approved', 'edited', 'merged', 'rejected')),
  reviewer     text                               -- staff handle, never a member of the public
);
create unique index if not exists discovery_queue_open_idx on discovery_queue (item_id) where resolved_at is null;

-- Append-only history of every change to an item.
create table if not exists discovery_history (
  id       bigint generated always as identity primary key,
  item_id  text not null,
  at       timestamptz not null default now(),
  action   text not null,                         -- discovered, published, queued, rejected, merged, recheck, status_changed, taken_down, purged, resolved
  detail   jsonb not null default '{}'
);
create index if not exists discovery_history_item_idx on discovery_history (item_id, at);

-- Opt-outs every adapter honours ("never read my page").
create table if not exists discovery_optouts (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('domains', 'urls', 'venues', 'organisers', 'place_ids')),
  value         text not null,
  reason        text not null default '',
  requested_at  timestamptz not null default now(),
  unique (kind, value)
);

-- Takedown log: 24-hour promise, measured.
create table if not exists discovery_takedowns (
  id              bigint generated always as identity primary key,
  target_kind     text not null check (target_kind in ('item', 'domain', 'url', 'venue', 'organiser', 'source')),
  target          text not null,
  reason          text not null,
  requested_by    text not null,                  -- role only: venue, organiser, creator, google, reviewer, legal, ops
  requested_at    timestamptz not null,
  completed_at    timestamptz not null,
  items_hidden    integer not null default 0,
  sources_hidden  integer not null default 0
);

-- Freshness re-checks (cancelled, sold out, moved, closed).
create table if not exists discovery_rechecks (
  id               bigint generated always as identity primary key,
  item_id          text not null references discovery_items (id) on delete cascade,
  checked_at       timestamptz not null,
  url              text,
  http_status      integer,
  detected_status  text,
  changed          boolean not null default false
);
create index if not exists discovery_rechecks_item_idx on discovery_rechecks (item_id, checked_at);
