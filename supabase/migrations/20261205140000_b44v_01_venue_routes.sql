-- B44v: the venue claim and edit routes (apps/api/src/modules/venues). What the routes need that the
-- schema did not have yet (B20's request 7 to B08, apps/web/app/(venue)/README.md):
--
-- 1. Four listing facts a venue keeps: special days (holidays), the day it opens again after a
--    temporary closure, and parking and security notes. They are places columns with per-field
--    provenance like every other fact, so a venue's answer wins and a purge never leaves a hole.
-- 2. Menu risks read from the menu text are locked (plan/03 G4): menu_items.may_contain_from_menu,
--    and venue_menu_locks so a lock outlives a dish removed and added again under the same name.
-- 3. Remove-or-correct requests from the venue page: takedown_requests gets the place, who asked
--    and the page's request kind.
-- 4. One-time upload links (venue_uploads) and menu readings (venue_menu_readings): service key only.
-- 5. Who may edit: private.venue_edit_role. Only an owner or manager of a place that has a verified
--    claim. A pending claim gives no rights; a host reads only.
-- 6. Storage buckets for venue photos (public read) and menus (private). Claim documents use
--    B22's venue-claims bucket, created here if it is missing.
--
-- Every write goes through the API with the service key; app roles keep read-only policies, so
-- public reads of places, photos and menus are unchanged.

-- 1. Listing facts ---------------------------------------------------------------------------------

alter table public.places
  add column special_days  jsonb check (special_days is null or jsonb_typeof(special_days) = 'array'),
  add column reopens_on    date,
  add column parking_note  text check (char_length(parking_note) <= 200),
  add column security_note text check (char_length(security_note) <= 200);

comment on column public.places.special_days is
  'Holidays and one-off days: [{"date": "YYYY-MM-DD", "ranges": ["HH:MM-HH:MM"], "note": text|null}]. Empty ranges: closed that day.';
comment on column public.places.reopens_on is 'With status closed_temporarily: the day the venue opens again, if known.';

-- The fact columns that carry provenance (recompute_place_fields and place_capture_fields read this).
create or replace function private.place_field_columns() returns text[]
language sql immutable set search_path = '' as $$
  select array['name', 'category', 'subcategory', 'location', 'address', 'locality', 'country', 'phone',
               'whatsapp', 'website', 'instagram', 'hours', 'status', 'opens_on', 'price_band',
               'price_per_head_minor', 'currency', 'booking_method', 'group_capacity', 'age_limit', 'description',
               'special_days', 'reopens_on', 'parking_note', 'security_note']
$$;

-- 2. Locked menu risks (plan/03 G4) ------------------------------------------------------------------

alter table public.menu_items
  add column may_contain_from_menu text[] not null default '{}';
alter table public.menu_items add constraint menu_items_locked_kept
  check (may_contain_from_menu <@ (may_contain || allergens));
comment on column public.menu_items.may_contain_from_menu is
  'Risks read from the menu text. Locked: every one stays in may_contain or allergens (plan/03 G4).';

create table public.venue_menu_locks (
  place_id    uuid not null references public.places (id) on delete cascade,
  name_key    text not null check (char_length(name_key) between 1 and 120),
  risks       text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (place_id, name_key)
);
comment on table public.venue_menu_locks is
  'Risks a menu reading found per dish name (lower case). A dish saved again under that name must keep them.';
alter table public.venue_menu_locks enable row level security;

-- 3. Requests from the venue page --------------------------------------------------------------------

alter table public.takedown_requests
  add column place_id      uuid references public.places (id) on delete set null,
  add column requested_by  uuid,      -- no foreign key: the request outlives the account, like claims
  add column venue_kind    text check (venue_kind in ('correct_details', 'correct_menu', 'end_claim', 'remove_event',
                             'remove_photo', 'not_this_venue', 'stop_reading', 'closed_for_good', 'remove_listing'));
alter table public.takedown_requests add constraint takedown_requests_venue_shape check (
  channel <> 'venue_page' or (place_id is not null and requested_by is not null and venue_kind is not null
                              and request_type is not null and details is not null));
create index takedown_requests_place_idx on public.takedown_requests (place_id, received_at desc) where place_id is not null;

-- 4. Uploads and menu readings (service key only) -----------------------------------------------------

create table public.venue_uploads (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users (id) on delete cascade,
  place_id      uuid references public.places (id) on delete cascade,
  purpose       text not null check (purpose in ('photo', 'menu', 'claim_document')),
  bucket        text not null check (bucket in ('venue-photos', 'venue-menus', 'venue-claims')),
  path          text not null unique check (path ~ '^[A-Za-z0-9/_.-]{3,200}$' and path !~ '\.\.'),
  content_type  text not null,
  max_bytes     integer not null check (max_bytes > 0),
  expires_at    timestamptz not null,
  used_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((purpose = 'claim_document') = (place_id is null))
);
create index venue_uploads_user_idx on public.venue_uploads (user_id, created_at desc);
alter table public.venue_uploads enable row level security;

create table public.venue_menu_readings (
  id           uuid primary key default gen_random_uuid(),
  place_id     uuid not null references public.places (id) on delete cascade,
  user_id      uuid references public.users (id) on delete set null,
  status       text not null default 'reading' check (status in ('reading', 'ready', 'failed')),
  read_from    jsonb not null,
  items        jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  failure      text check (char_length(failure) <= 300),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
-- One reading at a time per venue.
create unique index venue_menu_readings_one_per_place on public.venue_menu_readings (place_id);
alter table public.venue_menu_readings enable row level security;

-- 5. Who may edit a venue --------------------------------------------------------------------------------

-- The caller's role at a place, only while the place has a verified claim: 'owner', 'manager' or
-- 'host'; null otherwise. A pending, rejected or ended claim gives no rights.
create or replace function private.venue_role(p uuid, u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.role from public.venue_staff s
   where s.place_id = p and s.user_id = u
     and exists (select 1 from public.venue_claims c where c.place_id = p and c.status = 'verified')
$$;

-- Owner or manager: may change the listing. Hosts read only.
create or replace function private.venue_edit_role(p uuid, u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select r from private.venue_role(p, u) r where r in ('owner', 'manager')
$$;
revoke all on function private.venue_role(uuid, uuid) from public;
revoke all on function private.venue_edit_role(uuid, uuid) from public;
grant execute on function private.venue_role(uuid, uuid) to service_role;
grant execute on function private.venue_edit_role(uuid, uuid) to service_role;

-- 6. Storage buckets ----------------------------------------------------------------------------------------

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('venue-photos', 'venue-photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
      ('venue-menus', 'venue-menus', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
      ('venue-claims', 'venue-claims', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;
