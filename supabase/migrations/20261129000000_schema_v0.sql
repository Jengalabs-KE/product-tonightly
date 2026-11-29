-- Tonightly schema v0 (B01).
-- Places come from open data first (Overture, OpenStreetMap). Every fact keeps its source and
-- licence in place_sources. first_seen / last_seen let a warehouse rebuild history later.

create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;

-- The 10 top-level categories (research taxonomy, knowledge/research/2026-11-29-venues-...),
-- plus 'other' for everyday places that fit none of them (shops, services, offices, clinics).
-- Keep in step with packages/core/src/categories.ts and services/ingest/tonightly_ingest/categories.py.
create or replace function public.is_category(c text) returns boolean
language sql immutable as $$
  select c in ('food','drinks','nightlife','events','hospitality',
               'business','family','culture','wellness','getaways','other')
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Places -------------------------------------------------------------------------------------

create table public.places (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  category     text not null check (public.is_category(category)),
  subcategory  text,
  location     extensions.geography(Point, 4326) not null,
  address      text,
  locality     text,
  country      text,           -- ISO 3166-1 alpha-2
  phone        text,           -- business phone as published by the source
  website      text,
  hours        jsonb,          -- { "0": ["09:00-17:00"], ... } with 0 = Monday
  price_level  smallint check (price_level between 1 and 4),
  source_ids   jsonb not null default '{}'::jsonb,   -- { "overture": "...", "osm": "...", "google": "<place_id>" }
  confidence   real check (confidence between 0 and 1),
  status       text not null default 'open'
               check (status in ('open','closed_temporarily','closed_permanently','unverified')),
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index places_location_idx on public.places using gist (location);
create index places_category_idx on public.places (category);
create unique index places_overture_id_key on public.places ((source_ids ->> 'overture'))
  where source_ids ? 'overture';
create unique index places_google_id_key on public.places ((source_ids ->> 'google'))
  where source_ids ? 'google';
create trigger places_touch before update on public.places
  for each row execute function public.touch_updated_at();

comment on table public.places is
  'One row per real place. Only facts our licences allow are kept here; Google data is never stored except the place ID.';

create table public.place_sources (
  place_id    uuid not null references public.places (id) on delete cascade,
  source      text not null check (source in ('overture','osm','google','partner','venue','user')),
  source_id   text not null,
  licence     text not null,          -- e.g. 'CDLA-Permissive-2.0', 'Apache-2.0', 'ODbL-1.0'
  attribution text,                   -- text we must show, when the licence asks for it
  fetched_at  timestamptz not null default now(),
  release     text,                   -- source release or version, e.g. Overture '2026-11-19.0'
  raw_facts   jsonb not null default '{}'::jsonb,
  primary key (source, source_id)
);
create index place_sources_place_idx on public.place_sources (place_id);

-- Events -------------------------------------------------------------------------------------

create table public.events (
  id          uuid primary key default gen_random_uuid(),
  place_id    uuid references public.places (id) on delete set null,
  title       text not null,
  category    text not null default 'events' check (public.is_category(category) and category <> 'other'),
  description text,
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  ticket_url  text,
  price_from  numeric(12, 2),
  currency    text,                   -- ISO 4217
  source      text not null default 'partner',
  source_id   text,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (source, source_id)
);
create index events_starts_at_idx on public.events (starts_at);
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

-- People and crews ---------------------------------------------------------------------------

-- Public profile for a signed-in user. No location or contacts here: those need explicit consent
-- (Kenya Data Protection Act 2019) and a private table, which schema v1 (B08) adds.
create table public.users (
  id           uuid primary key references auth.users (id) on delete cascade,
  handle       text not null unique check (handle ~ '^[a-z0-9_.]{3,30}$'),
  display_name text not null,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();

create table public.crews (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_by  uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.crew_members (
  crew_id    uuid not null references public.crews (id) on delete cascade,
  user_id    uuid not null references public.users (id) on delete cascade,
  role       text not null default 'member' check (role in ('owner','member')),
  joined_at  timestamptz not null default now(),
  primary key (crew_id, user_id)
);
create index crew_members_user_idx on public.crew_members (user_id);

-- Plans, pitches and votes -------------------------------------------------------------------

create table public.plans (
  id               uuid primary key default gen_random_uuid(),
  crew_id          uuid references public.crews (id) on delete set null,
  created_by       uuid not null references public.users (id) on delete cascade,
  title            text not null,
  starts_at        timestamptz,
  status           text not null default 'deciding'
                   check (status in ('deciding','decided','booked','happening','done','cancelled')),
  decided_pitch_id uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

create table public.pitches (
  id            uuid primary key default gen_random_uuid(),
  plan_id       uuid not null references public.plans (id) on delete cascade,
  place_id      uuid references public.places (id) on delete set null,
  event_id      uuid references public.events (id) on delete set null,
  pitched_by    uuid references public.users (id) on delete set null,
  by_concierge  boolean not null default false,
  note          text,
  created_at    timestamptz not null default now(),
  check (place_id is not null or event_id is not null)
);
create index pitches_plan_idx on public.pitches (plan_id);

alter table public.plans
  add constraint plans_decided_pitch_fk foreign key (decided_pitch_id)
  references public.pitches (id) on delete set null;

create table public.votes (
  pitch_id    uuid not null references public.pitches (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  value       text not null check (value in ('yes','no','maybe')),
  created_at  timestamptz not null default now(),
  primary key (pitch_id, user_id)
);

-- Takes (reviews) and saves ------------------------------------------------------------------

create table public.takes (
  id          uuid primary key default gen_random_uuid(),
  place_id    uuid not null references public.places (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  plan_id     uuid references public.plans (id) on delete set null,
  rating      smallint not null check (rating between 1 and 5),
  body        text,
  visited_on  date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index takes_place_idx on public.takes (place_id, created_at desc);
create index takes_user_idx on public.takes (user_id, created_at desc);
create trigger takes_touch before update on public.takes
  for each row execute function public.touch_updated_at();

create table public.saves (
  user_id     uuid not null references public.users (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, place_id)
);

-- Row level security -------------------------------------------------------------------------
-- Place and event facts are public to read. Writes come from the ingest service (service role).
-- People data is visible only to the people it belongs to and their crews.

alter table public.places        enable row level security;
alter table public.place_sources enable row level security;
alter table public.events        enable row level security;
alter table public.users         enable row level security;
alter table public.crews         enable row level security;
alter table public.crew_members  enable row level security;
alter table public.plans         enable row level security;
alter table public.pitches       enable row level security;
alter table public.votes         enable row level security;
alter table public.takes         enable row level security;
alter table public.saves         enable row level security;

create policy "places are public" on public.places for select using (true);
create policy "events are public" on public.events for select using (true);
-- place_sources: no policy, so only the service role reads raw source facts.

create policy "profiles readable when signed in" on public.users
  for select to authenticated using (true);
create policy "own profile insert" on public.users
  for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on public.users
  for update to authenticated using (id = auth.uid());

-- Avoids policy recursion on crew_members.
create or replace function public.is_crew_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.crew_id = c and m.user_id = auth.uid())
$$;

create or replace function public.is_crew_owner(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m
                 where m.crew_id = c and m.user_id = auth.uid() and m.role = 'owner')
$$;

-- Whoever creates a crew becomes its owner.
create or replace function public.add_crew_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.crew_members (crew_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger crews_add_owner after insert on public.crews
  for each row execute function public.add_crew_owner();

create policy "crew visible to members" on public.crews
  for select to authenticated using (public.is_crew_member(id) or created_by = auth.uid());
create policy "create own crew" on public.crews
  for insert to authenticated with check (created_by = auth.uid());

create policy "members see members" on public.crew_members
  for select to authenticated using (public.is_crew_member(crew_id));
-- Owners add members. Invite links and accepting an invite come with the crews workstream.
create policy "owners add members" on public.crew_members
  for insert to authenticated with check (public.is_crew_owner(crew_id) and role = 'member');

create policy "plan visible to crew or owner" on public.plans
  for select to authenticated
  using (created_by = auth.uid() or (crew_id is not null and public.is_crew_member(crew_id)));
-- A plan can only be put in a crew you belong to.
create policy "create own plan" on public.plans
  for insert to authenticated
  with check (created_by = auth.uid() and (crew_id is null or public.is_crew_member(crew_id)));

create policy "pitches follow plan" on public.pitches
  for select to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id));
create policy "votes follow pitch" on public.votes
  for select to authenticated
  using (exists (select 1 from public.pitches x where x.id = pitch_id));
-- You can only vote on a pitch you can see (the pitches policy follows plan visibility).
create policy "own vote" on public.votes
  for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.pitches x where x.id = pitch_id));

create policy "takes are public" on public.takes for select using (true);
create policy "own take" on public.takes
  for insert to authenticated
  with check (user_id = auth.uid()
              and (plan_id is null or exists (select 1 from public.plans p where p.id = plan_id)));

create policy "own saves" on public.saves
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Read functions for the apps ----------------------------------------------------------------

-- Every place in a box as one compact JSON array (keys kept short; the map loads thousands).
-- Returns a single value, so the REST row cap does not cut it short.
create or replace function public.places_pins(
  min_lng double precision, min_lat double precision,
  max_lng double precision, max_lat double precision,
  cats text[] default null
) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id,
           'n',  p.name,
           'c',  p.category,
           's',  p.subcategory,
           'x',  round(extensions.st_x(p.location::extensions.geometry)::numeric, 6),
           'y',  round(extensions.st_y(p.location::extensions.geometry)::numeric, 6),
           'a',  p.address)), '[]'::jsonb)
  from public.places p
  where p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and (cats is null or p.category = any (cats))
$$;

create or replace function public.place_category_counts(
  min_lng double precision, min_lat double precision,
  max_lng double precision, max_lat double precision
) returns table (category text, count bigint)
language sql stable set search_path = '' as $$
  select p.category, count(*)
  from public.places p
  where p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
  group by p.category
  order by count(*) desc
$$;

grant execute on function public.places_pins(double precision, double precision, double precision, double precision, text[]) to anon, authenticated;
grant execute on function public.place_category_counts(double precision, double precision, double precision, double precision) to anon, authenticated;
