-- pt41 (plan/17 T41): a shared photo album on each finished Plan, so the night does not end with a
-- dead link. Members and joined guests of a Plan that has happened add photos and see each other's.
-- Nothing in an earlier migration changes, except private.storage_deletions_due (one more table).

-- 1. The album photos ------------------------------------------------------------------------------
--    One row per photo. Exactly one of user_id (a member) or guest_id (a guest with no account) says
--    who added it. `path` is "<plan id>/<random id>.<ext>" in the private `plan-albums` bucket.
--    `consent_at`: the person ticked "the people in this photo are happy for it to be shared".
--    `ready_at`: the API fetched the upload, checked it is the image it claims to be, and took out its
--    location and camera data (EXIF, XMP and the like). Only ready photos are listed.
--    Removing a photo sets `removed_at` and clears `path`, which queues the file for deletion (the
--    trigger below). Deleting the row (account deletion, a removed guest, a deleted Plan) does too.
create table if not exists public.plan_album_photos (
  id            uuid primary key default gen_random_uuid(),
  plan_id       uuid not null references public.plans (id) on delete cascade,
  user_id       uuid references public.users (id) on delete cascade,
  guest_id      uuid references public.plan_guests (id) on delete cascade,
  path          text unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  content_type  text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  bytes         integer not null check (bytes > 0 and bytes <= 5242880),
  consent_at    timestamptz not null,
  ready_at      timestamptz,
  removed_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_id) = 1),
  check ((removed_at is null) = (path is not null)),
  check (ready_at is null or ready_at >= created_at)
);
create index if not exists plan_album_photos_plan_idx on public.plan_album_photos (plan_id, created_at) where removed_at is null;
create index if not exists plan_album_photos_user_idx on public.plan_album_photos (user_id) where user_id is not null;
create index if not exists plan_album_photos_guest_idx on public.plan_album_photos (guest_id) where guest_id is not null;
alter table public.plan_album_photos enable row level security;   -- no policy: the API's service key only
comment on table public.plan_album_photos is
  'pt41: photos on a happened Plan. Service key only. Paths are queued for Storage deletion when cleared or the row goes.';

-- 2. Files go to the deletion queue when the path is cleared or the row is deleted (B08's trigger) ----
drop trigger if exists plan_album_photos_storage_delete on public.plan_album_photos;
create trigger plan_album_photos_storage_delete after delete or update of path on public.plan_album_photos
  for each row execute function private.queue_storage_delete('path');

-- 3. The queue must not delete a file a row still points at (as for the other tables) --------------
create or replace function private.storage_deletions_due(max_rows integer default 200)
returns table (id bigint, path text, is_folder boolean)
language plpgsql security definer set search_path = '' as $$
begin
  update public.storage_deletions d set done_at = now(), outcome = 'still_in_use'
   where d.done_at is null and not d.is_folder and (
     exists (select 1 from public.users u where u.photo_path = d.path)
     or exists (select 1 from public.take_media m where m.storage_path = d.path)
     or exists (select 1 from public.take_drafts t where t.audio_path = d.path)
     or exists (select 1 from public.place_photos p where p.storage_path = d.path)
     or exists (select 1 from public.event_submissions e where e.poster_path = d.path)
     or exists (select 1 from public.plan_album_photos a where a.path = d.path));
  return query select d.id, d.path, d.is_folder from public.storage_deletions d
                where d.done_at is null order by d.id limit greatest(max_rows, 0);
end $$;
revoke execute on function private.storage_deletions_due(integer) from public, anon, authenticated;

-- 4. The bucket: private, written only through one-time upload links the API signs (as b42_01) -----
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('plan-albums', 'plan-albums', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false;
  end if;
end $$;

-- Data rights: `user_id` is a foreign key to public.users, so private.user_columns() lists it.
-- Download my data then includes a member's album rows, and account deletion removes them (cascade),
-- which queues each file through the trigger above. Guests have no account: their rows go with
-- their plan_guests row (the organiser removing them) or with the Plan.
