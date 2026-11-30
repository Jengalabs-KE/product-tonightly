-- B08 schema v1, part 2: reference data, configuration, people, consent, staff.
-- plan/02 sections 1 and 4. Policies follow plan/01 section 6.2.

-- Reference ------------------------------------------------------------------------------------

create table public.cities (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  country     char(2) not null,                 -- ISO 3166-1 alpha-2
  time_zone   text not null,                    -- IANA, e.g. Africa/Nairobi
  currency    char(3) not null,                 -- ISO 4217
  bbox        extensions.geography(Polygon, 4326),
  centre      extensions.geography(Point, 4326),
  launched    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.areas (
  id          uuid primary key default gen_random_uuid(),
  city_id     uuid not null references public.cities (id) on delete restrict,
  slug        text not null check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  aliases     text[] not null default '{}',
  polygon     extensions.geography(MultiPolygon, 4326),   -- filled by B11 (packages/geo)
  status      text not null default 'draft' check (status in ('draft', 'checked')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (city_id, slug)
);
create index areas_polygon_idx on public.areas using gist (polygon);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9_-]+$'),
  parent_id   uuid references public.categories (id) on delete restrict,
  name        text not null,
  is_top_level boolean not null default false,
  position    smallint not null default 0,
  launched_in uuid[] not null default '{}',     -- city ids where the category is switched on
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  label       text not null,
  tag_group   text not null check (tag_group in ('time', 'company', 'taste', 'portion', 'vibe', 'music',
                'style', 'meal', 'service', 'diet', 'safety', 'price', 'access', 'setting', 'city_food', 'other')),
  status      text not null default 'pending' check (status in ('shared', 'pending', 'rejected')),
  use_count   integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Settings, weights, caps, thresholds and feature flags. Scope is 'global', 'country:KE' or
-- 'city:nairobi'; the most specific scope wins. is_public rows can be read by the apps.
create table public.app_config (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null check (scope = 'global' or scope ~ '^(country:[A-Z]{2}|city:[a-z0-9-]+)$'),
  key         text not null check (key ~ '^[a-z0-9_.]+$'),
  value       jsonb not null,
  is_public   boolean not null default false,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (scope, key)
);
select private.add_history('app_config');

-- People ---------------------------------------------------------------------------------------
-- users comes from schema v0. Its id IS the auth ID (auth.users.id). v1 renames display_name to
-- first_name and avatar_url to photo_path, and adds the account fields. Phone numbers are stored
-- once, encrypted by the API (phone_enc), with a salted hash for matching (phone_hash).

alter table public.users rename column display_name to first_name;
alter table public.users rename column avatar_url to photo_path;
alter table public.users alter column handle drop not null;
alter table public.users alter column first_name drop not null;
alter table public.users
  add column kind             text not null default 'member' check (kind in ('member', 'guest')),
  add column city_id          uuid references public.cities (id) on delete set null,
  add column phone_enc        bytea,
  add column phone_hash       text unique,
  add column email            text,
  add column declared_18_plus boolean not null default false,
  add column language         text not null default 'en' check (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  add column trust_score      real not null default 0.5 check (trust_score between 0 and 1),
  add column status           text not null default 'active'
                              check (status in ('active', 'suspended', 'deletion_pending')),
  add column deleted_at       timestamptz;

create table public.user_profiles (
  user_id            uuid primary key references public.users (id) on delete cascade,
  bio                text check (char_length(bio) <= 300),
  favourite_cuisine  text,
  home_area_id       uuid references public.areas (id) on delete set null,
  persona            text check (persona in ('student', 'young_professional', 'founder_exec', 'family', 'visitor')),
  -- who sees visits, Takes and plans: 'everyone', 'friends', 'only_me'; hide_from_search: bool
  privacy            jsonb not null default
                     '{"visits":"friends","takes":"everyone","plans":"friends","hide_from_search":false}'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Sensitive (S). Owner only. Never shown in the admin console, never exported to the warehouse
-- except as yes/no filter flags. The API reads it with the service key to filter.
create table public.user_sensitive (
  user_id            uuid primary key references public.users (id) on delete cascade,
  allergies          text[] not null default '{}',
  intolerances       text[] not null default '{}',
  diet               text[] not null default '{}',
  faith_rules        text[] not null default '{}',
  date_of_birth      date,
  usual_start_areas  uuid[] not null default '{}',
  usual_spend_minor  bigint check (usual_spend_minor >= 0),
  currency           char(3),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.taste_profiles (
  user_id           uuid primary key references public.users (id) on delete cascade,
  taste_vector      extensions.vector,
  category_weights  jsonb not null default '{}'::jsonb,
  top_tags          text[] not null default '{}',
  source            text not null default 'onboarding' check (source in ('onboarding', 'learned')),
  personalisation   boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Consent events are proof (kept 7 years [A]). Append-only. user_id has no foreign key so the
-- proof outlives the account; once the account is gone the ID links to nothing.
create table public.consents (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  type            text not null check (type in ('location', 'contacts', 'microphone', 'notifications',
                    'sensitive_profile', 'personalisation', 'marketing', 'whatsapp_reminders')),
  granted         boolean not null,
  wording_version text not null,
  surface         text not null,
  at              timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index consents_user_type_idx on public.consents (user_id, type, at desc);
create trigger consents_append_only before update or delete on public.consents
  for each row execute function private.block_change();
-- Proof times come from the database clock, not the caller.
create or replace function private.consent_times() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.at := now();
  new.created_at := now();
  return new;
end $$;
create trigger consents_times before insert on public.consents
  for each row execute function private.consent_times();

create table public.devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  push_token   text not null unique,
  platform     text not null check (platform in ('ios', 'android', 'web')),
  app_version  text,
  last_seen    timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index devices_user_idx on public.devices (user_id);

create table public.follows (
  follower_id  uuid not null references public.users (id) on delete cascade,
  followed_id  uuid not null references public.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed_idx on public.follows (followed_id);

create table public.blocks (
  blocker_id   uuid not null references public.users (id) on delete cascade,
  blocked_id   uuid not null references public.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- Only matches are stored. Unmatched contact hashes never are.
create table public.contact_matches (
  user_id          uuid not null references public.users (id) on delete cascade,
  matched_user_id  uuid not null references public.users (id) on delete cascade,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, matched_user_id)
);

create table public.staff_roles (
  user_id     uuid not null references public.users (id) on delete cascade,
  role        text not null check (role in ('curator', 'moderator', 'ops', 'founder')),
  granted_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, role)
);

-- Data-rights requests (kept 3 years [A]). No foreign key: the record outlives the account.
create table public.data_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  type        text not null check (type in ('export', 'delete', 'correct', 'withdraw')),
  status      text not null default 'received' check (status in ('received', 'in_progress', 'done', 'rejected')),
  detail      jsonb not null default '{}'::jsonb,
  due_date    date not null default (current_date + 7),    -- docs/product/12: plan for 7 to 14 days
  done_date   date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Account deletion completes within 14 days (reg. 12, Data Protection (General) Regulations 2021).
  check (type <> 'delete' or due_date <= created_at::date + 14)
);
create index data_requests_status_idx on public.data_requests (status, due_date);

-- General audit log: staff actions, role changes, purges, sweeps, account deletions.
-- Append-only and hash-chained like agent_actions.
create table public.audit_log (
  seq          bigint primary key,      -- set by the chain trigger, in commit order
  actor        uuid,
  actor_role   text not null default private.caller_role(),
  action       text not null,
  target_table text,
  target_id    text,
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  prev_hash    bytea not null,
  row_hash     bytea not null
);
create index audit_log_target_idx on public.audit_log (target_table, target_id);
select private.make_audit('audit_log');

create or replace function private.log(action text, target_table text, target_id text, detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target_table, target_id, detail)
  values (private.actor(), action, target_table, target_id, coalesce(detail, '{}'::jsonb))
$$;

-- Staff role changes are logged (plan/02: "changes logged").
create or replace function private.log_staff_role_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log('staff_role.' || lower(tg_op), 'staff_roles',
    coalesce(new.user_id, old.user_id)::text,
    jsonb_build_object('role', coalesce(new.role, old.role)));
  return null;
end $$;
create trigger staff_roles_log after insert or update or delete on public.staff_roles
  for each row execute function private.log_staff_role_change();

-- Policy helpers -------------------------------------------------------------------------------

create or replace function private.is_staff(roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_roles s
                 where s.user_id = auth.uid() and (roles is null or s.role = any (roles)))
$$;

create or replace function private.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- The value of a setting for a city: city scope, then country, then global.
create or replace function private.config_value(config_key text, for_city uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.value from public.app_config c
  left join public.cities ci on ci.id = for_city
  where c.key = config_key
    and (c.scope = 'global' or c.scope = 'country:' || ci.country or c.scope = 'city:' || ci.slug)
  order by case when c.scope like 'city:%' then 0 when c.scope like 'country:%' then 1 else 2 end
  limit 1
$$;

create or replace function private.flag_on(config_key text, for_city uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.config_value(config_key, for_city) = 'true'::jsonb, false)
$$;

-- Same, by country code (for rows that carry a market, not a city).
create or replace function private.flag_on_country(config_key text, country char(2)) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.value = 'true'::jsonb from public.app_config c
    where c.key = config_key and (c.scope = 'global' or c.scope = 'country:' || country)
    order by case when c.scope = 'global' then 1 else 0 end limit 1), false)
$$;

-- Row-level security ---------------------------------------------------------------------------

alter table public.cities          enable row level security;
alter table public.areas           enable row level security;
alter table public.categories      enable row level security;
alter table public.tags            enable row level security;
alter table public.app_config      enable row level security;
alter table public.user_profiles   enable row level security;
alter table public.user_sensitive  enable row level security;
alter table public.taste_profiles  enable row level security;
alter table public.consents        enable row level security;
alter table public.devices         enable row level security;
alter table public.follows         enable row level security;
alter table public.blocks          enable row level security;
alter table public.contact_matches enable row level security;
alter table public.staff_roles     enable row level security;
alter table public.data_requests   enable row level security;
alter table public.audit_log       enable row level security;

-- Reference data: everyone reads; only the API writes.
create policy cities_read on public.cities for select to anon, authenticated using (true);
create policy areas_read on public.areas for select to anon, authenticated using (true);
create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy tags_read on public.tags for select to anon, authenticated
  using (status = 'shared' or private.is_staff());
create policy app_config_read on public.app_config for select to anon, authenticated
  using (is_public or private.is_staff());
create policy app_config_history_read on public.app_config_history for select to authenticated
  using (private.is_staff());
grant select on public.cities, public.areas, public.categories, public.tags, public.app_config to anon, authenticated;
grant select on public.app_config_history to authenticated;

-- users: the owner reads their own row; others see the public_profiles view. The owner may
-- change only their name, photo, city and language. Staff read for support.
drop policy if exists "profiles readable when signed in" on public.users;
drop policy if exists "own profile insert" on public.users;
drop policy if exists "own profile update" on public.users;
create policy users_own_read on public.users for select to authenticated
  using (id = auth.uid() or private.is_staff(array['ops', 'founder', 'moderator']));
create policy users_own_update on public.users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Internal fields (trust score, phone hash and ciphertext) are not readable by the apps.
grant select (id, handle, first_name, photo_path, city_id, kind, email, declared_18_plus, language, status,
  created_at, updated_at, deleted_at) on public.users to authenticated;
grant update (first_name, photo_path, city_id, language) on public.users to authenticated;

create policy user_profiles_own on public.user_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.user_profiles to authenticated;

-- Sensitive: owner only. No staff policy on purpose.
create policy user_sensitive_own on public.user_sensitive for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_sensitive to authenticated;

create policy taste_profiles_own_read on public.taste_profiles for select to authenticated
  using (user_id = auth.uid());
grant select on public.taste_profiles to authenticated;

create policy consents_own_read on public.consents for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['ops', 'founder']));
grant select on public.consents to authenticated;

create policy devices_own_read on public.devices for select to authenticated
  using (user_id = auth.uid());
grant select on public.devices to authenticated;

create policy follows_party_read on public.follows for select to authenticated
  using (follower_id = auth.uid() or followed_id = auth.uid());
grant select on public.follows to authenticated;

create policy blocks_own_read on public.blocks for select to authenticated
  using (blocker_id = auth.uid());
grant select on public.blocks to authenticated;

create policy contact_matches_own_read on public.contact_matches for select to authenticated
  using (user_id = auth.uid());
grant select on public.contact_matches to authenticated;

create policy staff_roles_read on public.staff_roles for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['founder']));
grant select on public.staff_roles to authenticated;

create policy data_requests_own_read on public.data_requests for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['ops', 'founder']));
grant select on public.data_requests to authenticated;

create policy audit_log_staff_read on public.audit_log for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
grant select on public.audit_log to authenticated;

-- The public_profiles view is created in part 5, once Plans and Crews exist.

grant execute on function private.is_staff(text[]) to anon, authenticated;
grant execute on function private.is_blocked_between(uuid, uuid) to anon, authenticated;
grant execute on function private.flag_on(text, uuid) to anon, authenticated;
grant execute on function private.flag_on_country(text, char) to anon, authenticated;
