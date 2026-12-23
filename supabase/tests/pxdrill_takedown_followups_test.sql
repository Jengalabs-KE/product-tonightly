-- pxdrill: the follow-ups of the takedown drill (.review/pf18-c3.md). Made-up places and events.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.pid(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000020' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.eid(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000021' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.at(lng float8) returns extensions.geography language sql immutable as $$
  select extensions.st_setsrid(extensions.st_makepoint(lng, -1.28), 4326)::extensions.geography $$;
create or replace function pg_temp.ask(kind text, fields jsonb, state text default 'open') returns uuid language plpgsql as $$
declare c uuid;
begin
  insert into public.candidates (kind, fields, source_id, decision)
  select kind, fields, s.id, 'queued' from public.sources s where s.key = 'submissions' returning id into c;
  insert into public.verification_queue (candidate_id, reason_codes, due_by, state, decision, decided_at)
  values (c, array['user_report'], now(), state, case when state = 'decided' then 'publish' end, case when state = 'decided' then now() end);
  return c;
end $$;
create or replace function pg_temp.notes(c uuid) returns jsonb language sql as $$
  select coalesce(evidence -> 'notes', '[]') from public.candidates where id = c $$;
create or replace function pg_temp.w() returns jsonb language sql as $$ select '["may be a removed listing: check before publishing"]'::jsonb $$;
create or replace function pg_temp.target(t text, i uuid) returns jsonb language sql as $$ select jsonb_build_object('table', t, 'id', i::text) $$;

insert into public.places (id, name, category, location, listing_status, source_ids, age_limit)
select pg_temp.pid(n), name, 'nightlife', pg_temp.at(lng), 'live', '{}', age
  from (values (1, 'Test Okapi Bar', 36.80, null), (2, 'Test Gerenuk Bar', 36.81, null), (3, 'Test Serval Bar', 36.82, null),
               (4, 'Test Caracal Café', 36.83, 18), (5, 'Test Bongo Lounge', 36.84, null), (6, 'Test Bongo Lounge', 36.90, null),
               (7, 'Test Genet Hall', 36.85, null), (8, 'Test Aardwolf Bar', 36.86, null)) x (n, name, lng, age);
insert into public.events (id, title, category, starts_at, venue_text, listing_status, label)
values (pg_temp.eid(1), 'Test Okapi Night', 'nightlife', '2027-03-05 19:00+03', 'Test Hall', 'live', 'verified');

-- 1. A listing that joins a request later ---------------------------------------------------------------
create temporary table q as select
  pg_temp.ask('place', '{"name": "Test Gerenuk Bar"}') as added,
  pg_temp.ask('event', '{"title": "Test Okapi Night", "starts_at": "2027-03-05T19:00:00+03:00"}') as added_event,
  pg_temp.ask('place', '{"name": "Test Serval Bar"}') as staff_hid,
  pg_temp.ask('place', '{"name": "Test Serval Bar"}', 'decided') as decided;
insert into public.takedown_requests (id, channel, scope, state, targets)
values ('00000000-0000-4000-8000-000000002201', 'email', 'venue', 'received', jsonb_build_array(pg_temp.target('places', pg_temp.pid(1))));
select lives_ok($$select private.admin_takedown_act(pg_temp.uid('fran'), '00000000-0000-4000-8000-000000002201', 'hide')$$, 'the request hides its first place');
select is(pg_temp.notes(added) || pg_temp.notes(added_event), '[]', 'a place and an event not on the request: no warning') from q;
select lives_ok($$select private.admin_takedown_targets(pg_temp.uid('fran'), '00000000-0000-4000-8000-000000002201',
  jsonb_build_array(pg_temp.target('places', pg_temp.pid(1)), pg_temp.target('places', pg_temp.pid(2)), pg_temp.target('events', pg_temp.eid(1))))$$,
  'a second place and an event join it');
select is(pg_temp.notes(added), pg_temp.w(), 'the place that joined later: the waiting question is warned') from q;
select is(pg_temp.notes(added_event), pg_temp.w(), 'the event that joined later: the waiting question is warned') from q;

update public.places set listing_status = 'hidden' where id = pg_temp.pid(3);
select is(pg_temp.notes(staff_hid), '[]', 'staff hid it, no request yet: no warning') from q;
insert into public.takedown_requests (id, channel, scope, state, targets)
values ('00000000-0000-4000-8000-000000002202', 'email', 'venue', 'received', jsonb_build_array('https://example.test/x'));
update public.takedown_requests set targets = targets || jsonb_build_array(pg_temp.target('places', pg_temp.pid(3)))
 where id = '00000000-0000-4000-8000-000000002202';
select is(pg_temp.notes(staff_hid), pg_temp.w(), 'staff hid it first, then the request came: warned') from q;
-- 2 (part). A question that was decided is history: no note is added to it.
select is(pg_temp.notes(decided), '[]', 'a decided question gets no note') from q;
update public.candidates set updated_at = now() where id = (select decided from q);
select is(pg_temp.notes(decided), '[]', 'nor when it is saved again') from q;
select lives_ok($$update public.takedown_requests set targets = '["https://example.test/y", {"table": "places", "id": "not-an-id"}, {"table": "takes", "id": "1"}, 7]'
  where id = '00000000-0000-4000-8000-000000002202'$$, 'targets of any other shape are passed over');

-- 4. A start is read only when it begins with the year --------------------------------------------------
select is(private.pf18_same_night(v, '2027-03-05 19:00+03'), want, 'start ' || v)
  from (values ('05/03/2027', true), ('05/03/2027 19:00', true), ('5.3.2027', true), ('03-05-2027', true), ('tomorrow', true), ('now', true),
               ('2027-03-05', true), ('2027-03-05T19:00:00+03:00', true), ('2027-05-03', false), ('2027-03-12T19:00:00+03:00', false),
               ('2027-02-31', true)) x (v, want);
update public.events set listing_status = 'removed' where id = pg_temp.eid(1);
select is(pg_temp.notes(pg_temp.ask('event', '{"title": "Test Okapi Night", "starts_at": "05/03/2027"}')), pg_temp.w(),
          'day first with slashes: asked about, not read as another month');

-- 6. An event at a removed venue ------------------------------------------------------------------------
insert into public.events (id, title, category, starts_at, place_id, venue_text, venue_location, listing_status, label, description, organiser_name)
values
  (pg_temp.eid(10), 'Karaoke at Test Caracal Cafe', 'nightlife', '2027-03-05 19:00+03', pg_temp.pid(4), null, null, 'live', 'verified',
   'Doors at 7. TEST CARACAL CAFÉ has parking.', 'Test Caracal Café'),
  (pg_temp.eid(11), 'Test Quiz', 'nightlife', '2027-03-06 19:00+03', null, 'test caracal cafe', pg_temp.at(36.8301), 'live', 'verified', null, 'Test Quiz Club'),
  (pg_temp.eid(12), 'Test Chess', 'nightlife', '2027-03-07 19:00+03', null, 'Test Caracal Cafe Annex', null, 'live', 'verified', null, null),
  (pg_temp.eid(13), 'Test Drums', 'nightlife', '2027-03-08 19:00+03', null, 'Test Bongo Lounge', pg_temp.at(36.90), 'live', 'verified', null, null),
  (pg_temp.eid(14), 'Test Strings', 'nightlife', '2027-03-08 19:00+03', null, 'Test Bongo Lounge', null, 'live', 'verified', null, null),
  (pg_temp.eid(15), 'Test Genet Hall Gala', 'nightlife', '2027-03-09 19:00+03', pg_temp.pid(7), 'Upstairs, Test Genet Hall', null, 'live', 'verified', null, null);
create temporary table before15 as select to_jsonb(e) - 'updated_at' - 'last_seen' as j from public.events e where id = pg_temp.eid(15);
create or replace function pg_temp.says(e uuid) returns text language sql as $$
  select concat_ws(' | ', title, description, organiser_name, venue_text, (select p.name from public.places p where p.id = place_id)) from public.events where id = e $$;

update public.places set listing_status = 'removed' where id in (pg_temp.pid(4), pg_temp.pid(5));
select is(pg_temp.says(pg_temp.eid(10)), 'Karaoke at the venue | Doors at 7. the venue has parking. | Venue not listed', 'linked to the venue: its name is nowhere on the event');
select is(pg_temp.says(pg_temp.eid(11)), 'Test Quiz | Test Quiz Club | Venue not listed', 'named in words only, at the same spot: the same');
select is((select listing_status || ' ' || label from public.events where id = pg_temp.eid(10)), 'live verified', 'the event itself stays listed');
select is((select age_limit from public.events where id = pg_temp.eid(10)), 18::smallint, 'the 18+ rule of the venue stays on the event');
select ok((select venue_location is not null from public.events where id = pg_temp.eid(10)), 'and the point, so its area and its match still work');
select is(pg_temp.says(pg_temp.eid(12)), 'Test Chess | Test Caracal Cafe Annex', 'another venue name: untouched');
select is(pg_temp.says(pg_temp.eid(13)), 'Test Drums | Test Bongo Lounge', 'the open branch of the same name: untouched');
select is(pg_temp.says(pg_temp.eid(14)), 'Test Strings | Test Bongo Lounge', 'no point, and an open place has the name: untouched');
select is((select array_agg(event_id order by event_id) from public.event_venue_tags), array[pg_temp.eid(10), pg_temp.eid(11)], 'both carry the tag, and only they');

-- Written back by a source, or new.
update public.events set place_id = pg_temp.pid(4), venue_text = 'Test Caracal Café', title = 'Karaoke at Test Caracal Café, part 2' where id = pg_temp.eid(10);
select is(pg_temp.says(pg_temp.eid(10)), 'Karaoke at the venue, part 2 | Doors at 7. the venue has parking. | Venue not listed', 'a later run writes the name back: it is taken off again');
insert into public.events (id, title, category, starts_at, venue_text, listing_status, label)
values (pg_temp.eid(16), 'Test New Night', 'nightlife', '2027-03-10 19:00+03', 'TEST Caracal Café', 'live', 'verified'),
       (pg_temp.eid(17), 'Test Draft', 'nightlife', '2027-03-10 19:00+03', 'Test Caracal Café', 'candidate', 'unconfirmed');
select is(pg_temp.says(pg_temp.eid(16)), 'Test New Night | Venue not listed', 'a new event there: no name');
select ok(exists (select 1 from public.event_venue_tags where event_id = pg_temp.eid(16)), 'and the tag');
update public.events set listing_status = 'live' where id = pg_temp.eid(17);
select is(pg_temp.says(pg_temp.eid(17)), 'Test Draft | Venue not listed', 'a draft loses the name when it is published');
update public.events set place_id = pg_temp.pid(8), venue_text = null where id = pg_temp.eid(16);
select is(pg_temp.says(pg_temp.eid(16)), 'Test New Night | Test Aardwolf Bar', 'staff move it to an open venue: shown');
select ok(not exists (select 1 from public.event_venue_tags where event_id = pg_temp.eid(16)), 'and the tag goes');

-- Hidden by staff: not a takedown. Hidden by a request: as a removal, and put back when the request is rejected.
update public.places set listing_status = 'hidden' where id = pg_temp.pid(7);
select is((select to_jsonb(e) - 'updated_at' - 'last_seen' from public.events e where id = pg_temp.eid(15)), (select j from before15), 'staff hid the venue: the event is untouched');
update public.places set listing_status = 'live' where id = pg_temp.pid(7);
insert into public.takedown_requests (id, channel, scope, state, targets)
values ('00000000-0000-4000-8000-000000002203', 'email', 'venue', 'received', jsonb_build_array(pg_temp.target('places', pg_temp.pid(7))));
insert into public.answer_cache (key, result_ids, expires_at) values ('test pxdrill', array[pg_temp.eid(15)], now() + interval '1 hour');
select lives_ok($$select private.admin_takedown_act(pg_temp.uid('fran'), '00000000-0000-4000-8000-000000002203', 'hide')$$, 'a request hides the venue');
select is(pg_temp.says(pg_temp.eid(15)), 'The venue Gala | Venue not listed', 'the name goes at once');
select ok(not exists (select 1 from public.answer_cache where key = 'test pxdrill'), 'a kept answer with the event goes too');
update public.events set title = title || ' 2' where id = pg_temp.eid(15);
select lives_ok($$select private.admin_takedown_act(pg_temp.uid('fran'), '00000000-0000-4000-8000-000000002203', 'reject', 'made-up reason')$$, 'the request is rejected');
select is((select to_jsonb(e) - 'updated_at' - 'last_seen' - 'title' - 'search_text' - 'venue_location' from public.events e where id = pg_temp.eid(15)),
          (select j - 'title' - 'search_text' - 'venue_location' from before15), 'everything is as it was');
select is((select title from public.events where id = pg_temp.eid(15)), 'The venue Gala 2', 'but what staff changed since stays');
select ok(not exists (select 1 from public.event_venue_tags where event_id = pg_temp.eid(15)), 'and the tag is gone');

-- Who reads the tag.
set local role anon;
select throws_ok('select * from public.event_venue_tags', '42501', null, 'a visitor cannot read the tags');
reset role;
select pg_temp.login('carol');
select is((select count(*) from public.event_venue_tags), 0::bigint, 'a signed-in person sees none');
reset role;
select pg_temp.login('sam');
select ok((select count(*) from public.event_venue_tags) >= 2, 'a curator reads them');
select throws_ok('delete from public.event_venue_tags', '42501', null, 'and cannot change them');
select throws_ok('select private.pxdrill_tag_event(pg_temp.eid(10))', '42501', null, 'nor run the function');
reset role;

-- Venues removed before this migration: the one-time pass.
set constraints all immediate;
alter table public.places disable trigger zz_pxdrill_listing;
alter table public.events disable trigger zz_pxdrill_venue;
insert into public.events (id, title, category, starts_at, place_id, listing_status, label)
values (pg_temp.eid(18), 'Test Old Night', 'nightlife', '2027-03-10 19:00+03', pg_temp.pid(8), 'live', 'verified');
update public.places set listing_status = 'removed' where id = pg_temp.pid(8);
alter table public.places enable trigger zz_pxdrill_listing;
alter table public.events enable trigger zz_pxdrill_venue;
select is(pg_temp.says(pg_temp.eid(18)), 'Test Old Night | Test Aardwolf Bar', 'from before the migration');
select ok(private.pxdrill_tag_closed_venues() >= 1, 'the one-time pass runs');
select is(pg_temp.says(pg_temp.eid(18)), 'Test Old Night | Venue not listed', 'and takes the name off');

-- 2. Hiding many places at once is quick. Before: 500 places with 2,000 questions waiting took 4 to 9 seconds.
insert into public.places (name, category, location, listing_status, source_ids)
select 'Test Bulk Venue ' || i, 'food', pg_temp.at(36.7 + i * 0.0002), 'live', '{}' from generate_series(1, 500) i;
with c as (insert into public.candidates (kind, fields, source_id, decision)
           select 'place', jsonb_build_object('name', 'Test Bulk Question ' || i), s.id, 'queued'
             from public.sources s, generate_series(1, 2000) i where s.key = 'submissions' returning id)
insert into public.verification_queue (candidate_id, reason_codes, due_by) select id, array['user_report'], now() from c;
analyze public.candidates;
select performs_ok($$update public.places set listing_status = 'hidden' where name like 'Test Bulk Venue %'$$, 2500, '500 places are hidden in under 2.5 seconds');

select * from finish();
rollback;
