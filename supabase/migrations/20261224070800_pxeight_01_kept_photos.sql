-- pxeight: Takes kept after their author's account is deleted. Their photos stay, under a new,
-- random name each. And the apps read only the columns of a Take and its photos that they show.

-- 1. A new name --------------------------------------------------------------------------------------------------
-- The row gets it at once. The worker then moves the file (apps/api, modules/takes/kept-photos.ts).
alter table public.take_media add column move_from text;
comment on column public.take_media.move_from is
  'Where the file still is, until the worker moved it to storage_path. Set when the author''s account goes and the Take stays. Service key only.';
create index take_media_move_from_idx on public.take_media (move_from) where move_from is not null;

create function private.rename_photos(p_takes uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.take_media
     set move_from = coalesce(move_from, storage_path),
         storage_path = gen_random_uuid() || '/' || gen_random_uuid() || coalesce(lower(substring(storage_path from '\.(?:jpe?g|png|webp)$')), '')
   where take_id = any (p_takes)
$$;

-- On the Take itself, so it holds whichever way the account goes. The old name is queued for deletion by
-- take_media_storage_delete (b08_19), as for any other change of name.
create function private.photos_of_left_takes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.rename_photos(array[new.id]);
  return null;
end $$;
create trigger takes_photos_of_left after update of author_id on public.takes
  for each row when (new.author_id is null and old.author_id is not null) execute function private.photos_of_left_takes();

-- Takes kept before today.
select private.rename_photos(array(select id from public.takes where author_id is null));

-- 2. The old file waits for the move --------------------------------------------------------------------------------
-- As built in pf37a_01, with the line marked here added.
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
                where d.done_at is null and (d.not_before is null or d.not_before <= now())   -- pf37a
                  and not exists (select 1 from public.take_media m where m.move_from = d.path)   -- pxeight
                order by d.id limit greatest(max_rows, 0);
end $$;

-- 3. What the apps may read ----------------------------------------------------------------------------------------
-- As b08_21 did for places: read rights by column. A new column on these two tables is not readable by the apps
-- until its migration grants it. The API sends the author their own photo's path.
do $$
declare
  t record;
  cols text;
begin
  for t in select * from (values ('take_media', array['storage_path', 'move_from']),
                                 ('takes', array['plan_id', 'verification_evidence', 'visited_on'])) v(tbl, hidden) loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols
      from pg_attribute a
     where a.attrelid = ('public.' || t.tbl)::regclass and a.attnum > 0 and not a.attisdropped and a.attname <> all (t.hidden);
    execute format('revoke select on public.%I from anon, authenticated', t.tbl);
    execute format('grant select (%s) on public.%I to anon, authenticated', cols, t.tbl);
  end loop;
end $$;

revoke execute on function private.rename_photos(uuid[]), private.photos_of_left_takes() from public, anon, authenticated;
