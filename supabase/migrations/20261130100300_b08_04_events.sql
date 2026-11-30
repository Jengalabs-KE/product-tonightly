-- B08 schema v1, part 4: events, series, sightings, venue changes, submissions (plan/02 section 3).

create table public.event_series (
  id                 uuid primary key default gen_random_uuid(),
  city_id            uuid references public.cities (id) on delete restrict,
  title              text not null,
  organiser_name     text,                        -- business name only
  usual_month        smallint check (usual_month between 1 and 12),
  usual_place_id     uuid references public.places (id) on delete set null,
  recurrence_rule    text,                        -- RFC 5545 RRULE
  next_window_start  date,
  next_window_end    date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index event_series_city_idx on public.event_series (city_id);

-- Events (H): extend schema v0. Nothing wrote v0's single source columns; sightings now live in
-- event_sources, one row per source, so a purge can remove one source and keep the rest.
alter table public.events drop constraint if exists events_source_source_id_key;
alter table public.events drop column source, drop column source_id, drop column price_from;
alter table public.events alter column currency type char(3);
alter table public.events
  add column series_id         uuid references public.event_series (id) on delete set null,
  add column city_id           uuid references public.cities (id) on delete restrict,
  add column subcategories     text[] not null default '{}',
  add column venue_text        text,                  -- free-text venue when there is no place row
  add column venue_location    extensions.geography(Point, 4326),
  add column time_zone         text not null default 'Africa/Nairobi',
  add column price_tiers       jsonb not null default '[]'::jsonb,
  add column price_from_minor  bigint check (price_from_minor >= 0),
  add column ticket_url_normalised text generated always as (
    nullif(lower(regexp_replace(regexp_replace(ticket_url, '[?#].*$', ''), '^https?://(www\.)?|/+$', '', 'g')), '')
  ) stored,
  add column affiliate_tag     text,
  add column organiser_name    text,                  -- business name only, never a person's
  add column performers        text[] not null default '{}',
  add column age_limit         smallint check (age_limit between 0 and 25),
  add column dress_code        text,
  add column status            text not null default 'scheduled'
                               check (status in ('scheduled', 'sold_out', 'cancelled', 'postponed', 'moved', 'expected')),
  add column listing_status    text not null default 'candidate'
                               check (listing_status in ('candidate', 'live', 'hidden', 'removed')),
  add column label             text not null default 'unconfirmed' check (label in ('verified', 'found', 'unconfirmed')),
  add column confidence        real check (confidence between 0 and 1),
  add column last_checked      timestamptz,
  add column embedding         extensions.vector,
  add column search_text       tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' ||
                          coalesce(organiser_name, '') || ' ' || coalesce(venue_text, ''))
  ) stored;
alter table public.events add constraint events_has_venue
  check (place_id is not null or venue_text is not null or venue_location is not null or listing_status = 'candidate');

create index events_city_starts_idx on public.events (city_id, starts_at);
create index events_place_idx on public.events (place_id);
create index events_search_idx on public.events using gin (search_text);
-- "Live events in the next 14 days": an index predicate cannot use now(), so this covers live
-- events by start time and the query adds the window.
create index events_live_starts_idx on public.events (starts_at) where listing_status = 'live';
create unique index events_ticket_url_key on public.events (ticket_url_normalised)
  where ticket_url_normalised is not null;
select private.add_history('events');

create table public.event_sources (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  source_id     uuid not null references public.sources (id) on delete restrict,
  url           text not null,
  first_seen    timestamptz not null default now(),
  last_checked  timestamptz not null default now(),
  evidence      jsonb not null default '{}'::jsonb,       -- per field: short quote or location
  confidence    real check (confidence between 0 and 1),
  poster_url    text,                                     -- a link, unless the organiser supplied it
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (event_id, url)
);
create index event_sources_source_idx on public.event_sources (source_id);

create table public.event_sessions (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  title       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index event_sessions_event_idx on public.event_sessions (event_id);

-- Append-only, forever.
create table public.venue_changes (
  id              uuid primary key default gen_random_uuid(),
  place_id        uuid not null references public.places (id),
  city_id         uuid references public.cities (id),
  type            text not null check (type in ('opening', 'opening_soon', 'pop_up', 'new_menu', 'chef_move',
                    'closure_temporary', 'closure_permanent', 'moved', 'renovation')),
  effective_date  date,
  source_id       uuid references public.sources (id),
  evidence        jsonb not null default '{}'::jsonb,
  confidence      real check (confidence between 0 and 1),
  checked_by      uuid,                      -- staff user; no foreign key, the row is permanent
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index venue_changes_city_date_idx on public.venue_changes (city_id, effective_date);
-- Append-only, except that a purge of a source may delete that source's rows (takedowns).
create or replace function private.venue_changes_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and old.source_id is not null
     and current_setting('tonightly.purging_source', true) = old.source_id::text then
    return old;
  end if;
  raise exception 'table venue_changes is append-only (% refused)', lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;
create trigger venue_changes_append_only before update or delete on public.venue_changes
  for each row execute function private.venue_changes_guard();
create trigger venue_changes_created_at before insert on public.venue_changes
  for each row execute function private.force_created_at();
create trigger venue_changes_no_truncate before truncate on public.venue_changes
  for each statement execute function private.block_truncate();

create table public.event_submissions (
  id                     uuid primary key default gen_random_uuid(),
  submitter_id           uuid references public.users (id) on delete set null,
  submitter_contact_enc  bytea,                       -- encrypted by the API when there is no account
  channel                text not null check (channel in ('app', 'web', 'whatsapp', 'site')),
  payload                jsonb not null default '{}'::jsonb,
  poster_path            text,
  extracted              jsonb,
  event_id               uuid references public.events (id) on delete set null,
  consent_reuse_poster   boolean not null default false,
  status                 text not null default 'received' check (status in ('received', 'reviewing', 'accepted', 'rejected')),
  decided_at             timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index event_submissions_status_idx on public.event_submissions (status);

create or replace function private.event_is_live(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = e and listing_status = 'live')
$$;
grant execute on function private.event_is_live(uuid) to anon, authenticated;

alter table public.event_series      enable row level security;
alter table public.event_sources     enable row level security;
alter table public.event_sessions    enable row level security;
alter table public.venue_changes     enable row level security;
alter table public.event_submissions enable row level security;

drop policy if exists "events are public" on public.events;
create policy events_read on public.events for select to anon, authenticated
  using (listing_status = 'live' or private.is_staff());
create policy events_history_read on public.events_history for select to authenticated using (private.is_staff());
create policy event_series_read on public.event_series for select to anon, authenticated using (true);
create policy event_sessions_read on public.event_sessions for select to anon, authenticated
  using (private.event_is_live(event_id) or private.is_staff());
create policy event_sources_staff_read on public.event_sources for select to authenticated using (private.is_staff());
-- Only human-checked changes to live places are public (feeds: New this week, Closing).
create policy venue_changes_read on public.venue_changes for select to anon, authenticated
  using ((checked_by is not null and private.place_is_live(place_id)) or private.is_staff());
create policy event_submissions_read on public.event_submissions for select to authenticated
  using (submitter_id = auth.uid() or private.is_staff());

grant select on public.events, public.event_series, public.event_sessions, public.venue_changes to anon, authenticated;
grant select on public.events_history, public.event_sources, public.event_submissions to authenticated;
