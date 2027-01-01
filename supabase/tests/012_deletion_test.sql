-- Final review, fix 5: account deletion that really finishes.
--   * Files in Storage: every job that removes a row pointing at a file (account deletion through
--     the nightly sweep, the 7-day draft rule, hard-deleted Takes, poster clean-up, a purge) now
--     leaves the path in storage_deletions for the worker. Before, the sweep threw the paths away.
--   * The warehouse: the tombstone carries the pseudonymous ID (the only ID the warehouse has),
--     not the account ID, which it could not resolve once the pseudonym key was deleted.
--   * One account that cannot be deleted no longer stops every other deletion that night.
--   * A deletion date cannot be set more than 13 days ahead, or pushed back.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.queued(p text) returns int language sql as $$
  select count(*)::int from public.storage_deletions where path = p and done_at is null
$$;

-- Bob's files and traces.
update public.users set photo_path = pg_temp.uid('bob') || '/avatar.jpg' where id = pg_temp.uid('bob');
insert into public.take_drafts (author_id, draft_text, audio_path) values (pg_temp.uid('bob'), 'Draft', 'drafts/bob-voice.m4a');
insert into public.takes (id, place_id, author_id, overall, body) values ('00000000-0000-4000-8000-000000000f11', pg_temp.id('P1'), pg_temp.uid('bob'), 4, 'Bob take');
insert into public.take_media (take_id, storage_path) values ('00000000-0000-4000-8000-000000000f11', 'takes/bob-photo.jpg');
insert into public.place_photos (place_id, storage_path, origin, uploaded_by) values (pg_temp.id('P1'), 'places/bob-upload.jpg', 'user', pg_temp.uid('bob'));
insert into public.event_submissions (submitter_id, channel, poster_path, status) values (pg_temp.uid('bob'), 'app', 'posters/bob-rejected.jpg', 'rejected');
insert into public.event_submissions (id, submitter_id, channel, poster_path, status, consent_reuse_poster, submitter_contact_enc)
values ('00000000-0000-4000-8000-00000000e5b1', pg_temp.uid('bob'), 'app', 'posters/bob-accepted.jpg', 'accepted', true, '\x01'::bytea);
insert into pseudo.pseudonym_keys (user_id, pseudo_id) values (pg_temp.uid('bob'), '00000000-0000-4000-8000-0000000000bb');
insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, confirmed_by, requested_slot, party_size, table_name, notes, code)
values (null, pg_temp.id('P1'), pg_temp.uid('bob'), 1, 'call_self', 'confirmed', 'user_reported', now() - interval '5 days', 2, 'Test Bob',
        'It is my wife''s birthday', 'TNL-BOB1');
insert into public.venue_claims (place_id, user_id, method, terms_version, status, role, venue_link)
values (pg_temp.id('P2'), pg_temp.uid('bob'), 'site_link', 'v1', 'verified', 'owner', 'https://hidden-bar.example');
-- A claim sent with the website's form: it has a name, and no account.
insert into public.venue_claims (channel, venue_name, area, claimant_name, role, contact_type, consent_version)
values ('site', 'Test Grill', 'Westlands', 'Test Bob', 'owner', 'email', 'v1');
-- What he approved for the booking above, as it was shown to him.
insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
select pg_temp.uid('bob'), 'booking_send', 'bookings', id, jsonb_build_object('partySize', 2, 'tableName', table_name, 'notes', notes), 'x', now() + interval '5 minutes'
  from public.bookings where code = 'TNL-BOB1';
insert into public.plans (id, organiser_id, title, plan_date) values ('00000000-0000-4000-8000-000000000a21', pg_temp.uid('bob'), 'Bob alone', current_date + 2);
insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-00000000cee2', 'Bob only crew', pg_temp.uid('bob'));
insert into public.data_requests (user_id, type, detail) values (pg_temp.uid('bob'), 'delete', '{"keep_takes": false}');
-- Good-for rows: a "Not right" report and a Take pick keyed to him (pbp41).
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values (pg_temp.uid('bob'), 'place', pg_temp.id('P1'), 'big_groups');
insert into public.good_for_evidence (kind, item_id, tag_key, family, voice_fp, take_id, observed_at)
values ('place', pg_temp.id('P1'), 'date_night', 1, ranking.goodfor_voice('person', pg_temp.uid('bob')::text), '00000000-0000-4000-8000-000000000f11', now());

-- Dave cannot be deleted tonight: a later workstream's table points at him without a delete rule.
create table public.zz_later_workstream (user_id uuid references public.users (id));
insert into public.zz_later_workstream values (pg_temp.uid('dave'));

update public.users set deleted_at = now() - interval '1 hour' where id in (pg_temp.uid('bob'), pg_temp.uid('dave'));
create temp table sweep as select private.retention_sweep() as r;

-- One failure does not stop the others -------------------------------------------------------------
select is((select count(*)::int from public.users where id = pg_temp.uid('bob')), 0,
          'Bob''s account is deleted by the sweep although another account failed the same night');
select is((select count(*)::int from public.users where id = pg_temp.uid('dave')), 1, 'the account that cannot be deleted is still there');
select is((select r ->> 'users.deleted' from sweep), '1', 'the sweep reports one account deleted');
select is((select r ->> 'users.deletion_failed' from sweep), '1', '...and one that failed, so someone is told');
select is((select count(*)::int from public.audit_log where action = 'account_deletion_failed' and target_id = pg_temp.uid('dave')::text), 1,
          'the failure and its reason are in the audit log');
select is((select count(*)::int from private.overdue_promises() where kind = 'account_deletion' and ref = pg_temp.uid('dave')::text), 0,
          'an account due an hour ago is not yet reported as late');
update public.users set deleted_at = now() - interval '3 days' where id = pg_temp.uid('dave');
select is((select count(*)::int from private.overdue_promises() where kind = 'account_deletion' and ref = pg_temp.uid('dave')::text), 1,
          'an account still there days after its deletion date is reported as late');

-- Files ---------------------------------------------------------------------------------------------
select is(pg_temp.queued(pg_temp.uid('bob') || '/avatar.jpg'), 1, 'the profile photo is queued for deletion from Storage');
select is(pg_temp.queued('drafts/bob-voice.m4a'), 1, 'the voice draft is queued');
select is(pg_temp.queued('takes/bob-photo.jpg'), 1, 'the Take photo is queued');
select is(pg_temp.queued('places/bob-upload.jpg'), 1, 'the place photo they uploaded is queued');
select is(pg_temp.queued('posters/bob-rejected.jpg'), 1, 'the poster of a rejected submission is queued');
select is(pg_temp.queued('posters/bob-accepted.jpg'), 0, 'the poster of an accepted event (reuse agreed) stays with the event');
select is((select count(*)::int from public.storage_deletions where path = pg_temp.uid('bob') || '/' and is_folder and done_at is null), 1,
          'the user''s whole Storage folder is queued too (files no row points at)');
select is((select count(distinct batch)::int from public.storage_deletions where batch is not null), 1, 'the files of one deletion share a batch');
select is(pg_temp.rows('carol', 'select 1 from public.storage_deletions'), -1::bigint, 'the queue is not readable by the apps');
select is(pg_temp.try('service', 'select * from private.storage_deletions_due(10)'), 'ok', 'the worker can read what is due');

-- Warehouse ------------------------------------------------------------------------------------------
select is((select count(*)::int from public.warehouse_tombstones where kind = 'user' and target_id = '00000000-0000-4000-8000-0000000000bb'), 1,
          'the warehouse tombstone carries the pseudonymous ID, the only one the warehouse knows');
select is((select count(*)::int from public.warehouse_tombstones where target_id = pg_temp.uid('bob')), 0,
          '...and the account ID is not written there');
select is((select count(*)::int from pseudo.pseudonym_keys where user_id = pg_temp.uid('bob')), 0, 'the pseudonym key is gone');

-- Leftovers -------------------------------------------------------------------------------------------
select is((select notes from public.bookings where code = 'TNL-BOB1'), null, 'the free-text notes on their bookings are cleared');
select is((select submitter_contact_enc from public.event_submissions where id = '00000000-0000-4000-8000-00000000e5b1'), null,
          'a kept event submission no longer holds their contact');
select is((select status || ':' || (ended_at is not null)::text from public.venue_claims where user_id = pg_temp.uid('bob')), 'ended:true',
          'their venue claim is ended, so its 7-year clock starts');
-- The next two hold the delete-account page to what stays ("What we keep, and for how long"). If one fails, change
-- the words too: apps/site/src/pages/delete-account, privacy/app.astro and the web app's delete-account page.
select results_eq(
  $$select channel, status, user_id, claimant_name, role, venue_link, ended_at is not null from public.venue_claims
     where user_id = pg_temp.uid('bob') or claimant_name = 'Test Bob' order by channel$$,
  $$values ('app', 'ended', pg_temp.uid('bob'), null::text, 'owner', 'https://hidden-bar.example', true),
           ('site', 'pending', null::uuid, 'Test Bob', 'owner', null::text, false)$$,
  'a claim made in the account keeps the role, link and account ID, no name; a website claim is not touched');
select results_eq(
  $$select a.user_id, a.details ->> 'tableName', a.details ->> 'notes', b.table_name, b.notes
      from public.user_approvals a join public.bookings b on b.id = a.target_id where b.code = 'TNL-BOB1'$$,
  $$values (pg_temp.uid('bob'), 'Test Bob', 'It is my wife''s birthday', null::text, null::text)$$,
  'what they approved and did not use yet stays as it was shown, name and notes included, though the booking has neither');
-- pxL2: the approval above still has minutes left. Once it is over, the next night takes the name and the notes.
alter table public.user_approvals disable trigger user_approvals_guard;
update public.user_approvals set created_at = now() - interval '1 hour', expires_at = now() - interval '1 minute' where user_id = pg_temp.uid('bob');
alter table public.user_approvals enable trigger user_approvals_guard;
select private.retention_sweep();
select results_eq(
  $$select a.user_id, a.action, a.target_table, b.code, a.details, a.created_at from public.user_approvals a join public.bookings b on b.id = a.target_id
     where a.user_id = pg_temp.uid('bob')$$,
  $$values (pg_temp.uid('bob'), 'booking_send', 'bookings', 'TNL-BOB1', '{"partySize": 2}'::jsonb, now() - interval '1 hour')$$,
  'once it has run out, only that they gave it, for what and when');
select is((select count(*)::int from public.plans where id = '00000000-0000-4000-8000-000000000a21'), 0, 'a Plan with nobody left in it is removed');
select is((select count(*)::int from public.crews where id = '00000000-0000-4000-8000-00000000cee2'), 0, 'a Crew with nobody left in it is removed');
select is((select count(*)::int from public.plans where id = pg_temp.id('plan')), 1, 'a Plan other people are in stays');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('bob')), 0, 'their good-for reports are deleted');
select is((select count(*)::int from public.good_for_evidence where take_id = '00000000-0000-4000-8000-000000000f11'
             or voice_fp = ranking.goodfor_voice('person', pg_temp.uid('bob')::text)), 0, 'the good-for evidence of their deleted Take is deleted');

-- Other jobs that drop a file pointer -----------------------------------------------------------------
insert into public.take_drafts (author_id, draft_text, audio_path, created_at) values (pg_temp.uid('carol'), 'Old', 'drafts/carol-old.m4a', now() - interval '8 days');
insert into public.takes (id, place_id, author_id, overall, body, deleted_at)
values ('00000000-0000-4000-8000-000000000f12', pg_temp.id('P1'), pg_temp.uid('carol'), 3, 'Deleted take', now() - interval '15 days');
insert into public.take_media (take_id, storage_path) values ('00000000-0000-4000-8000-000000000f12', 'takes/carol-old.jpg');
insert into public.event_submissions (submitter_id, channel, poster_path, status, decided_at)
values (pg_temp.uid('carol'), 'app', 'posters/carol-old.jpg', 'accepted', now() - interval '31 days');
insert into public.sources (id, key, type, name, url_or_handle, licence_class)
values ('00000000-0000-4000-8000-00000000aa05', 'partner_photos', 'partner', 'Photo partner', 'photo-partner', 'partner');
insert into public.place_photos (place_id, storage_path, origin, source_id) values (pg_temp.id('P1'), 'places/partner-copy.jpg', 'partner', '00000000-0000-4000-8000-00000000aa05');
select private.ensure_events_raw_partitions(1);
insert into public.events_raw (name, occurred_at, created_at) values ('test.clock_far_ahead', now() + interval '3 years', now() - interval '31 days');
insert into public.events_raw (name, occurred_at) values ('test.clock_ahead_today', now() + interval '20 days');
select private.retention_sweep();
select private.purge_source('00000000-0000-4000-8000-00000000aa05');
select is(pg_temp.queued('drafts/carol-old.m4a'), 1, 'the 7-day draft rule queues the audio file, not only the row');
select is(pg_temp.queued('takes/carol-old.jpg'), 1, 'a hard-deleted Take queues its photos');
select is(pg_temp.queued('posters/carol-old.jpg'), 1, 'the 30-day poster rule queues the poster file');
select is(pg_temp.queued('places/partner-copy.jpg'), 1, 'a purge queues stored copies of the source''s photos');
select is((select count(*)::int from public.events_raw where name = 'test.clock_far_ahead'), 0,
          'an analytics row dated years ahead (a wrong phone clock) still leaves after 30 days');
select is((select count(*)::int from public.events_raw where name = 'test.clock_ahead_today'), 1, 'a recent one stays');

-- A user who changes their photo: the old file is queued, unless it is in use again.
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/a.jpg' where id = auth.uid()$$, pg_temp.uid('carol'))), 'ok', 'carol sets photo a');
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/b.jpg' where id = auth.uid()$$, pg_temp.uid('carol'))), 'ok', 'then photo b');
select is(pg_temp.queued(pg_temp.uid('carol') || '/a.jpg'), 1, 'the replaced photo is queued');
select is(pg_temp.try('carol', format($$update public.users set photo_path = '%s/a.jpg' where id = auth.uid()$$, pg_temp.uid('carol'))), 'ok', 'and back to a');
select is((select count(*)::int from private.storage_deletions_due(1000) where path = pg_temp.uid('carol') || '/a.jpg'), 0,
          'a file that is in use again is not handed to the worker');
select is((select count(*)::int from private.storage_deletions_due(1000) where path = pg_temp.uid('carol') || '/b.jpg'), 1,
          'the one no longer used is');
select is((select outcome from public.storage_deletions where path = pg_temp.uid('carol') || '/a.jpg'), 'still_in_use', '...and the first is closed as still in use');

-- Keeping Takes as "former user" keeps their photos.
insert into public.take_media (take_id, storage_path) values (pg_temp.id('take_live'), 'takes/alice-kept.jpg');
select private.delete_account(pg_temp.uid('alice'), true);
select is((select count(*)::int from public.take_media where take_id = pg_temp.id('take_live') and move_from = 'takes/alice-kept.jpg'), 1,
          'photos on Takes kept as "former user" are not deleted: they move (pxeight)');
select is((select count(*)::int from private.storage_deletions_due(1000) where path = 'takes/alice-kept.jpg'), 0, '...and the file is not handed out before it moved');
select is((select count(*)::int from public.plans where id = pg_temp.id('party')), 1,
          'a party other people have answered is not removed when its host leaves');

-- The 14-day clock ----------------------------------------------------------------------------------
select throws_ok(format('update public.users set deleted_at = now() + interval ''20 days'' where id = %L', pg_temp.uid('carol')),
          '23514', null, 'a deletion date more than 13 days ahead is refused (reg. 12: done within 14 days)');
select lives_ok(format('update public.users set deleted_at = now() + interval ''5 days'' where id = %L', pg_temp.uid('carol')),
          'a short wait before deletion is allowed');
select throws_ok(format('update public.users set deleted_at = now() + interval ''10 days'' where id = %L', pg_temp.uid('carol')),
          '23514', null, 'the date cannot be pushed back once set');
select lives_ok(format('update public.users set deleted_at = null where id = %L', pg_temp.uid('carol')), 'the user can cancel the deletion');

-- The late list also covers takedowns and data requests.
insert into public.takedown_requests (channel, scope, received_at) values ('email', 'item', now() - interval '30 hours');
select is((select count(*)::int from private.overdue_promises() where kind = 'takedown'), 1, 'a takedown open past 24 hours is reported as late');

select * from finish();
rollback;
