-- Step 4: what the database holds afterwards. Reads only.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
select name, listing_status from places where name like 'Drill %' order by created_at desc limit 2;
select title, listing_status from events where title = 'Drill Night' order by created_at desc limit 1;
select count(*) as cafe_photos_left from place_photos p join places l on l.id = p.place_id
 where l.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1) and p.removed_at is null;
select count(*) as take_photos_left from take_media m join takes k on k.id = m.take_id join places l on l.id = k.place_id
 where l.id = (select id from places where name = 'Drill Cafe' and listing_status = 'live' order by created_at desc limit 1);
select path, done_at, outcome from storage_deletions where queued_at > now() - interval '1 day' order by id;
select count(*) as overdue from private.overdue_promises() where kind ilike '%takedown%';
