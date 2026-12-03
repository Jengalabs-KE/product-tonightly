-- b44v fix 1: venue photos live in `place-photos`, the bucket the deletion worker empties
-- (apps/api/src/worker/handlers.ts BUCKET_BY_TABLE), so a removed photo or a deleted account's photos
-- are really deleted. `venue-photos` is not used any more.

alter table public.venue_uploads drop constraint if exists venue_uploads_bucket_check;
alter table public.venue_uploads add constraint venue_uploads_bucket_check
  check (bucket in ('place-photos', 'venue-photos', 'venue-menus', 'venue-claims'));

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('place-photos', 'place-photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
