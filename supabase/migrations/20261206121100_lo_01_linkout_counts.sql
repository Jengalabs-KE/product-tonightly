-- Link-out counts (plan/13 row LO, income line H9): the durable store behind apps/api/src/modules/linkouts.
--
-- The integrator copies this file to supabase/migrations/<timestamp>_lo_01_linkout_counts.sql
-- (it is idempotent, so it may also be run twice). Only the API's service role touches these tables.
--
-- Counts hold place or event, target, day and a number. linkout_seen holds, for two days only, a
-- salted daily hash of the visitor (never a user id, device id or IP) so one person counts once.

create table if not exists public.linkout_daily (
  subject_kind text   not null check (subject_kind in ('place', 'event')),
  subject_id   uuid   not null,
  target       text   not null check (target in ('ticket', 'venue_site', 'directions', 'ride')),
  day          date   not null,
  clicks       bigint not null default 0 check (clicks >= 0),
  primary key (subject_kind, subject_id, target, day)
);

create table if not exists public.linkout_seen (
  day          date not null,
  key_hash     text not null,
  subject_kind text not null check (subject_kind in ('place', 'event')),
  subject_id   uuid not null,
  target       text not null check (target in ('ticket', 'venue_site', 'directions', 'ride')),
  network_hash text,
  primary key (day, key_hash, subject_kind, subject_id, target)
);
create index if not exists linkout_seen_network_idx
  on public.linkout_seen (day, network_hash, subject_kind, subject_id, target) where network_hash is not null;

alter table public.linkout_daily enable row level security;
alter table public.linkout_seen  enable row level security;
revoke all on public.linkout_daily, public.linkout_seen from public, anon, authenticated;
grant select, insert, update, delete on public.linkout_daily, public.linkout_seen to service_role;
