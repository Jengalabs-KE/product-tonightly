-- pxeight: after an account is deleted with "keep my Takes", the photos on a kept Take stay under names of their own.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.g(n text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
create function pg_temp.up(who text, n text) returns text language sql immutable as $$ select pg_temp.uid(who) || '/' || pg_temp.g(n) || '.jpg' $$;
create function pg_temp.due(p text) returns int language sql as $$ select count(*)::int from private.storage_deletions_due(1000) d where d.path = p $$;

insert into public.take_media (id, take_id, storage_path, dish_tag) values
  (pg_temp.g('901'), pg_temp.id('take_live'), pg_temp.up('alice', '801'), 'Pilau'),
  (pg_temp.g('902'), pg_temp.id('take_live'), pg_temp.up('alice', '802'), null),
  (pg_temp.g('903'), pg_temp.id('take_live'), pg_temp.uid('alice') || '/odd-name', null);
insert into public.takes (id, place_id, author_id, overall) select pg_temp.g('f31'), place_id, pg_temp.uid('carol'), 4 from public.takes where id = pg_temp.id('take_live');
insert into public.take_media (id, take_id, storage_path) values (pg_temp.g('904'), pg_temp.g('f31'), pg_temp.up('carol', '804'));
create temp table gone as select private.delete_account(pg_temp.uid('alice'), true) as r;

select is((select count(*)::int from public.take_media where take_id = pg_temp.id('take_live')), 3, 'keep my Takes: the photos stay on the Take');
select is((select dish_tag from public.take_media where id = pg_temp.g('901')), 'Pilau', '...with their dish');
select is((select count(*)::int from public.take_media where storage_path like '%' || pg_temp.uid('alice') || '%'), 0, 'no photo is named after the account');
select is((select count(distinct split_part(storage_path, '/', 1))::int from public.take_media where take_id = pg_temp.id('take_live')), 3,
          'each has a folder of its own');
select ok((select storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' from public.take_media where id = pg_temp.g('901')), 'the new name keeps the kind of picture');
select ok((select storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$' from public.take_media where id = pg_temp.g('903')), '...also from an odd old name');
select is((select storage_path from public.take_media where id = pg_temp.g('904')), pg_temp.up('carol', '804'), 'other people''s photos do not move');

-- The file is moved by the worker. Until then the old one is not handed out for deletion.
select is((select move_from from public.take_media where id = pg_temp.g('901')), pg_temp.up('alice', '801'), 'the worker knows where the file still is');
select is(pg_temp.due(pg_temp.up('alice', '801')), 0, 'the old file waits until it was copied');
update public.take_media set move_from = null where id = pg_temp.g('901');
select is(pg_temp.due(pg_temp.up('alice', '801')), 1, '...and goes right after');
select is(pg_temp.due(pg_temp.up('alice', '802')), 0, 'one that was not copied yet still waits');
delete from public.take_media where id = pg_temp.g('902');
select is(pg_temp.due(pg_temp.up('alice', '802')), 1, 'a photo taken away before it moved: the old file goes');

-- An account row removed in any other way.
delete from public.users where id = pg_temp.uid('carol');
select is((select count(*)::int from public.take_media where storage_path like '%' || pg_temp.uid('carol') || '%'), 0, 'the same when the account goes another way');

-- What the apps may read of it.
select is(pg_temp.try(who, 'select storage_path from public.take_media'), '42501', who || ' reads no storage path')
  from unnest(array['anon', 'bob']) who;
select is(pg_temp.try(who, 'select move_from from public.take_media'), '42501', who || ' reads no move_from') from unnest(array['anon', 'bob']) who;
select is(pg_temp.try('anon', 'select id, take_id, dish_tag, place_copy_path, share_consent from public.take_media'), 'ok', 'the rest of a public photo is readable');
select is(pg_temp.try(who, format('select %I from public.takes', col)), '42501', format('%s reads no %s of a Take', who, col))
  from unnest(array['anon', 'bob']) who, unnest(array['plan_id', 'verification_evidence', 'visited_on']) col;
select is(pg_temp.try('anon', 'select id, place_id, event_id, author_id, former_user, overall, body, verification_level, created_at from public.takes'), 'ok', 'the public parts of a Take are readable');

select * from finish();
rollback;
