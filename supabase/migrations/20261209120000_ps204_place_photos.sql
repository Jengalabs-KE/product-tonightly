-- ps204: free place photos (plan/19 item 2.4; plan/17 T2 and T32; plan/18 "Free photos").
-- A place shows a photo only when we have the right to show it, always credited and removable:
--   * from its claimed venue (staff of a verified claim upload it and tick that they may share it),
--   * from the venue's own website, only with the venue's recorded written yes (no loader yet),
--   * from a public Take whose author ticked "I may share this, and the people who can be
--     recognised agreed".
-- Otherwise the "No photo yet" art stays. Google photos are never stored. Nothing in an earlier
-- migration changes; purge (b08_09), deletion (b08_19) and the column rights (b08_21) keep working.

-- 1. Take photos: the author's consent to show a photo on the place page ----------------------------
--    Off by default, so every photo posted before today stays off the place page.
alter table public.take_media
  add column if not exists share_consent boolean not null default false,
  add column if not exists share_consent_at timestamptz;
alter table public.take_media
  add constraint take_media_share_consent_time check (not share_consent or share_consent_at is not null);
comment on column public.take_media.share_consent is
  'The author ticked: I may share this photo, and the people who can be recognised in it agreed. Off by default.';

-- A Take kept as "former user" after its author deleted their account loses its consent at once:
-- nobody is left who can withdraw it (deleting the account takes the photo off the place page).
create or replace function private.take_photo_consent_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.take_media set share_consent = false, share_consent_at = null
   where take_id = new.id and share_consent;
  return null;
end $$;
create trigger takes_photo_consent_off after update of author_id, former_user on public.takes
  for each row when (new.former_user or new.author_id is null)
  execute function private.take_photo_consent_off();

-- 2. Place photos: how consent was given, when, the page it came from, and removal ------------------
alter table public.place_photos
  add column if not exists consent_kind text check (consent_kind in ('venue_upload', 'venue_site_written')),
  add column if not exists consent_at timestamptz,
  add column if not exists consent_by uuid references public.users (id) on delete set null,
  -- Where the venue's written yes is kept (for example "email of 3 Dec 2026 to venues@"). Staff only.
  add column if not exists consent_note text check (consent_note is null or char_length(consent_note) <= 500),
  add column if not exists page_url text check (page_url is null or (page_url ~ '^https://' and char_length(page_url) <= 2000)),
  add column if not exists content_type text check (content_type is null or content_type in ('image/jpeg', 'image/png', 'image/webp')),
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid references public.users (id) on delete set null,
  add column if not exists removed_reason text check (removed_reason is null or removed_reason in ('venue', 'takedown', 'staff', 'consent_withdrawn'));

alter table public.place_photos
  add constraint place_photos_consent_complete check ((consent_kind is null) = (consent_at is null)),
  add constraint place_photos_consent_is_venue check (consent_kind is null or origin = 'venue'),
  add constraint place_photos_site_needs_page check (consent_kind is distinct from 'venue_site_written' or page_url is not null),
  add constraint place_photos_upload_is_stored check (consent_kind is distinct from 'venue_upload' or storage_path is not null or removed_at is not null),
  add constraint place_photos_removal_complete check ((removed_at is null) = (removed_reason is null));

-- A removed photo keeps its row (the record of the takedown) but not its file: the path is cleared,
-- so the b08_19 trigger queues the file for deletion. The old "a path or a link" rule now allows a
-- removed row with neither.
do $$
declare c record;
begin
  for c in select con.conname from pg_constraint con
            where con.conrelid = 'public.place_photos'::regclass and con.contype = 'c'
              and pg_get_constraintdef(con.oid) ilike '%storage_path IS NOT NULL%outside_url IS NOT NULL%'
              and pg_get_constraintdef(con.oid) not ilike '%removed_at%' loop
    execute format('alter table public.place_photos drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.place_photos
  add constraint place_photos_file_or_removed check (storage_path is not null or outside_url is not null or removed_at is not null);
create index if not exists place_photos_live_idx on public.place_photos (place_id, created_at desc) where removed_at is null;

-- No Google source may hold a photo (plan/18: "No Google photos stored"). Rows already there go
-- (the b08_19 trigger queues their files), then a guard refuses new ones.
delete from public.place_photos p using public.sources s
 where s.id = p.source_id and (s.key like 'google%' or s.url_or_handle ~* '^https?://([^/]*\.)?google\.');
delete from public.place_photos
 where coalesce(outside_url, '') ~* '^https?://([^/]*\.)?(google|googleapis|googleusercontent|gstatic|ggpht)\.[a-z.]+(/|$)';

create or replace function private.place_photo_not_google() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source_id is not null and exists (
       select 1 from public.sources s
        where s.id = new.source_id and (s.key like 'google%' or s.url_or_handle ~* '^https?://([^/]*\.)?google\.')) then
    raise exception 'place photos never come from Google (plan/18)' using errcode = '23514';
  end if;
  if coalesce(new.outside_url, '') ~* '^https?://([^/]*\.)?(google|googleapis|googleusercontent|gstatic|ggpht)\.[a-z.]+(/|$)'
     or coalesce(new.page_url, '') ~* '^https?://([^/]*\.)?(google|googleapis|googleusercontent|gstatic|ggpht)\.[a-z.]+(/|$)' then
    raise exception 'place photos never come from Google (plan/18)' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger place_photos_not_google before insert or update of source_id, outside_url, page_url on public.place_photos
  for each row execute function private.place_photo_not_google();

-- 3. Who may add and remove a venue's photos: owner or manager of a place with a verified claim ----
create or replace function private.can_manage_place_photos(p uuid, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select u is not null
     and exists (select 1 from public.venue_staff v where v.place_id = p and v.user_id = u and v.role in ('owner', 'manager'))
     and exists (select 1 from public.venue_claims c where c.place_id = p and c.status = 'verified')
$$;
revoke all on function private.can_manage_place_photos(uuid, uuid) from public;

-- 4. The read rule. A photo is readable when it is not removed, its place is live, its source is
--    readable (not paused, not opted out), and a venue photo carries a consent record. --------------
drop policy if exists place_photos_read on public.place_photos;
create policy place_photos_read on public.place_photos for select to anon, authenticated
  using (removed_at is null
         and private.place_is_live(place_id)
         and (source_id is null or private.source_readable(source_id))
         and (origin <> 'venue' or (consent_kind is not null and consent_at is not null)));
-- Column rights (b08_21): the new public facts only. consent_by, consent_note and removed_by name or
-- describe people and stay with the service key.
grant select (consent_kind, consent_at, page_url, content_type, removed_at) on public.place_photos to anon, authenticated;

-- 5. The venue photos bucket: private, written only through one-time links the API signs ------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('venue-photos', 'venue-photos', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false;
  end if;
end $$;

-- Upload links may now name the venue photos bucket (path "<place id>/<random id>.<ext>").
do $$
declare c record;
begin
  for c in select con.conname from pg_constraint con
            where con.conrelid = 'public.upload_links'::regclass and con.contype = 'c'
              and pg_get_constraintdef(con.oid) ilike '%bucket%' loop
    execute format('alter table public.upload_links drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.upload_links
  add constraint upload_links_bucket_check check (bucket in ('takes', 'avatars', 'venue-photos'));

-- Venue photos live under the place's folder, not the uploader's. They go when the venue removes
-- them, when the place goes, or when the uploader's account is deleted (uploaded_by cascades, and
-- the b08_19 trigger queues the file).
