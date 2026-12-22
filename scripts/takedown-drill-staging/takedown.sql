-- Step 3: one request takes down Drill Terrace, Drill Night and the two Drill Cafe photos.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
\set ON_ERROR_STOP on
begin;
select user_id as founder from staff_roles where role = 'founder' limit 1 \gset
select id as gone from places where name = 'Drill Terrace' and listing_status <> 'removed' order by created_at desc limit 1 \gset
select id as night from events where title = 'Drill Night' and listing_status <> 'removed' order by created_at desc limit 1 \gset
select p.id as linked from place_photos p join places l on l.id = p.place_id
 where l.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1) and p.outside_url like 'https://example.com/drill-photo-%' order by p.created_at desc limit 1 \gset
select m.id as takephoto from take_media m join takes k on k.id = m.take_id join places l on l.id = k.place_id
 where l.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1) order by m.created_at desc limit 1 \gset
insert into takedown_requests (channel, scope, targets) values ('email', 'venue', '[]') returning id as req \gset
select private.admin_takedown_targets(:'founder', :'req', jsonb_build_array(
  jsonb_build_object('table', 'places', 'id', :'gone'), jsonb_build_object('table', 'events', 'id', :'night'),
  'item:photo:' || :'linked', 'item:photo:' || :'takephoto'));
select private.admin_takedown_act(:'founder', :'req', 'hide');
select private.admin_takedown_act(:'founder', :'req', 'remove');
select private.admin_takedown_item(:'founder', :'req', 'photo', :'linked');
select private.admin_takedown_item(:'founder', :'req', 'photo', :'takephoto');
select id, state, received_at, hidden_at, due_at from takedown_requests where id = :'req';
commit;
