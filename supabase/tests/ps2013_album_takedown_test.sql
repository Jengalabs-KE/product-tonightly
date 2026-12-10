-- ps2013lf fix1: a takedown request that names an album photo (pt41) and an item (a Take).
-- Needs pt41's album table, so it runs on a database that has both pt41 and ps2013 (the merge with main).
-- Made-up place, Take and photo only.
--   R1: photo + Take. Remove, then the Take: the request stays open while the photo is still up.
--   R2: photo + Take. The Take first, then remove: the request closes only after the photo is gone.
begin;
select * from no_plan();
\ir _fixtures.psql

update public.plans set status = 'happened' where id = pg_temp.id('plan');
create or replace function pg_temp.ph(n int) returns text language sql immutable as $$
  select pg_temp.id('plan')::text || '/' || lpad(n::text, 8, '0') || '-0000-4000-8000-000000000000.jpg' $$;
insert into public.plan_album_photos (id, plan_id, user_id, path, content_type, bytes, consent_at, ready_at) values
  ('00000000-0000-4000-8000-00000f2013a1', pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.ph(1), 'image/jpeg', 1000, now(), now()),
  ('00000000-0000-4000-8000-00000f2013a2', pg_temp.id('plan'), pg_temp.uid('bob'), pg_temp.ph(2), 'image/jpeg', 1000, now(), now());

select set_config('tonightly.recompute', 'on', true);
insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-00000f2013c1', 'Album Drill Cafe', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.796, -1.296), 4326)::extensions.geography, 'live', '{}');
select set_config('tonightly.recompute', 'off', true);
insert into public.takes (id, place_id, author_id, overall, body, status) values
  ('00000000-0000-4000-8000-00000f2013d1', '00000000-0000-4000-8000-00000f2013c1', pg_temp.uid('alice'), 2.0, 'Album drill Take one', 'live'),
  ('00000000-0000-4000-8000-00000f2013d2', '00000000-0000-4000-8000-00000f2013c1', pg_temp.uid('alice'), 2.0, 'Album drill Take two', 'live');

insert into public.takedown_requests (id, channel, scope, targets, received_at, legal_notice) values
  ('00000000-0000-4000-8000-00000f2014e1', 'email', 'item', '[]', clock_timestamp(), false),
  ('00000000-0000-4000-8000-00000f2014e2', 'email', 'item', '[]', clock_timestamp(), false);
select private.admin_takedown_targets(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e1',
  jsonb_build_array(jsonb_build_object('table', 'plan_album_photos', 'id', '00000000-0000-4000-8000-00000f2013a1'),
                    'item:take:00000000-0000-4000-8000-00000f2013d1'));
select private.admin_takedown_targets(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e2',
  jsonb_build_array(jsonb_build_object('table', 'plan_album_photos', 'id', '00000000-0000-4000-8000-00000f2013a2'),
                    'item:take:00000000-0000-4000-8000-00000f2013d2'));

-- R1: remove takes the photo down; the Take is still named, so the request stays open.
select private.admin_takedown_act(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e1', 'remove', 'photo owner asked');
select ok((select removed_at is not null from public.plan_album_photos where id = '00000000-0000-4000-8000-00000f2013a1'),
          'R1: remove takes the album photo down');
select is((select state from public.takedown_requests where id = '00000000-0000-4000-8000-00000f2014e1'), 'hidden',
          'R1: the request stays open while the Take is named');
select private.admin_takedown_item(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e1', 'take',
  '00000000-0000-4000-8000-00000f2013d1', 'the Take as well');
select is((select state from public.takedown_requests where id = '00000000-0000-4000-8000-00000f2014e1'), 'removed',
          'R1: closes once the photo and the Take are both gone');

-- R2: the Take first. The photo is still up, so the request must not close as removed.
select private.admin_takedown_item(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e2', 'take',
  '00000000-0000-4000-8000-00000f2013d2', 'the Take first');
select ok((select removed_at is null from public.plan_album_photos where id = '00000000-0000-4000-8000-00000f2013a2'),
          'R2: the photo is still up after the item action');
select isnt((select state from public.takedown_requests where id = '00000000-0000-4000-8000-00000f2014e2'), 'removed',
            'R2: the request stays open while the named album photo is still up');
select ok(exists (select 1 from public.takedown_requests where id = '00000000-0000-4000-8000-00000f2014e2'
                    and state in ('received', 'hidden', 'escalated') and due_at is not null),
          'R2: it still counts for the 24-hour alert');
select private.admin_takedown_act(pg_temp.uid('sam'), '00000000-0000-4000-8000-00000f2014e2', 'remove', 'photo owner asked');
select ok((select removed_at is not null from public.plan_album_photos where id = '00000000-0000-4000-8000-00000f2013a2'),
          'R2: remove takes the photo down');
select is((select state from public.takedown_requests where id = '00000000-0000-4000-8000-00000f2014e2'), 'removed',
          'R2: the request closes once the photo is gone');

select * from finish();
rollback;
