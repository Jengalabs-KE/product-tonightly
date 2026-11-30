-- Final review, fix 1: what a signed-in user may write into their own profile.
-- One user's bad privacy value must never break the profile list for everyone, and a profile photo
-- can only be a file in the user's own folder.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table before_list as select pg_temp.rows('anon', 'select 1 from public.public_profiles') as n;

-- Privacy settings have a fixed shape --------------------------------------------------------------
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '{"hide_from_search":"banana"}')$$),
          '23514', 'hide_from_search must be yes or no');
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '{"takes":"my_enemies"}')$$),
          '23514', 'an audience must be everyone, friends or only_me');
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '{"visits":"friends","extra":"x"}')$$),
          '23514', 'unknown privacy keys are refused');
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '[]')$$),
          '23514', 'privacy must be an object');
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '"everyone"')$$),
          '23514', '...not a bare value');
select is(pg_temp.try('carol', $$insert into public.user_profiles (user_id, privacy) values (auth.uid(), '{"visits":"only_me","hide_from_search":true}')$$),
          'ok', 'a valid privacy setting is accepted');
select is(pg_temp.try('carol', $$update public.user_profiles set privacy = '{"hide_from_search":"banana"}' where user_id = auth.uid()$$),
          '23514', 'and cannot be changed to a bad one later');
select is(pg_temp.rows('anon', 'select 1 from public.public_profiles'), (select n - 1 from before_list),
          'the profile list still loads for signed-out visitors (Carol is now hidden)');
select is(pg_temp.try('bob', 'select * from public.public_profiles'), 'ok', '...and for signed-in users');

-- Even a bad value that is already stored (an old row, a restore) cannot break the list.
alter table public.user_profiles drop constraint user_profiles_privacy_shape;
update public.user_profiles set privacy = '{"hide_from_search":"banana"}' where user_id = pg_temp.uid('carol');
select is(pg_temp.try('anon', $$select * from public.public_profiles where handle ilike '%test%'$$), 'ok',
          'a stored bad value does not break profile search');
select is(pg_temp.rows('anon', $$select 1 from public.public_profiles where handle = 'test_carol'$$), 1::bigint,
          '...it just counts as not hidden');

-- Profile photo: only a file in the user's own folder ------------------------------------------------
select is(pg_temp.try('carol', $$update public.users set photo_path = 'venue-claims/documents/someone-elses-id.pdf' where id = auth.uid()$$),
          '23514', 'a user cannot point their photo at a file outside their own folder');
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/avatar.jpg' where id = auth.uid()$$, pg_temp.uid('bob'))),
          '23514', 'or at another user''s folder');
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/../%s/avatar.jpg' where id = auth.uid()$$,
          pg_temp.uid('carol'), pg_temp.uid('bob'))), '23514', 'or climb out of their folder');
select is(pg_temp.try('carol', $$update public.users set photo_path = 'https://example.test/a.jpg' where id = auth.uid()$$),
          '23514', 'or use an outside link');
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/avatar-1.jpg' where id = auth.uid()$$, pg_temp.uid('carol'))),
          'ok', 'a file in their own folder is accepted');
select is(pg_temp.try('carol', 'update public.users set photo_path = null where id = auth.uid()'), 'ok', 'and the photo can be removed');
-- The API may store any path (for example a photo it copied in); the user can still edit the rest.
update public.users set photo_path = 'imported/carol.jpg' where id = pg_temp.uid('carol');
select is(pg_temp.try('carol', $$update public.users set first_name = 'Test Caro' where id = auth.uid()$$), 'ok',
          'a path set by the API does not stop the user changing their name');

-- Length limits on what a user types straight into the database -------------------------------------
select is(pg_temp.try('carol', $$update public.users set first_name = repeat('x', 61) where id = auth.uid()$$), '23514',
          'a first name is at most 60 characters');
select is(pg_temp.try('carol', $$update public.user_profiles set favourite_cuisine = repeat('x', 81) where user_id = auth.uid()$$), '23514',
          'a favourite cuisine is at most 80 characters');
select is(pg_temp.try('carol', format($$insert into public.saves (user_id, place_id, folder) values (auth.uid(), %L, repeat('x', 61))$$, pg_temp.id('P1'))),
          '23514', 'a save folder name is at most 60 characters');
select is(pg_temp.try('carol', $$insert into public.notification_prefs (user_id, type) values (auth.uid(), repeat('x', 61))$$), '23514',
          'a notification type is at most 60 characters');
select is(pg_temp.try('carol', $$insert into public.user_sensitive (user_id, allergies) select auth.uid(), array_agg('a' || g) from generate_series(1, 41) g$$),
          '23514', 'a sensitive list holds at most 40 items');
select is(pg_temp.try('carol', $$insert into public.user_sensitive (user_id, allergies) values (auth.uid(), array[repeat('x', 2001)])$$),
          '23514', 'and at most 2,000 characters in all');
select is(pg_temp.try('carol', $$insert into public.user_sensitive (user_id, allergies, diet) values (auth.uid(), array['peanut'], array['halal'])$$),
          'ok', 'a normal sensitive profile is accepted');

select * from finish();
rollback;
