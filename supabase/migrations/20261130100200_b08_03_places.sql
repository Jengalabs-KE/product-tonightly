-- B08 schema v1, part 3: places and their sources (plan/02 section 2, docs/product/08).
-- Per-field provenance: every stored value carries its source and licence class, so one source can
-- be purged without breaking places that have other sources.

-- Sources (H) ----------------------------------------------------------------------------------

create table public.sources (
  id              uuid primary key default gen_random_uuid(),
  key             text not null unique check (key ~ '^[a-z0-9_.:-]+$'),   -- stable short name
  type            text not null check (type in ('dataset', 'site', 'social_account', 'feed', 'vendor',
                    'form', 'partner', 'venue', 'user', 'staff')),
  name            text not null,
  url_or_handle   text not null default '',
  risk_tier       smallint not null default 2 check (risk_tier between 1 and 4),
  reliability     real not null default 0.5 check (reliability between 0 and 1),
  licence_class   text not null check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page')),
  schedule        text,
  opted_out       boolean not null default false,
  paused          boolean not null default false,        -- whole-source kill switch: stops all reads
  human_only      boolean not null default false,        -- source breaker (plan/03 10.2)
  market_switches jsonb not null default '{}'::jsonb,    -- {"KE": true, "GB": false}
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (type, url_or_handle)
);
select private.add_history('sources');

-- The sources schema v0 already writes to place_sources.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability) values
  ('overture', 'dataset', 'Overture Maps', 'https://overturemaps.org', 'open', 1, 0.8),
  ('osm',      'dataset', 'OpenStreetMap', 'https://www.openstreetmap.org', 'open', 1, 0.8),
  ('google',   'partner', 'Google Places (live look-up, place ID only)', 'https://maps.google.com', 'partner', 2, 0.9),
  ('partner',  'partner', 'Partner feeds (unspecified)', 'partner', 'partner', 2, 0.7),
  ('venue',    'venue',   'Claimed venues', 'venue', 'venue', 1, 0.95),
  ('user',     'user',    'Tonightly users', 'user', 'ours', 2, 0.6),
  ('staff',    'staff',   'Tonightly checks', 'staff', 'ours', 1, 0.95);

-- Licence-class order for picking the winning value (lower wins): venue claim, our own checks,
-- open data, partner, public page, vendor.
create or replace function private.licence_rank(licence_class text) returns smallint
language sql immutable set search_path = '' as $$
  select case licence_class when 'venue' then 1 when 'ours' then 2 when 'open' then 3
                            when 'partner' then 4 when 'public_page' then 5 when 'vendor' then 6 else 9 end::smallint
$$;

-- Places (H): extend schema v0 -----------------------------------------------------------------

alter table public.places rename column price_level to price_band;
alter table public.places drop constraint if exists places_status_check;
alter table public.places add constraint places_status_check
  check (status in ('open', 'closed_temporarily', 'closed_permanently', 'opening_soon', 'unverified'));
alter table public.places
  add column city_id          uuid references public.cities (id) on delete restrict,
  add column area_id          uuid references public.areas (id) on delete set null,
  add column whatsapp         text,
  add column instagram        text,
  add column opens_on         date,
  add column price_per_head_minor bigint check (price_per_head_minor >= 0),
  add column currency         char(3),
  add column booking_method   text check (booking_method in ('whatsapp', 'call', 'walk_in', 'partner', 'tickets')),
  add column group_capacity   integer check (group_capacity > 0),
  add column age_limit        smallint check (age_limit between 0 and 25),
  add column description      text,
  -- Rows in places are publications. Raw finds wait in `candidates`; Overture loads publish
  -- directly as open data. Purge and takedowns move rows to hidden or removed.
  add column listing_status   text not null default 'live'
                              check (listing_status in ('candidate', 'live', 'hidden', 'removed')),
  add column claimed_by       uuid references public.users (id) on delete set null,
  add column last_verified    timestamptz,
  add column embedding        extensions.vector,     -- size fixed by the embedding bake-off; index in B25
  add column search_text      tsvector generated always as (
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(subcategory, '') || ' ' ||
                          coalesce(address, '') || ' ' || coalesce(locality, '') || ' ' || coalesce(description, ''))
  ) stored;

create index places_search_idx on public.places using gin (search_text);
create index places_name_trgm_idx on public.places using gin (name extensions.gin_trgm_ops);
create index places_city_cat_status_idx on public.places (city_id, category, listing_status);
create index places_area_idx on public.places (area_id);
select private.add_history('places');

-- A new place without a city or area gets them from its location.
create or replace function private.place_set_city_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.city_id is null then
    select c.id into new.city_id from public.cities c
     where c.bbox is not null and extensions.st_covers(c.bbox, new.location) limit 1;
  end if;
  if new.area_id is null and new.city_id is not null then
    select a.id into new.area_id from public.areas a
     where a.city_id = new.city_id and a.polygon is not null and extensions.st_covers(a.polygon, new.location)
     limit 1;
  end if;
  return new;
end $$;
create trigger places_city_area before insert on public.places
  for each row execute function private.place_set_city_area();

-- Outside IDs: cross-references, never keys.
create table public.place_external_ids (
  id           uuid primary key default gen_random_uuid(),
  place_id     uuid not null references public.places (id) on delete cascade,
  system       text not null check (system ~ '^[a-z0-9_.-]+$'),   -- google, overture, osm, fsq, vendor name
  external_id  text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (system, external_id)
);
create index place_external_ids_place_idx on public.place_external_ids (place_id);

-- Keep place_external_ids in step with v0's places.source_ids, which the ingest loader writes.
create or replace function private.place_sync_external_ids() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.source_ids is not distinct from old.source_ids then
    return null;
  end if;
  insert into public.place_external_ids (place_id, system, external_id)
  select new.id, k, v from jsonb_each_text(new.source_ids) as e(k, v)
  on conflict (system, external_id) do update set place_id = excluded.place_id, updated_at = now();
  return null;
end $$;
create trigger places_external_ids after insert or update of source_ids on public.places
  for each row execute function private.place_sync_external_ids();

-- One row per place × field × source. All versions kept; is_current marks the winner.
create table public.place_field_values (
  id             uuid primary key default gen_random_uuid(),
  place_id       uuid not null references public.places (id) on delete cascade,
  field          text not null check (field ~ '^[a-z_]+$'),
  value          jsonb not null,
  source_id      uuid not null references public.sources (id) on delete restrict,
  licence_class  text not null check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page')),
  fetched_at     timestamptz not null default now(),
  confidence     real check (confidence between 0 and 1),
  is_current     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index place_field_values_place_field_idx on public.place_field_values (place_id, field);
create index place_field_values_source_idx on public.place_field_values (source_id);
create unique index place_field_values_one_current on public.place_field_values (place_id, field) where is_current;

-- place_sources (v0): the source text now names a row in sources.
alter table public.place_sources drop constraint if exists place_sources_source_check;
alter table public.place_sources
  add constraint place_sources_source_fk foreign key (source) references public.sources (key) on update cascade,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();
comment on column public.place_sources.raw_facts is 'Facts only. Dropped after 24 months by the retention sweep; the link row stays.';

create table public.place_ratings_external (
  id           uuid primary key default gen_random_uuid(),
  place_id     uuid not null references public.places (id) on delete cascade,
  source_id    uuid not null references public.sources (id) on delete restrict,
  rating       numeric(3, 2) check (rating between 0 and 5),
  rating_count integer check (rating_count >= 0),
  spread       jsonb,                                      -- {"1": n, ..., "5": n}
  as_of        date not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (place_id, source_id)
);
create index place_ratings_external_source_idx on public.place_ratings_external (source_id);

-- Vendor review excerpts. No reviewer name, photo, ID or link, ever.
create table public.place_review_excerpts (
  id           uuid primary key default gen_random_uuid(),
  place_id     uuid not null references public.places (id) on delete cascade,
  source_id    uuid not null references public.sources (id) on delete restrict,
  body         text not null check (char_length(body) <= 300),
  rating       numeric(2, 1) check (rating between 0 and 5),
  review_date  date,
  market       char(2) not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index place_review_excerpts_place_idx on public.place_review_excerpts (place_id);
create index place_review_excerpts_source_idx on public.place_review_excerpts (source_id);

create table public.place_photos (
  id            uuid primary key default gen_random_uuid(),
  place_id      uuid not null references public.places (id) on delete cascade,
  storage_path  text,
  outside_url   text,
  origin        text not null check (origin in ('venue', 'user', 'partner', 'link_only')),
  uploaded_by   uuid references public.users (id) on delete cascade,
  source_id     uuid references public.sources (id) on delete restrict,
  credit        text,
  licence       text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (storage_path is not null or outside_url is not null)
);
create index place_photos_place_idx on public.place_photos (place_id);

create table public.menus (
  id                     uuid primary key default gen_random_uuid(),
  place_id               uuid not null references public.places (id) on delete cascade,
  source                 text not null check (source in ('venue_upload', 'venue_site')),
  fetched_at             timestamptz not null default now(),
  page_hash              text,
  confirmed_by_venue_at  timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index menus_place_idx on public.menus (place_id, fetched_at desc);
select private.add_history('menus');

create table public.menu_items (
  id                   uuid primary key default gen_random_uuid(),
  menu_id              uuid not null references public.menus (id) on delete cascade,
  name                 text not null,
  section              text,
  price_minor          bigint check (price_minor >= 0),
  currency             char(3),
  diet_labels          text[] not null default '{}',
  allergens            text[] not null default '{}',     -- venue-confirmed only (plan/03 G4)
  may_contain          text[] not null default '{}',     -- extraction may add risks, never remove them
  allergens_confirmed  boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (allergens_confirmed or cardinality(allergens) = 0)
);
create index menu_items_menu_idx on public.menu_items (menu_id);
create index menu_items_diet_idx on public.menu_items using gin (diet_labels);

create table public.place_tags (
  place_id    uuid not null references public.places (id) on delete cascade,
  tag_id      uuid not null references public.tags (id) on delete cascade,
  weight      real not null default 1,
  origin      text not null check (origin in ('takes', 'venue', 'extraction')),
  count       integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (place_id, tag_id)
);

create table public.place_stats (
  place_id           uuid primary key references public.places (id) on delete cascade,
  tonightly_rating   numeric(3, 2),
  criteria_averages  jsonb not null default '{}'::jsonb,
  take_counts        jsonb not null default '{}'::jsonb,     -- by verification level
  save_count         integer not null default 0,
  plan_wins          integer not null default 0,
  reply_median_min   real,
  confirm_rate       real,
  bookability        real,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Claims are kept 7 years after they end [A]; user_id has no foreign key so the record outlives
-- the account.
create table public.venue_claims (
  id                    uuid primary key default gen_random_uuid(),
  place_id              uuid not null references public.places (id) on delete cascade,
  user_id               uuid not null,
  method                text not null check (method in ('code', 'site_link', 'documents')),
  status                text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'ended')),
  verified_at           timestamptz,
  ended_at              timestamptz,
  terms_version         text not null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index venue_claims_place_idx on public.venue_claims (place_id);
create index venue_claims_user_idx on public.venue_claims (user_id);

create table public.venue_staff (
  place_id    uuid not null references public.places (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  role        text not null check (role in ('owner', 'manager', 'host')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index venue_staff_user_idx on public.venue_staff (user_id);

-- No template goes to a venue without a row here (plan/03 section 5). Kept 7 years after opt-out [A].
create table public.venue_messaging_optins (
  id               uuid primary key default gen_random_uuid(),
  place_id         uuid not null references public.places (id) on delete cascade,
  channel          text not null default 'whatsapp' check (channel in ('whatsapp')),
  whatsapp_number  text not null,                 -- the venue's business number, not a person's
  opted_in_at      timestamptz not null,
  how              text not null check (how in ('claim_flow', 'inbound_message', 'recorded_call')),
  evidence_ref     text not null,
  opted_out_at     timestamptz,
  paused           boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (place_id, channel)
);

create table public.deals (
  id              uuid primary key default gen_random_uuid(),
  place_id        uuid not null references public.places (id) on delete cascade,
  title           text not null,
  terms           text not null,
  days            smallint[] not null default '{}',        -- 0 = Monday
  valid_from      date,
  valid_to        date,
  source_id       uuid references public.sources (id) on delete restrict,
  is_offer_label  boolean not null default true,           -- shown as an offer, always
  listing_status  text not null default 'candidate' check (listing_status in ('candidate', 'live', 'hidden', 'removed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index deals_place_valid_idx on public.deals (place_id, valid_to);
select private.add_history('deals');

-- Policy helpers -------------------------------------------------------------------------------

create or replace function private.place_is_live(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places where id = p and listing_status = 'live')
$$;

create or replace function private.source_readable(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sources where id = s and not paused and not opted_out)
$$;

create or replace function private.is_venue_staff(p uuid, roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venue_staff v
                 where v.place_id = p and v.user_id = auth.uid() and (roles is null or v.role = any (roles)))
$$;

-- The review-text switch is read at query time, so turning it off hides excerpts at once.
-- Both the place's city (falling back to its country, then global) and the excerpt's market
-- must have it on.
create or replace function private.review_text_on(p uuid, market char(2)) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.flag_on('vendor_review_text', pl.city_id)
                   from public.places pl where pl.id = p), false)
     and private.flag_on_country('vendor_review_text', market)
$$;

grant execute on function private.place_is_live(uuid) to anon, authenticated;
grant execute on function private.source_readable(uuid) to anon, authenticated;
grant execute on function private.is_venue_staff(uuid, text[]) to anon, authenticated;
grant execute on function private.review_text_on(uuid, char) to anon, authenticated;

-- Row-level security ---------------------------------------------------------------------------

alter table public.sources                 enable row level security;
alter table public.place_external_ids      enable row level security;
alter table public.place_field_values      enable row level security;
alter table public.place_ratings_external  enable row level security;
alter table public.place_review_excerpts   enable row level security;
alter table public.place_photos            enable row level security;
alter table public.menus                   enable row level security;
alter table public.menu_items              enable row level security;
alter table public.place_tags              enable row level security;
alter table public.place_stats             enable row level security;
alter table public.venue_claims            enable row level security;
alter table public.venue_staff             enable row level security;
alter table public.venue_messaging_optins  enable row level security;
alter table public.deals                   enable row level security;

-- Places: everyone reads live rows; staff read all. Writes: API and discovery writer only.
drop policy if exists "places are public" on public.places;
create policy places_read on public.places for select to anon, authenticated
  using (listing_status = 'live' or private.is_staff());
grant select on public.places to anon, authenticated;

create policy places_history_read on public.places_history for select to authenticated using (private.is_staff());
create policy sources_history_read on public.sources_history for select to authenticated using (private.is_staff());
create policy menus_history_read on public.menus_history for select to authenticated using (private.is_staff());
create policy deals_history_read on public.deals_history for select to authenticated using (private.is_staff());
grant select on public.places_history, public.sources_history, public.menus_history, public.deals_history to authenticated;

create policy sources_staff_read on public.sources for select to authenticated using (private.is_staff());
create policy place_sources_staff_read on public.place_sources for select to authenticated using (private.is_staff());
create policy place_field_values_staff_read on public.place_field_values for select to authenticated using (private.is_staff());
grant select on public.sources, public.place_sources, public.place_field_values to authenticated;

create policy place_external_ids_read on public.place_external_ids for select to anon, authenticated
  using (private.place_is_live(place_id));
create policy place_ratings_external_read on public.place_ratings_external for select to anon, authenticated
  using (private.place_is_live(place_id) and private.source_readable(source_id));
create policy place_review_excerpts_read on public.place_review_excerpts for select to anon, authenticated
  using (private.place_is_live(place_id) and private.source_readable(source_id)
         and private.review_text_on(place_id, market));
create policy place_photos_read on public.place_photos for select to anon, authenticated
  using (private.place_is_live(place_id) and (source_id is null or private.source_readable(source_id)));
create policy menus_read on public.menus for select to anon, authenticated
  using (private.place_is_live(place_id) or private.is_venue_staff(place_id));
create policy menu_items_read on public.menu_items for select to anon, authenticated
  using (exists (select 1 from public.menus m where m.id = menu_id
                 and (private.place_is_live(m.place_id) or private.is_venue_staff(m.place_id))));
create policy place_tags_read on public.place_tags for select to anon, authenticated
  using (private.place_is_live(place_id));
create policy place_stats_read on public.place_stats for select to anon, authenticated
  using (private.place_is_live(place_id));
create policy deals_read on public.deals for select to anon, authenticated
  using ((listing_status = 'live' and private.place_is_live(place_id))
         or private.is_venue_staff(place_id) or private.is_staff());
grant select on public.place_external_ids, public.place_ratings_external, public.place_review_excerpts,
  public.place_photos, public.menus, public.menu_items, public.place_tags, public.place_stats, public.deals
  to anon, authenticated;

create policy venue_claims_read on public.venue_claims for select to authenticated
  using (user_id = auth.uid() or private.is_venue_staff(place_id, array['owner']) or private.is_staff());
create policy venue_staff_read on public.venue_staff for select to authenticated
  using (user_id = auth.uid() or private.is_venue_staff(place_id, array['owner', 'manager']) or private.is_staff());
create policy venue_messaging_optins_read on public.venue_messaging_optins for select to authenticated
  using (private.is_venue_staff(place_id, array['owner', 'manager']) or private.is_staff());
grant select on public.venue_claims, public.venue_staff, public.venue_messaging_optins to authenticated;
