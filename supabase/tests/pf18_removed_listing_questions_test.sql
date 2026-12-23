-- pf18-fix3: a question that waits with a curator says so when it may be a removed listing, wherever it came from and
-- whichever came first. Made-up places and events.
begin;
select * from no_plan();
\ir _fixtures.psql

-- One removed later (P, E), one removed already (Q, F), one hidden later by an open request (H).
insert into public.places (id, name, category, location, listing_status, source_ids)
select id::uuid, name, 'food', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}'
  from (values ('00000000-0000-4000-8000-0000000019a1', 'Test Quagga Café'),
               ('00000000-0000-4000-8000-0000000019a2', 'Test Oribi Bar'),
               ('00000000-0000-4000-8000-0000000019a3', 'Test Dikdik Bar')) x (id, name);
insert into public.events (id, title, category, starts_at, venue_text, listing_status, label)
select id::uuid, title, 'nightlife', '2027-03-05 19:00+03', 'Test Hall', 'live', 'verified'
  from (values ('00000000-0000-4000-8000-0000000019e1', 'Test Quagga Night'),
               ('00000000-0000-4000-8000-0000000019e2', 'Test Oribi Night')) x (id, title);
update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000019a2';
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000019e2';

create or replace function pg_temp.ask(source text, kind text, fields jsonb, evidence jsonb default '{}', decision text default 'queued')
returns uuid language sql as $$
  insert into public.candidates (kind, fields, evidence, source_id, decision)
  select kind, fields, evidence, s.id, decision from public.sources s where s.key = source returning id
$$;
create or replace function pg_temp.notes(c uuid) returns jsonb language sql as $$
  select coalesce(evidence -> 'notes', '[]') from public.candidates where id = c $$;
create or replace function pg_temp.w() returns jsonb language sql as $$
  select '["may be a removed listing: check before publishing"]'::jsonb $$;

-- Saved after the removal.
select is(pg_temp.notes(pg_temp.ask(s, 'place', '{"name": "test  ORIBI bar"}')), pg_temp.w(), s || ': a removed place, asked after')
  from unnest(array['submissions', 'tilly_finder']) s;
select is(pg_temp.notes(pg_temp.ask(s, 'event', '{"title": "Test Oribi Night", "starts_at": "2027-03-05T16:30:00Z"}')), pg_temp.w(),
          s || ': a removed event, asked after') from unnest(array['submissions', 'tilly_finder']) s;
select is(pg_temp.notes(pg_temp.ask('tilly_finder', 'event', jsonb_build_object('title', 'Test Oribi Night', 'starts_at', v))), want, 'start ' || v)
  from (values ('2027-03-05', pg_temp.w()), ('2027-03-05T19:00', pg_temp.w()), ('Friday, 7pm', pg_temp.w()), ('', pg_temp.w()),
               ('2027-03-05T21:00:00+03:00', pg_temp.w()), ('2027-03-12T19:00:00+03:00', '[]'::jsonb), ('2027-03-12', '[]')) x (v, want);
select is(pg_temp.notes(pg_temp.ask('submissions', 'event', '{"title": "Test Oribi Night"}')), pg_temp.w(), 'no start: warned');
select is(pg_temp.notes(pg_temp.ask('submissions', 'place', '{"name": "Test Oribi Bar Two"}')), '[]', 'another name: no warning');
select is(pg_temp.notes(pg_temp.ask('submissions', 'place', '{"name": " - "}')), '[]', 'a name with no letters: no warning');
select is(pg_temp.notes(pg_temp.ask('submissions', 'event', '{"title": "Test Oribi Bar"}')), '[]', 'an event named as a removed place: no warning');
select is(pg_temp.notes(pg_temp.ask('submissions', 'place', '{"name": "Test Oribi Bar"}', '{"notes": ["new venue"]}')),
          '["new venue", "may be a removed listing: check before publishing"]', 'the other notes stay');
select is(pg_temp.notes(pg_temp.ask('submissions', 'place', '{"name": "Test Oribi Bar"}', '{}', 'rejected')), '[]', 'a decided one is left alone');

-- Waiting when the listing is removed.
create temporary table asked as
select s, d, pg_temp.ask(s, 'place', '{"name": "Test Quagga Cafe"}', '{"text": "as sent"}', d) as p,
       pg_temp.ask(s, 'event', '{"title": "Test Quagga Night", "starts_at": "2027-03-05T19:00:00+03:00"}', '{"text": "as sent"}', d) as e,
       pg_temp.ask(s, 'event', '{"title": "Test Quagga Night", "starts_at": "2027-03-12T19:00:00+03:00"}', '{"text": "as sent"}', d) as other
  from unnest(array['submissions', 'tilly_finder']) s, unnest(array['queued', 'held']) d;
insert into public.verification_queue (candidate_id, reason_codes, due_by) select c, array['user_report'], now() from asked, unnest(array[p, e]) c;
select is(pg_temp.notes(p) || pg_temp.notes(e), '[]', s || ', ' || d || ': no warning while listed') from asked;
update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000019a1';
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000019e1';
select is(pg_temp.notes(p), pg_temp.w(), s || ', ' || d || ': a place, asked before the removal') from asked;
select is(pg_temp.notes(e), pg_temp.w(), s || ', ' || d || ': an event, asked before the removal') from asked;
select is(pg_temp.notes(other), '[]', s || ', ' || d || ': another week, no warning') from asked;
select is((select count(*) from public.verification_queue q join asked a on q.candidate_id in (a.p, a.e) where q.state = 'open'), 8::bigint,
          'no question was closed');
update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000019a1';
update public.candidates set updated_at = now() where id in (select p from asked);
select is(pg_temp.notes(p), pg_temp.w(), 'the note is added once') from asked limit 1;

-- Hidden by staff: no warning. Hidden by an open request: warned at once, before any discovery run.
create temporary table hid as select pg_temp.ask('submissions', 'place', '{"name": "Test Dikdik Bar"}') as c;
update public.places set listing_status = 'hidden' where id = '00000000-0000-4000-8000-0000000019a3';
select is(pg_temp.notes(c), '[]', 'hidden by staff, no request: no warning') from hid;
update public.places set listing_status = 'live' where id = '00000000-0000-4000-8000-0000000019a3';
insert into public.takedown_requests (channel, scope, state, targets)
values ('email', 'venue', 'hidden', '[{"table": "places", "id": "00000000-0000-4000-8000-0000000019a3"}]');
update public.places set listing_status = 'hidden' where id = '00000000-0000-4000-8000-0000000019a3';
select is(pg_temp.notes(c), pg_temp.w(), 'hidden by an open request: warned') from hid;

-- The one-time pass warns about listings removed before the migration.
alter table public.candidates disable trigger b_pf18_warn;
create temporary table old as select pg_temp.ask('submissions', 'event', '{"title": "Test Oribi Night", "starts_at": "2027-03-05T16:00:00Z"}') as c;
alter table public.candidates enable trigger b_pf18_warn;
select is(pg_temp.notes(c), '[]', 'an old question, from before the migration') from old;
select ok(private.pf18_clear_removed() >= 4, 'the one-time pass runs');
select is(pg_temp.notes(c), pg_temp.w(), 'and warns about it') from old;

select * from finish();
rollback;
