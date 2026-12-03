-- B42 step 2: the tables behind the night routes and the Square up routes, and the two private
-- buckets for Take photos and profile photos. Nothing in an earlier migration changes.

-- 1. The night: "We're here", "I'm home safe" and "Did you go?", one row per member per Plan ---------
--    Words and times only: never a place or a location. The row goes when the person leaves the Plan
--    (the foreign key on plan_members) or the Plan is deleted.
create table if not exists public.plan_night (
  plan_id       uuid not null,
  user_id       uuid not null,
  here_at       timestamptz,
  home_safe_at  timestamptz,
  went          boolean,
  went_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (plan_id, user_id),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  check ((went is null) = (went_at is null))
);
alter table public.plan_night enable row level security;   -- no policy: the API's service key only

-- 2. Square up (calculator at launch, founder decision 3): what the routes keep beyond B08's columns.
--    `pay_to_number` is the M-Pesa number the collector chose to show the Plan; it is cleared once the
--    Square up is settled or cancelled. `draft` is the split as the collector saw it (B23's input), so
--    every member sees the same lines. One open Square up per Plan.
alter table public.square_ups
  add column if not exists pay_to_number text check (pay_to_number is null or pay_to_number ~ '^\+[0-9]{8,15}$'),
  add column if not exists draft jsonb,
  add column if not exists venue_name text check (venue_name is null or length(venue_name) <= 120),
  add column if not exists posted_at timestamptz;
create unique index if not exists square_ups_one_open_per_plan on public.square_ups (plan_id) where status = 'open';

-- 3. Buckets: private, written only through one-time upload links the API signs with the service key.
--    No policy on storage.objects lets a signed-in person write to them directly. ----------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('takes', 'takes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
           ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false;
  end if;
end $$;

-- 4. Every upload link is written down (who, which bucket, which path), so a photo path a Take or a
--    profile names can be checked against a link the API really gave that person. -------------------
create table if not exists public.upload_links (
  bucket      text not null check (bucket in ('takes', 'avatars')),
  path        text not null check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (bucket, path)
);
create index if not exists upload_links_user_idx on public.upload_links (user_id, created_at);
alter table public.upload_links enable row level security;   -- no policy: the API's service key only
