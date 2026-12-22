-- Step 4: what the database holds afterwards. Reads only.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
\if :{?terrace}
\else
  \warn 'Give the IDs that seed.sql printed: -v terrace=... -v cafe=... -v night=...'
  do $$ begin raise exception 'the seeded IDs are missing'; end $$;
\endif
select name, listing_status from places where id in (:'terrace', :'cafe') order by name desc;
select title, listing_status from events where id = :'night';
select count(*) as cafe_photos_left from place_photos where place_id = :'cafe' and removed_at is null;
select count(*) as take_photos_left from take_media m join takes k on k.id = m.take_id where k.place_id = :'cafe';
select path, done_at, outcome from storage_deletions where queued_at > now() - interval '1 day' order by id;
select count(*) as overdue from private.overdue_promises() where kind ilike '%takedown%';
