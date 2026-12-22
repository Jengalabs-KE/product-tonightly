-- pf23: a saved thing to do. Each person reads and changes only their own, a save points at exactly
-- one thing, and it goes with the account. Made-up people and things only.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.activities (id, city_id, area_id, title, kind, point, listing_status)
select '00000000-0000-4000-8000-000000000f23', a.city_id, a.id, 'Made-up pottery class', 'classes_and_making',
       extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography, 'live'
  from public.areas a order by a.id limit 1;

-- Alice saves it as herself (the policy, not the service key).
select is(pg_temp.try('alice', format('insert into public.saves (user_id, activity_id) values (%L, %L)',
          pg_temp.uid('alice'), '00000000-0000-4000-8000-000000000f23')), 'ok', 'a member saves a thing to do');
select is(pg_temp.rows('alice', 'select 1 from public.saves where activity_id is not null'), 1::bigint, 'the owner reads it');

-- Two people: Bob sees, changes and removes nothing of Alice's, and cannot write in her name.
select is(pg_temp.rows('bob', 'select 1 from public.saves where activity_id is not null'), 0::bigint, 'another member cannot read it');
select is(pg_temp.rows('anon', 'select 1 from public.saves'), -1::bigint, 'signed out: refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, activity_id) values (%L, %L)',
          pg_temp.uid('alice'), '00000000-0000-4000-8000-000000000f23')), '42501', 'nobody saves in another person''s name');
select is(pg_temp.try('bob', 'update public.saves set folder = ''Taken'' where activity_id is not null'), 'ok', 'Bob''s update runs, on no row of hers');
select is(pg_temp.try('bob', 'delete from public.saves where activity_id is not null'), 'ok', 'and so does his delete');
select is((select folder from public.saves where user_id = pg_temp.uid('alice') and activity_id is not null), null::text, 'another member cannot change it');
select is((select count(*) from public.saves where user_id = pg_temp.uid('alice') and activity_id is not null), 1::bigint, 'another member cannot remove it');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, activity_id) values (%L, %L)',
          pg_temp.uid('bob'), '00000000-0000-4000-8000-000000000f23')), 'ok', 'Bob saves the same thing for himself');
select is(pg_temp.rows('bob', 'select 1 from public.saves where activity_id is not null'), 1::bigint, 'and reads only his own');

-- Once each, one target each, and only a thing that exists.
select is(pg_temp.try('alice', format('insert into public.saves (user_id, activity_id) values (%L, %L)',
          pg_temp.uid('alice'), '00000000-0000-4000-8000-000000000f23')), '23505', 'saved once');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, activity_id, place_id) values (%L, %L, %L)',
          pg_temp.uid('carol'), '00000000-0000-4000-8000-000000000f23', pg_temp.id('P1'))), '23514', 'one target only');
select is(pg_temp.try('carol', format('insert into public.saves (user_id) values (%L)', pg_temp.uid('carol'))), '23514', 'and at least one');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, activity_id, source_link) values (%L, %L, %L)',
          pg_temp.uid('carol'), '00000000-0000-4000-8000-000000000f23', 'https://tiktok.com/a')), '23514', 'a link goes with a place only');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, activity_id) values (%L, %L)',
          pg_temp.uid('carol'), '00000000-0000-4000-8000-000000000f24')), '23503', 'no such thing to do');

-- Deleting the account deletes the saves; the other person's stays.
select private.delete_account(pg_temp.uid('alice'), false);
select is((select count(*) from public.saves where activity_id is not null and user_id = pg_temp.uid('alice')), 0::bigint, 'deleting the account deletes the save');
select is((select count(*) from public.saves where activity_id is not null), 1::bigint, 'Bob keeps his');

select * from finish();
rollback;
