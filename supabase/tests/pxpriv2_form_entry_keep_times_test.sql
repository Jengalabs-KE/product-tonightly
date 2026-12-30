-- pxpriv2: every kind of form entry the website stores goes when its privacy page says so, not before.
-- Two runs at once are in supabase/scripts/concurrency-check.sh (pgTAP runs in one session).
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Nairobi')::date $$;
create or replace function pg_temp.sweep() returns jsonb language sql as $$ select private.retention_sweep() $$;
-- Which of the entries named n are still there.
create temp table names (n text primary key, id uuid not null default gen_random_uuid());

-- Every kind has its keep time ------------------------------------------------------------------------
-- The site posts with the public key, so a table that key may write to is a kind of form entry. Each needs a step
-- of the nightly clean-up that ends the row, under the table's name, and one that ends the contact if it holds one.
create or replace function pg_temp.kinds_without_keep_time() returns text language plpgsql as $$
declare rep jsonb := private.retention_sweep(); missing text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
    from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
     and has_any_column_privilege('anon', c.oid, 'INSERT')
     and (not rep ? c.relname
          or c.relname <> 'waitlist' and not rep ? (c.relname || '.contact')
             and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname like '%contact%' and a.attnum > 0 and not a.attisdropped));
  return missing;
end $$;
select is((select string_agg(c.relname, ', ' order by c.relname) from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and has_any_column_privilege('anon', c.oid, 'INSERT')),
          'event_submissions, takedown_requests, venue_claims, waitlist',
          'the kinds of form entry are these four; a new one needs a keep time and before-and-after tests here');
select is(pg_temp.kinds_without_keep_time(), null, 'each kind of form entry has a step in the nightly clean-up');
create table public.made_up_form (id int, contact_enc bytea);
grant insert on public.made_up_form to anon;
select is(pg_temp.kinds_without_keep_time(), 'made_up_form', 'a new kind with no keep time is noticed');
drop table public.made_up_form;

-- Rights and the step itself --------------------------------------------------------------------------
select is((select count(*)::int from unnest(array['public', 'anon', 'authenticated', 'service_role']) r
            where has_function_privilege(r, 'private.event_entries_over()', 'EXECUTE')), 0, 'only the clean-up itself may ask which entries are over');
select ok(has_function_privilege('service_role', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE'), 'the worker runs the clean-up and nobody else may');

-- Events ------------------------------------------------------------------------------------------------
alter table public.event_submissions disable trigger event_date_on_insert;
create or replace function pg_temp.entry(n text, p_status text, p_day date, p_event uuid default null,
                                         p_sent interval default interval '2 months', p_contact interval default interval '1 month') returns void
language plpgsql as $$
declare i uuid := gen_random_uuid();
begin
  insert into names values (n, i);
  insert into public.event_submissions (id, channel, status, event_id, event_name, organiser, starts_on, venue_name, area, category, price, details,
                                        contact, contact_type, has_rights, consent_version, created_at, updated_at)
  values (i, 'site', p_status, p_event, 'Made-up night', 'Made-up organiser', p_day, 'Test Grill', 'Westlands', 'nightlife', 'Free', 'Made-up words',
          n || '@example.test', 'email', true, 'v1', now() - p_sent, now() - p_contact);
end $$;
create or replace function pg_temp.event(p_listing text, p_day date) returns uuid language sql as $$
  insert into public.events (title, category, venue_text, starts_at, listing_status)
  values ('Made-up night', 'nightlife', 'Test Grill', (p_day + time '20:00') at time zone 'Africa/Nairobi', p_listing) returning id
$$;
create or replace function pg_temp.venue(p_name text) returns uuid language sql as $$
  insert into public.places (name, category, location)
  values (p_name, 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography) returning id
$$;
-- 'whole', 'emptied' (details gone, contact kept), or 'gone'.
create or replace function pg_temp.state(p_n text) returns text language sql as $$
  select coalesce((select case when s.details is null and s.price is null and s.event_name = '[removed]' and s.organiser = '[removed]'
                                    and s.venue_name = '[removed]' and s.area = '[removed]' then 'emptied' else 'whole' end
                     from public.event_submissions s join names x on x.id = s.id where x.n = p_n), 'gone')
$$;

create temp table ev as select
  pg_temp.event('live', pg_temp.today() + 9) as live_next, pg_temp.event('live', pg_temp.today() - 9) as live_past,
  pg_temp.event('live', pg_temp.today() + 9) as removed_next, pg_temp.event('removed', pg_temp.today() + 9) as removed_long_ago,
  pg_temp.event('hidden', pg_temp.today() + 9) as hidden_next,
  pg_temp.event('hidden', pg_temp.today()) as hidden_today, pg_temp.event('hidden', pg_temp.today() - 1) as hidden_past,
  pg_temp.event('live', pg_temp.today() - 9) as kept, pg_temp.event('hidden', pg_temp.today() - 9) as merged,
  pg_temp.event('live', pg_temp.today() + 9) as kept_gone, pg_temp.event('hidden', pg_temp.today() + 9) as merged_gone,
  pg_temp.event('hidden', pg_temp.today() - 9) as asked, pg_temp.event('hidden', pg_temp.today() - 9) as asked_link,
  pg_temp.event('hidden', pg_temp.today() - 9) as asked_done,
  pg_temp.event('hidden', pg_temp.today() - 9) as nights_today, pg_temp.event('hidden', pg_temp.today() - 9) as nights_past,
  pg_temp.event('hidden', pg_temp.today() + 9) as kept_hidden, pg_temp.event('hidden', pg_temp.today() + 9) as merged_removed,
  pg_temp.event('hidden', pg_temp.today() - 9) as venue_asked, pg_temp.event('hidden', pg_temp.today() - 9) as venue_asked_link,
  pg_temp.event('hidden', pg_temp.today() - 9) as venue_asked_merged, pg_temp.event('hidden', pg_temp.today() - 9) as venue_asked_done;
insert into public.merges (kind, kept_id, merged_id) select 'event', kept, merged from ev union all select 'event', kept_gone, merged_gone from ev
  union all select 'event', kept_hidden, merged_removed from ev;
-- More nights of one listing are stored on their own.
insert into public.event_sessions (event_id, starts_at)
select e, (d + time '20:00') at time zone 'Africa/Nairobi' from ev, lateral (values
  (nights_today, pg_temp.today() - 2), (nights_today, pg_temp.today()), (nights_past, pg_temp.today() - 2), (nights_past, pg_temp.today() - 1)) n(e, d);
-- Five made-up venues; the fifth is the one the third was merged into.
create temp table venue as select n, pg_temp.venue('Made-up venue ' || n) as id from generate_series(1, 5) n;
update public.events e set place_id = v.id from ev, venue v
 where e.id = case v.n when 1 then venue_asked when 2 then venue_asked_link when 3 then venue_asked_merged when 4 then venue_asked_done end;
insert into public.merges (kind, kept_id, merged_id) select 'place', (select id from venue where n = 5), (select id from venue where n = 3);

select pg_temp.entry('listed', 'accepted', pg_temp.today() + 9, live_next) from ev;
select pg_temp.entry('listed, night over', 'accepted', pg_temp.today() - 9, live_past, interval '5 years', interval '11 months') from ev;
select pg_temp.entry('listing removed', 'accepted', pg_temp.today() + 9, removed_next) from ev;
select pg_temp.entry('listing removed, long silent', 'accepted', pg_temp.today() + 9, removed_long_ago, interval '14 months', interval '13 months') from ev;
select pg_temp.entry('hidden, still to come', 'accepted', pg_temp.today() + 9, hidden_next) from ev;
select pg_temp.entry('hidden, today', 'accepted', pg_temp.today(), hidden_today) from ev;
select pg_temp.entry('hidden, yesterday', 'accepted', pg_temp.today() - 1, hidden_past) from ev;
select pg_temp.entry('hidden, moved later', 'accepted', pg_temp.today() - 30, hidden_next) from ev;
select pg_temp.entry('merged', 'accepted', pg_temp.today() - 9, merged) from ev;
select pg_temp.entry('merged, kept one removed', 'accepted', pg_temp.today() + 9, merged_gone) from ev;
select pg_temp.entry('no link, still to come', 'accepted', pg_temp.today() + 1);
select pg_temp.entry('no link, yesterday', 'accepted', pg_temp.today() - 1);
select pg_temp.entry('request open', 'accepted', pg_temp.today() - 9, asked) from ev;
select pg_temp.entry('request open, link only', 'accepted', pg_temp.today() - 9, asked_link) from ev;
select pg_temp.entry('request closed', 'accepted', pg_temp.today() - 9, asked_done) from ev;
select pg_temp.entry('listed, contact 1 minute short', 'accepted', pg_temp.today() + 9, live_next, interval '2 years', interval '12 months' - interval '1 minute') from ev;
select pg_temp.entry('listed, contact 1 minute over', 'accepted', pg_temp.today() + 9, live_next, interval '2 years', interval '12 months' + interval '1 minute') from ev;
select pg_temp.entry('hidden, a later night today', 'accepted', pg_temp.today() - 9, nights_today) from ev;
select pg_temp.entry('hidden, later nights past', 'accepted', pg_temp.today() - 9, nights_past) from ev;
select pg_temp.entry('kept one only hidden', 'accepted', pg_temp.today() + 9, kept_hidden) from ev;
select pg_temp.entry('venue request open', 'accepted', pg_temp.today() - 9, venue_asked) from ev;
select pg_temp.entry('venue request open, link only', 'accepted', pg_temp.today() - 9, venue_asked_link) from ev;
select pg_temp.entry('venue request open, merged venue', 'accepted', pg_temp.today() - 9, venue_asked_merged) from ev;
select pg_temp.entry('venue request closed', 'accepted', pg_temp.today() - 9, venue_asked_done) from ev;
-- One minute either side of 12 months (and, for the poster, of 7 years).
create temp table t as select interval '12 months' - interval '1 minute' as short, interval '12 months' + interval '1 minute' as over;
select pg_temp.entry('refused, before', 'rejected', pg_temp.today() - 300, null, short) from t;
select pg_temp.entry('refused, after', 'rejected', pg_temp.today() - 300, null, over) from t;
select pg_temp.entry('refused, contact 1 minute short', 'rejected', pg_temp.today() - 300, null, interval '2 years', short) from t;
select pg_temp.entry('refused, contact 1 minute over', 'rejected', pg_temp.today() - 300, null, interval '2 years', over) from t;
select pg_temp.entry('never handled, before', 'received', pg_temp.today() - 300, null, short, short) from t;
select pg_temp.entry('never handled, after', 'received', pg_temp.today() - 300, null, over, over) from t;
select pg_temp.entry('never handled, only just sent', 'received', pg_temp.today() - 300, null, short, over) from t;
select pg_temp.entry('never handled, changed since', 'received', pg_temp.today() - 300, null, over, short) from t;
select pg_temp.entry('never handled, contact long gone, changed since', 'received', pg_temp.today() - 300, null, interval '3 years', short) from t;
select pg_temp.entry('never handled, night today', 'received', pg_temp.today(), null, over, over) from t;
select pg_temp.entry('never handled, night yesterday', 'received', pg_temp.today() - 1, null, over, over) from t;
select pg_temp.entry('never handled, a later night today', 'received', pg_temp.today() - 9, nights_today, over, over) from t, ev;
select pg_temp.entry('in review, before', 'reviewing', pg_temp.today() - 300, null, short) from t;
select pg_temp.entry('in review, after', 'reviewing', pg_temp.today() - 300, null, over, over) from t;
select pg_temp.entry('in review, changed since', 'reviewing', pg_temp.today() - 300, null, over, short) from t;
select pg_temp.entry('in review, night to come', 'reviewing', pg_temp.today() + 30, null, over, over) from t;
select pg_temp.entry('yes to the poster', 'rejected', pg_temp.today() - 300, null, interval '2 years');
select pg_temp.entry('yes to the poster, before', 'rejected', pg_temp.today() - 300, null, interval '7 years' - interval '1 minute');
select pg_temp.entry('yes to the poster, after', 'rejected', pg_temp.today() - 300, null, interval '7 years 1 minute');
select pg_temp.entry('yes to the poster, after, contact over', 'accepted', pg_temp.today() - 300, null, interval '7 years 1 minute', over) from t;
select pg_temp.entry('yes to the poster, after, listed', 'accepted', pg_temp.today() - 300, live_next, interval '7 years 1 minute') from ev;
alter table public.event_submissions disable trigger event_submissions_touch;
update public.event_submissions set contact_enc = null, contact_hash = null where id = (select id from names where n = 'never handled, contact long gone, changed since');
update public.event_submissions set consent_reuse_poster = true where id in (select id from names where n like 'yes to the poster%');
alter table public.event_submissions enable trigger event_submissions_touch;
-- Not the site's form: what a signed-in person sent goes with their account.
insert into names values ('from the app');
insert into public.event_submissions (id, channel, status, created_at) select id, 'app', 'rejected', now() - interval '3 years' from names where n = 'from the app';
insert into public.takedown_requests (channel, scope, targets, state, due_at)
select 'email', 'item', jsonb_build_array(jsonb_build_object('table', 'events', 'id', asked)), 'hidden', now() from ev;
insert into public.takedown_requests (channel, scope, targets, link, state, due_at)
select 'email', 'item', '[]', 'https://site.example/e/' || upper(asked_link::text), 'received', now() from ev;
insert into public.takedown_requests (channel, scope, targets, state, decision_reason, due_at)
select 'email', 'item', jsonb_build_array(jsonb_build_object('table', 'events', 'id', asked_done)), 'rejected', 'Made-up reason', now() from ev;

insert into public.takedown_requests (channel, scope, targets, link, state, decision_reason, due_at)
select 'email', 'venue', case when v.n = 2 then '[]' else jsonb_build_array(jsonb_build_object('table', 'places', 'id', v.id)) end,
       case when v.n = 2 then 'https://site.example/places/' || upper(v.id::text) || '/made-up-venue' end,
       case when v.n = 4 then 'rejected' else 'received' end, 'Made-up reason', now()
  from venue v where v.n in (1, 2, 4, 5);

select is((select count(*)::int from names where pg_temp.state(n) = 'whole'), (select count(*)::int from names), 'nothing goes before the nightly job runs');
update public.events set listing_status = 'removed' where id in (select removed_next from ev union select kept_gone from ev union select merged_removed from ev);
create temp table was as select id, updated_at from public.event_submissions;
create temp table listings as select id, md5(e::text) as h from public.events e;
create temp table night as select pg_temp.sweep() as r;

select is(pg_temp.state(v.n), v.want, format('event entry, %s: %s', v.n, v.want)) from (values
  ('listed', 'whole'), ('listed, night over', 'whole'),
  ('listing removed', 'emptied'), ('listing removed, long silent', 'gone'),
  ('hidden, still to come', 'whole'), ('hidden, today', 'whole'), ('hidden, yesterday', 'emptied'), ('hidden, moved later', 'whole'),
  ('merged', 'whole'), ('merged, kept one removed', 'emptied'),
  ('no link, still to come', 'whole'), ('no link, yesterday', 'emptied'),
  ('request open', 'whole'), ('request open, link only', 'whole'), ('request closed', 'emptied'),
  ('listed, contact 1 minute short', 'whole'), ('listed, contact 1 minute over', 'whole'),
  ('hidden, a later night today', 'whole'), ('hidden, later nights past', 'emptied'),
  ('kept one only hidden', 'whole'),
  ('venue request open', 'whole'), ('venue request open, link only', 'whole'), ('venue request open, merged venue', 'whole'),
  ('venue request closed', 'emptied'),
  ('refused, before', 'whole'), ('refused, after', 'emptied'),
  ('refused, contact 1 minute short', 'emptied'), ('refused, contact 1 minute over', 'gone'),
  ('never handled, before', 'whole'), ('never handled, after', 'gone'), ('never handled, only just sent', 'whole'),
  ('never handled, changed since', 'whole'), ('never handled, contact long gone, changed since', 'whole'), ('never handled, night today', 'whole'), ('never handled, night yesterday', 'gone'),
  ('never handled, a later night today', 'whole'),
  ('in review, before', 'whole'), ('in review, after', 'gone'), ('in review, changed since', 'whole'), ('in review, night to come', 'whole'),
  ('yes to the poster', 'whole'), ('yes to the poster, before', 'whole'), ('yes to the poster, after', 'emptied'),
  ('yes to the poster, after, contact over', 'gone'), ('yes to the poster, after, listed', 'whole')) v(n, want);
select is((select count(*)::int from public.event_submissions s join names x on x.id = s.id where x.n = 'from the app'), 1, 'an entry from the app is not the site''s: it stays');
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.event_submissions s on s.id = x.id
            where s.channel = 'site' and s.contact_enc is null),
          'in review, night to come | listed, contact 1 minute over | never handled, a later night today | never handled, contact long gone, changed since | never handled, night today | never handled, only just sent',
          'a contact goes 12 months after the last change, not a minute before');
select is((select count(*)::int from public.event_submissions s join was w on w.id = s.id where s.updated_at <> w.updated_at), 0,
          'the clean-up does not start the 12 months of a contact again');
select is((select count(*)::int from public.events e join listings l on l.id = e.id where md5(e::text) = l.h), (select count(*)::int from listings), 'no listing is touched');
select is((select r ->> 'event_submissions.details' from night), '12', 'the log counts the entries emptied');
select is((select r ->> 'event_submissions' from night), '6', '...and the entries removed');
select is((select count(*)::int from jsonb_each_text((select r from night)) where value like 'failed%'), 0, 'no step failed');
select ok((select bool_and(detail::text !~ 'example.test|Made-up') from public.audit_log where action = 'retention_sweep'), 'the log holds counts and no contents');

create temp table again as select pg_temp.sweep() as r;
select is((select r ->> 'event_submissions.details' || '/' || (r ->> 'event_submissions') from again), '0/0', 'a second run in the same night finds nothing');
-- The contact of an emptied entry runs out: then the row goes.
select set_config('tonightly.audit_retention', 'on', true);
update public.event_submissions set updated_at = now() - interval '12 months 1 minute' where id = (select id from names where n = 'hidden, yesterday');
select set_config('tonightly.audit_retention', 'off', true);
update public.event_submissions set price = price where id = (select id from names where n = 'listed');
select is((select updated_at from public.event_submissions where id = (select id from names where n = 'listed')), now(), 'any other change still counts as one');
select pg_temp.sweep();
select is(pg_temp.state('hidden, yesterday'), 'gone', 'an emptied entry goes with its contact');
select is(pg_temp.state('listing removed'), 'emptied', '...and not before');

-- Venue claims ------------------------------------------------------------------------------------------
create or replace function pg_temp.claim(n text, p_status text, p_ended timestamptz, p_changed timestamptz) returns void language plpgsql as $$
declare i uuid := gen_random_uuid();
begin
  insert into names values (n, i);
  insert into public.venue_claims (id, channel, venue_name, area, claimant_name, role, contact, contact_type, consent_version, status, ended_at, created_at, updated_at)
  values (i, 'site', 'Test Grill', 'Westlands', 'Made-up Owner', 'owner', n || '@example.test', 'email', 'v1', p_status, p_ended, now() - interval '9 years', p_changed);
end $$;
select pg_temp.claim('claim ended, before', 'ended', now() - interval '7 years' + interval '1 minute', now() - interval '13 months');
select pg_temp.claim('claim ended, after', 'ended', now() - interval '7 years 1 minute', now() - interval '13 months');
select pg_temp.claim('claim refused, after', 'rejected', now() - interval '7 years 1 minute', now() - interval '13 months');
select pg_temp.claim('claim waiting', 'pending', null, now() - interval '12 months' + interval '1 minute');
select pg_temp.claim('claim holds', 'verified', null, now() - interval '12 months 1 minute');

-- Removal requests -------------------------------------------------------------------------------------
create or replace function pg_temp.request(n text, p_state text, p_sent timestamptz, p_closed timestamptz, p_changed timestamptz default now()) returns void language plpgsql as $$
declare i uuid := gen_random_uuid();
begin
  insert into names values (n, i);
  insert into public.takedown_requests (id, channel, scope, subject, request_type, relation, contact, contact_type, consent_version, state, decision_reason, due_at, created_at, updated_at, closed_at)
  values (i, 'site_form', 'item', 'Made-up page', 'other', 'other', n || '@example.test', 'email', 'v1', p_state, 'Made-up reason', now(), p_sent, p_changed, p_closed);
end $$;
select pg_temp.request('request, before', 'removed', now() - interval '9 years', now() - interval '7 years' + interval '1 minute');
select pg_temp.request('request, after', 'removed', now() - interval '9 years', now() - interval '7 years 1 minute');
select pg_temp.request('request, contact short', 'rejected', now() - interval '9 years', now() - interval '12 months' + interval '1 minute', now() - interval '13 months');
select pg_temp.request('request, contact over', 'corrected', now() - interval '2 years', now() - interval '12 months 1 minute');
select pg_temp.request('request, never closed', 'escalated', now() - interval '8 years', null, now() - interval '8 years');
select pg_temp.request('request, open for 8 years, closed today', 'hidden', now() - interval '8 years', null, now() - interval '8 years');
update public.takedown_requests set state = 'removed' where id = (select id from names where n = 'request, open for 8 years, closed today');
select pg_temp.sweep();
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.venue_claims c on c.id = x.id),
          'claim ended, before | claim holds | claim waiting', 'a claim goes 7 years after it ended, and never while it has not');
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.venue_claims c on c.id = x.id where c.contact_enc is not null),
          'claim waiting', '...its contact 12 months after the last change');
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.takedown_requests t on t.id = x.id),
          'request, before | request, contact over | request, contact short | request, never closed | request, open for 8 years, closed today',
          'a removal request goes 7 years after it was closed, and never while it is open');
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.takedown_requests t on t.id = x.id where t.requester_contact_enc is not null),
          'request, contact short | request, never closed | request, open for 8 years, closed today', '...its contact 12 months after it was closed');
-- The day it was closed, for each way to close one, and through the console's own functions and a purge.
select pg_temp.request('close ' || w, 'received', now() - interval '1 year', null) from unnest(array['removed', 'corrected', 'rejected', 'console', 'item', 'purge']) w;
select is((select count(closed_at)::int from public.takedown_requests t join names x on x.id = t.id where x.n like 'close %'), 0, 'an open request has no closing day');
update public.takedown_requests t set state = 'hidden' from names x where x.id = t.id and x.n like 'close %';
select is((select count(closed_at)::int from public.takedown_requests t join names x on x.id = t.id where x.n like 'close %'), 0, '...nor one that is hidden');
update public.takedown_requests t set state = split_part(x.n, ' ', 2) from names x where x.id = t.id and x.n in ('close removed', 'close corrected', 'close rejected');
select private.admin_takedown_act(pg_temp.uid('fran'), (select id from names where n = 'close console'), 'reject', 'Made-up reason');
update public.takedown_requests set targets = (select jsonb_build_array('item:buzz_event:' || live_past) from ev) where id = (select id from names where n = 'close item');
select private.admin_takedown_item(pg_temp.uid('fran'), (select id from names where n = 'close item'), 'buzz_event', (select live_past from ev), 'Made-up reason');
insert into public.purge_runs (source_id, takedown_request_id) select (select id from public.sources limit 1), id from names where n = 'close purge';
update public.purge_runs set finished_at = now() where takedown_request_id = (select id from names where n = 'close purge');
select is((select string_agg(x.n, ' | ' order by x.n) from names x join public.takedown_requests t on t.id = x.id where x.n like 'close %' and t.closed_at = now()),
          'close console | close corrected | close item | close purge | close rejected | close removed', 'however a request is closed, the day is stored');
update public.takedown_requests t set closed_at = now() - interval '3 years' from names x where x.id = t.id and x.n = 'close removed';
update public.takedown_requests t set state = 'corrected', reply_sent = true from names x where x.id = t.id and x.n = 'close removed';
select is((select t.closed_at from public.takedown_requests t join names x on x.id = t.id where x.n = 'close removed'), now() - interval '3 years', 'a later change of a closed one does not move the day');
update public.takedown_requests t set state = 'escalated' from names x where x.id = t.id and x.n = 'close removed';
select is((select t.closed_at from public.takedown_requests t join names x on x.id = t.id where x.n = 'close removed'), null, 'opened again: no closing day, so it stays');

-- Waitlist -----------------------------------------------------------------------------------------------
insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version, converted_user_id) values
  ('Waiting', 'waiting@example.test', 'email', 'Karen', 'family', 'WAABCD', 'v1', null),
  ('Joined', 'joined@example.test', 'email', 'Karen', 'family', 'JNEDXY', 'v1', pg_temp.uid('carol'));
create or replace function pg_temp.waitlist_when_open_since(d date) returns text language plpgsql as $$
begin
  update public.cities set launched_on = d where slug = 'nairobi';
  perform private.retention_sweep();
  return coalesce((select string_agg(name, ', ' order by name) from public.waitlist), 'nobody');
end $$;
select is(pg_temp.waitlist_when_open_since(null), 'Joined, Waiting', 'before the launch the waitlist stays');
select is(pg_temp.waitlist_when_open_since(current_date - 90), 'Joined, Waiting', '90 days after launch it is still there');
select is(pg_temp.waitlist_when_open_since(current_date - 91), 'Joined', 'the day after, those who did not join are gone');
select is(pg_temp.waitlist_when_open_since((current_date + 1 - interval '12 months')::date), 'Joined', 'who joined stays until 12 months after launch');
select is(pg_temp.waitlist_when_open_since((current_date - interval '12 months')::date), 'nobody', '...and no longer');
-- The setting for the days after launch cannot go past what the page says.
insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version) values ('Waiting', 'waiting2@example.test', 'email', 'Karen', 'family', 'WAABCE', 'v1');
update public.app_config set value = '5000' where key = 'waitlist.keep_days_after_launch';
select is(pg_temp.waitlist_when_open_since((current_date + 1 - interval '12 months')::date), 'Waiting', 'a longer setting keeps the waitlist until 12 months after launch');
select is(pg_temp.waitlist_when_open_since((current_date - interval '12 months')::date), 'nobody', '...and no longer, whatever the setting says');

-- The scrambled connection codes --------------------------------------------------------------------------
insert into private.form_rate values ('all:waitlist', 3, now() - interval '20 seconds'), ('made-up-code', 2, now() - interval '20 seconds');
select pg_temp.sweep();
select is((select string_agg(bucket, ', ') from private.form_rate), 'all:waitlist', 'every night the connection codes go; the count for everyone, which names nobody, stays');
select is((select (array_agg(m[1]))[count(*)] from regexp_matches(pg_get_functiondef('private.retention_sweep()'::regprocedure), '\n    \(''([a-z0-9_.]+)'', \$q\$', 'g') m),
          'form_rate', 'they go in the last step, so a form entry never waits for the rest of the clean-up');

-- The step again: nothing changes -----------------------------------------------------------------------
-- But requests closed before the day was stored get the best one on record.
select pg_temp.request('old, ' || w, 'removed', now() - interval '5 years', now(), now() - interval '2 years') from unnest(array['in the log', 'log of one item', 'purge', 'closed before its purge', 'last change']) w;
select pg_temp.request('old, open', 'hidden', now() - interval '5 years', null, now() - interval '2 years');
alter table public.takedown_requests disable trigger takedown_requests_touch;
update public.takedown_requests t set closed_at = null from names x where x.id = t.id and x.n like 'old, %';
alter table public.takedown_requests enable trigger takedown_requests_touch;
alter table public.audit_log disable trigger audit_log_chain;   -- it sets the time itself
insert into public.audit_log (seq, action, target_table, target_id, detail, prev_hash, row_hash, created_at)
select -row_number() over (), a.action, 'takedown_requests', x.id::text, a.detail::jsonb, '', '', now() - a.ago from names x join (values
  ('old, in the log', 'admin.takedown.hide', '{"to": "hidden"}', interval '2 years 6 months'),
  ('old, in the log', 'admin.takedown.remove', '{"to": "removed"}', interval '3 years'),
  ('old, in the log', 'admin.takedown.reply_sent', '{}', interval '2 years 1 month'),
  ('old, log of one item', 'admin.takedown.item', '{"closed": true}', interval '4 years'),
  ('old, log of one item', 'admin.takedown.item', '{"closed": false}', interval '3 years')) a(n, action, detail, ago) on a.n = x.n;
alter table public.audit_log enable trigger audit_log_chain;
insert into public.purge_runs (source_id, takedown_request_id, finished_at)
select (select id from public.sources limit 1), id, now() - case n when 'old, purge' then interval '30 months' else interval '1 year' end
  from names where n in ('old, purge', 'old, closed before its purge');
create temp table def as select pg_get_functiondef('private.retention_sweep()'::regprocedure) as d, (select count(*) from public.event_submissions) as n;
set local client_min_messages = warning;
select ok((select cardinality(statements) > 0 from supabase_migrations.schema_migrations where version = '20261224090600'), 'the step''s statements are on record');
select unnest(statements) from supabase_migrations.schema_migrations where version = '20261224090600' \gexec
select ok((select d = pg_get_functiondef('private.retention_sweep()'::regprocedure) and n = (select count(*) from public.event_submissions) from def),
          'the step can run twice, and deletes nothing itself');
select is((select t.closed_at from public.takedown_requests t join names x on x.id = t.id where x.n = v.n), now() - v.ago, format('a request closed before the step, %s', v.what)) from (values
  ('old, in the log', interval '3 years', 'has the day of its closing in the log'),
  ('old, log of one item', interval '4 years', '...also when it was closed with its last item'),
  ('old, purge', interval '30 months', 'else the end of the purge that answered it'),
  ('old, closed before its purge', interval '2 years', '...unless nothing changed since before that'),
  ('old, last change', interval '2 years', 'else its last change'),
  ('old, open', null, '...and an open one has none')) v(n, ago, what);
select is((select count(*)::int from names x join public.takedown_requests t on t.id = x.id where x.n like 'old, %' and t.updated_at = now() - interval '2 years'), 6,
          '...and its last change stays as it was');

select * from finish();
rollback;
