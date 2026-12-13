"""Tables of the Instagram trends job (P2, decision 46), for the local SQLite store.

Postgres gets the same tables from `supabase/migrations/20261208140000_pdig_01_trends.sql`. They hold
counts and dates only: posts per hashtag per day, per venue per day, per area per day, and the dates of
posts by venue business accounts. Each row carries its source tag and provenance (source id, what was
read, when, run id, licence class, tool and version). No poster, handle, caption, post id or link.
"""

TRENDS_TABLES = (
    "discovery_trend_tag_days",
    "discovery_trend_venue_days",
    "discovery_trend_area_days",
    "discovery_trend_own_posts",
    "discovery_trend_targets",
    "discovery_trend_runs",
)

TRENDS_SCHEMA = """
create table if not exists discovery_trend_tag_days (
  source_id text not null, tag text not null, day text not null, posts integer not null default 0,
  read_target text not null, run_id text not null, licence text not null, tool text not null,
  fetched_at text not null, primary key (source_id, tag, day)
);
create table if not exists discovery_trend_venue_days (
  source_id text not null, venue_id text not null, place_id text, area text, day text not null,
  posts integer not null default 0, posters integer not null default 0,
  read_target text not null, run_id text not null, licence text not null, tool text not null,
  fetched_at text not null, primary key (source_id, venue_id, day)
);
create table if not exists discovery_trend_area_days (
  source_id text not null, area text not null, day text not null, posts integer not null default 0,
  venues integer not null default 0, read_target text not null, run_id text not null, licence text not null,
  tool text not null, fetched_at text not null, primary key (source_id, area, day)
);
create table if not exists discovery_trend_own_posts (
  source_id text not null, venue_id text not null, place_id text, posted_at text not null, day text not null,
  read_target text not null, run_id text not null, licence text not null, tool text not null,
  fetched_at text not null, primary key (source_id, venue_id, posted_at)
);
create table if not exists discovery_trend_targets (
  source_id text not null, kind text not null, target text not null, last_read_at text, last_outcome text,
  updated_at text not null, primary key (source_id, kind, target)
);
create table if not exists discovery_trend_runs (
  run_id text primary key, source_id text not null, started_at text not null, finished_at text,
  requests integer not null default 0, outcome text, note text
);
"""
