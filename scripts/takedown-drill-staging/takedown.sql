-- Step 3: one request takes down Drill Terrace, Drill Night and the two Drill Cafe photos.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only. It stops, with nothing changed, unless the
-- three IDs are the ones seed.sql made.
\set ON_ERROR_STOP on
-- Never on a real database: its name must say staging, test or drill.
select current_database() ~ '(staging|test|drill)' as safe_db \gset
\if :safe_db
\else
  \warn 'REFUSED: the name of this database does not say staging, test or drill. Nothing was done.'
  do $$ begin raise exception 'refused: not a staging, test or drill database'; end $$;
\endif
\if :{?terrace}
\else
  \warn 'Give the IDs that seed.sql printed: -v terrace=... -v cafe=... -v night=...'
  do $$ begin raise exception 'the seeded IDs are missing'; end $$;
\endif
begin;
select user_id as founder from staff_roles where role = 'founder' limit 1 \gset
select id as gone from places where id = :'terrace' and name = 'Drill Terrace (demo)' and listing_status = 'live' \gset
select id as open_cafe from places where id = :'cafe' and name = 'Drill Cafe (demo)' and listing_status = 'live' \gset
select id as gone_night from events where id = :'night' and title = 'Drill Night (demo)' and listing_status = 'live' \gset
select id as linked from place_photos where place_id = :'open_cafe' and outside_url like 'https://example.com/drill-photo-%' limit 1 \gset
select m.id as takephoto from take_media m join takes k on k.id = m.take_id where k.place_id = :'open_cafe' order by m.created_at desc limit 1 \gset
insert into takedown_requests (channel, scope, targets) values ('email', 'venue', '[]') returning id as req \gset
select private.admin_takedown_targets(:'founder', :'req', jsonb_build_array(
  jsonb_build_object('table', 'places', 'id', :'gone'), jsonb_build_object('table', 'events', 'id', :'gone_night'),
  'item:photo:' || :'linked', 'item:photo:' || :'takephoto'));
select private.admin_takedown_act(:'founder', :'req', 'hide');
select private.admin_takedown_act(:'founder', :'req', 'remove', 'made-up drill: removal asked for');
select private.admin_takedown_item(:'founder', :'req', 'photo', :'linked');
select private.admin_takedown_item(:'founder', :'req', 'photo', :'takephoto');
select id, state, received_at, hidden_at, due_at from takedown_requests where id = :'req';
commit;
