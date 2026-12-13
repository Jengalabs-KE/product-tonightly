-- pt41: the album photo table. Service key only; who added it is exactly one of a member or a guest;
-- removing a photo or deleting its row queues the file; download my data lists a member's photos;
-- account deletion removes them. All names and photos here are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

update public.plans set status = 'happened' where id = pg_temp.id('plan');
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, state)
values ('00000000-0000-4000-8000-0000000a1b01', pg_temp.id('plan'), 'light', 'Test Guest', repeat('a', 64), 'in');

create or replace function pg_temp.p(n int) returns text language sql immutable as $$
  select pg_temp.id('plan')::text || '/' || lpad(n::text, 8, '0') || '-0000-4000-8000-000000000000.jpg' $$;

insert into public.plan_album_photos (id, plan_id, user_id, path, content_type, bytes, consent_at, ready_at) values
  ('00000000-0000-4000-8000-0000000a1a01', pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(1), 'image/jpeg', 1000, now(), now()),
  ('00000000-0000-4000-8000-0000000a1a02', pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(2), 'image/jpeg', 1000, now(), now()),
  ('00000000-0000-4000-8000-0000000a1a03', pg_temp.id('plan'), pg_temp.uid('dave'), pg_temp.p(3), 'image/jpeg', 1000, now(), now());
insert into public.plan_album_photos (id, plan_id, guest_id, path, content_type, bytes, consent_at, ready_at) values
  ('00000000-0000-4000-8000-0000000a1a04', pg_temp.id('plan'), '00000000-0000-4000-8000-0000000a1b01', pg_temp.p(4), 'image/jpeg', 1000, now(), now());

-- Row security ----------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.plan_album_photos'::regclass), 'row security is on');
select is(pg_temp.rows('bob', 'select * from public.plan_album_photos'), -1::bigint, 'a member cannot read the table directly');
select is(pg_temp.rows('anon', 'select * from public.plan_album_photos'), -1::bigint, 'a signed-out visitor cannot read it');
select is(pg_temp.try('bob', format($$insert into public.plan_album_photos (plan_id, user_id, path, content_type, bytes, consent_at)
  values (%L, %L, %L, 'image/jpeg', 10, now())$$, pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(9))), '42501',
  'a member cannot write to it directly');

-- Shape -----------------------------------------------------------------------------------------
select throws_ok(format($$insert into public.plan_album_photos (plan_id, user_id, guest_id, path, content_type, bytes, consent_at)
  values (%L, %L, '00000000-0000-4000-8000-0000000a1b01', %L, 'image/jpeg', 10, now())$$, pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(10)),
  '23514', null, 'a photo is added by a member or a guest, not both');
select throws_ok(format($$insert into public.plan_album_photos (plan_id, user_id, path, content_type, bytes, consent_at)
  values (%L, %L, %L, 'image/gif', 10, now())$$, pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(11)),
  '23514', null, 'only jpg, png and webp');
select throws_ok(format($$insert into public.plan_album_photos (plan_id, user_id, path, content_type, bytes)
  values (%L, %L, %L, 'image/jpeg', 10)$$, pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.p(12)),
  '23502', null, 'the consent time is required');

-- Removing a photo queues its file ----------------------------------------------------------------
update public.plan_album_photos set removed_at = now(), path = null where id = '00000000-0000-4000-8000-0000000a1a02';
select is((select count(*)::int from public.storage_deletions where path = pg_temp.p(2) and from_table = 'plan_album_photos'), 1,
  'a removed photo''s file is queued for deletion');
select is((select count(*)::int from private.storage_deletions_due(500) d where d.path = pg_temp.p(1)), 0,
  'a photo still in the album is never handed to the deletion job');

-- Download my data ---------------------------------------------------------------------------------
create temp table export as select private.export_user_data(pg_temp.uid('bob')) as doc;
select ok((select doc -> 'tables' ? 'plan_album_photos.user_id' from export), 'download my data has the album photos');
select is((select jsonb_array_length(doc -> 'tables' -> 'plan_album_photos.user_id') from export), 2, 'both of bob''s rows, the removed one too');
select ok(not (select doc::text like '%' || pg_temp.p(3) || '%' from export), 'but not dave''s photo');

-- A removed guest's photos go, and their files are queued ------------------------------------------
delete from public.plan_guests where id = '00000000-0000-4000-8000-0000000a1b01';
select is((select count(*)::int from public.plan_album_photos where id = '00000000-0000-4000-8000-0000000a1a04'), 0, 'a removed guest''s photo goes');
select is((select count(*)::int from public.storage_deletions where path = pg_temp.p(4)), 1, 'and its file is queued');

-- Account deletion removes that person's photos, and queues the files --------------------------------
select lives_ok(format('select private.delete_account(%L)', pg_temp.uid('bob')), 'bob''s account is deleted');
select is((select count(*)::int from public.plan_album_photos where user_id is null and guest_id is null), 0, 'no orphan rows');
select is((select count(*)::int from public.plan_album_photos where id in ('00000000-0000-4000-8000-0000000a1a01', '00000000-0000-4000-8000-0000000a1a02')), 0,
  'bob''s photos are gone');
select is((select count(*)::int from public.storage_deletions where path = pg_temp.p(1)), 1, 'and their files are queued');
select is((select count(*)::int from public.plan_album_photos where id = '00000000-0000-4000-8000-0000000a1a03'), 1, 'dave''s photo stays');

select * from finish();
rollback;
