-- pf18-fix2: a Take about a place or event that is not listed is read only by its author and by staff, also straight
-- from the tables. Made-up people and places.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.events (id, title, category, starts_at, venue_text, listing_status, label)
values ('00000000-0000-4000-8000-0000000018e1', 'Test Night', 'nightlife', now() + interval '2 days', 'Test Grill', 'live', 'verified');
insert into public.takes (id, event_id, author_id, overall, body, status)
values ('00000000-0000-4000-8000-0000000018f1', '00000000-0000-4000-8000-0000000018e1', pg_temp.uid('alice'), 4, 'Test event take', 'live');
insert into public.take_media (take_id, storage_path)
select id, 'test/' || id || '.jpg' from public.takes where status = 'live';
insert into public.take_comments (take_id, author_id, body)
select id, pg_temp.uid('bob'), 'Test comment' from public.takes where status = 'live';
insert into public.take_reactions (take_id, user_id, kind)
select id, pg_temp.uid('bob'), 'helpful' from public.takes where status = 'live';
insert into public.venue_replies (take_id, place_id, body)
select id, pg_temp.id('P1'), 'Test reply' from public.takes where status = 'live';

-- "takes media comments reactions replies" that `who` reads for the live Take of the place, then of the event.
create or replace function pg_temp.sees(who text) returns text language sql as $$
  select string_agg(array_to_string(array[
           pg_temp.rows(who, format('select 1 from public.takes where id = %L', t)),
           pg_temp.rows(who, format('select 1 from public.take_media where take_id = %L', t)),
           pg_temp.rows(who, format('select 1 from public.take_comments where take_id = %L', t)),
           pg_temp.rows(who, format('select 1 from public.take_reactions where take_id = %L', t)),
           pg_temp.rows(who, format('select 1 from public.venue_replies where take_id = %L', t))], ' '), ' / ' order by n)
    from (values (1, pg_temp.id('take_live')), (2, '00000000-0000-4000-8000-0000000018f1'::uuid)) x (n, t)
$$;

select is(pg_temp.sees('carol'), '1 1 1 1 1 / 1 1 1 1 1', 'both listed: another person reads the Takes and what hangs off them');
select is(pg_temp.sees('anon'), '1 1 1 -1 1 / 1 1 1 -1 1', 'and so does a visitor (reactions need an account)');

update public.places set listing_status = 'hidden' where id = pg_temp.id('P1');
update public.events set listing_status = 'hidden' where id = '00000000-0000-4000-8000-0000000018e1';
select is(pg_temp.sees('carol'), '0 0 0 0 0 / 0 0 0 0 0', 'hidden: another person reads nothing');

update public.places set listing_status = 'removed' where id = pg_temp.id('P1');
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000018e1';
select is(pg_temp.sees('carol'), '0 0 0 0 0 / 0 0 0 0 0', 'removed: another person reads nothing');
select is(pg_temp.sees('anon'), '0 0 0 -1 0 / 0 0 0 -1 0', 'nor does a visitor');
select is(pg_temp.sees('bob'), '0 0 1 0 0 / 0 0 1 0 0', 'someone who commented keeps only their own comment');
select is(pg_temp.sees('alice'), '1 1 1 1 1 / 1 1 1 1 1', 'the author keeps their own');
select is(pg_temp.sees('mo'), '1 1 1 1 1 / 1 1 1 1 1', 'and a moderator still reads them');
select is(pg_temp.rows('sam', 'select 1 from public.takes'), 0::bigint, 'a curator has no part in Takes, as before');

-- A place merged into another keeps its Takes while the kept place is live.
insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-0000000018a1', 'Test Kept', 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}'),
  ('00000000-0000-4000-8000-0000000018a2', 'Test Copy', 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}');
insert into public.takes (id, place_id, author_id, overall, body, status)
values ('00000000-0000-4000-8000-0000000018f2', '00000000-0000-4000-8000-0000000018a2', pg_temp.uid('alice'), 4, 'Test copy take', 'live');
update public.places set listing_status = 'hidden' where id = '00000000-0000-4000-8000-0000000018a2';
create or replace function pg_temp.copy_take() returns bigint language sql as $$
  select pg_temp.rows('carol', $q$select 1 from public.takes where id = '00000000-0000-4000-8000-0000000018f2'$q$) $$;
select is(pg_temp.copy_take(), 0::bigint, 'hidden by staff, not merged: not read');
insert into public.merges (id, kind, kept_id, merged_id) values
  ('00000000-0000-4000-8000-0000000018b1', 'place', '00000000-0000-4000-8000-0000000018a1', '00000000-0000-4000-8000-0000000018a2');
select is(pg_temp.copy_take(), 1::bigint, 'merged into a live place: read');
update public.places set listing_status = 'hidden' where id = '00000000-0000-4000-8000-0000000018a1';
select is(pg_temp.copy_take(), 0::bigint, 'the kept place is hidden or held: not read');
update public.places set listing_status = 'live' where id = '00000000-0000-4000-8000-0000000018a1';
update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000018a2';
select is(pg_temp.copy_take(), 0::bigint, 'the merged record itself is removed: not read');

select * from finish();
rollback;
