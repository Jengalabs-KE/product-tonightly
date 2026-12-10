-- ps204: free place photos. Consent on Take photos, the consent record and removal on place photos,
-- the read rule (also by direct table read), no Google photos, who may manage venue photos, and the
-- place-page copy going when consent goes (withdrawn, Take deleted, account deleted).
-- Made-up people, places and sources only. Everything rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.g(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9204-' || lpad(n, 12, '0'))::uuid $$;
-- Readable place photo rows for a role, by id.
create or replace function pg_temp.sees(who text, p uuid) returns bigint language sql as $$
  select pg_temp.rows(who, format('select 1 from public.place_photos where id = %L', p)) $$;

insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.g('51'), 'ps204_venue', 'venue', 'A venue (test)', 'ps204-venue', 'venue'),
  (pg_temp.g('52'), 'ps204_paused', 'venue', 'Paused venue (test)', 'ps204-paused', 'venue'),
  (pg_temp.g('53'), 'ps204_optout', 'venue', 'Opted-out venue (test)', 'ps204-optout', 'venue');

-- Place photo rows, written as the API's service key would.
insert into public.place_photos (id, place_id, storage_path, origin, credit, licence, source_id, consent_kind, consent_at, page_url) values
  (pg_temp.g('1'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('1') || '.jpg', 'venue', 'Test Grill', 'venue', null, 'venue_upload', now(), null),
  (pg_temp.g('2'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('2') || '.jpg', 'venue', 'Test Grill', 'venue', null, null, null, null),
  (pg_temp.g('3'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('3') || '.jpg', 'venue', 'Test Grill website', 'venue', pg_temp.g('51'), 'venue_site_written', now(), 'https://grill.example/gallery'),
  (pg_temp.g('4'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('4') || '.jpg', 'venue', 'Test Grill', 'venue', pg_temp.g('52'), 'venue_upload', now(), null),
  (pg_temp.g('5'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('5') || '.jpg', 'venue', 'Test Grill', 'venue', pg_temp.g('53'), 'venue_upload', now(), null),
  (pg_temp.g('6'), pg_temp.id('P2'), pg_temp.id('P2') || '/' || pg_temp.g('6') || '.jpg', 'venue', 'Test Hidden Bar', 'venue', null, 'venue_upload', now(), null),
  (pg_temp.g('7'), pg_temp.id('P1'), pg_temp.id('P1') || '/' || pg_temp.g('7') || '.jpg', 'venue', 'Test Grill', 'venue', null, 'venue_upload', now(), null);
update public.sources set paused = true where id = pg_temp.g('52');
update public.sources set opted_out = true where id = pg_temp.g('53');

-- 1. Columns and defaults -------------------------------------------------------------------------------
select has_column('public', 'take_media', 'share_consent', 'take_media has a consent field');
select col_default_is('public', 'take_media', 'share_consent', 'false', 'Take photo consent is off by default');
select has_column('public', 'take_media', 'place_copy_path', 'take_media records the place-page copy');
select has_column('public', 'place_photos', 'consent_kind', 'place_photos records how consent was given');
select has_column('public', 'place_photos', 'consent_at', 'place_photos records when');
select has_column('public', 'place_photos', 'page_url', 'place_photos records the page it came from');
select has_column('public', 'place_photos', 'removed_at', 'place_photos records removal');
select is((select count(*)::int from public.take_media where share_consent), 0, 'no photo posted before ps204 is shared');

-- 2. The read rule, by direct table read ----------------------------------------------------------------
select is(pg_temp.sees('anon', pg_temp.g('1')), 1::bigint, 'a venue upload with consent is readable signed out');
select is(pg_temp.sees('carol', pg_temp.g('1')), 1::bigint, 'and signed in');
select is(pg_temp.sees('anon', pg_temp.g('2')), 0::bigint, 'a venue photo without a consent record is not readable');
select is(pg_temp.sees('carol', pg_temp.g('2')), 0::bigint, 'not signed in either');
select is(pg_temp.sees('anon', pg_temp.g('3')), 1::bigint, 'a website photo with the venue''s written yes and its page is readable');
select is(pg_temp.sees('anon', pg_temp.g('4')), 0::bigint, 'a photo of a paused source is not readable');
select is(pg_temp.sees('anon', pg_temp.g('5')), 0::bigint, 'a photo of an opted-out source is not readable');
select is(pg_temp.sees('anon', pg_temp.g('6')), 0::bigint, 'a photo of a place that is not live is not readable');
reset role;

-- Removal: the row stays as the record, the file is queued, and nobody reads it.
update public.place_photos set removed_at = now(), removed_reason = 'takedown', storage_path = null where id = pg_temp.g('7');
select is(pg_temp.sees('anon', pg_temp.g('7')), 0::bigint, 'a removed photo is not readable');
reset role;
select ok(exists (select 1 from public.storage_deletions where path = pg_temp.id('P1') || '/' || pg_temp.g('7') || '.jpg' and from_table = 'place_photos'),
  'a removed photo''s file is queued for deletion');
select throws_ok(format($$ update public.place_photos set removed_at = now() where id = %L $$, pg_temp.g('1')), '23514', null,
  'removal needs a reason');

-- Column rights: people's IDs and the consent note stay with the service key.
select is(pg_temp.rows('anon', 'select consent_kind, consent_at, page_url, removed_at from public.place_photos'), 2::bigint,
  'the public consent facts are readable');
select is(pg_temp.rows('anon', 'select consent_by from public.place_photos'), -1::bigint, 'who gave consent is not readable');
select is(pg_temp.rows('carol', 'select consent_note from public.place_photos'), -1::bigint, 'the consent note is not readable');
select is(pg_temp.rows('anon', 'select removed_by from public.place_photos'), -1::bigint, 'who removed it is not readable');
select is(pg_temp.rows('anon', 'select uploaded_by from public.place_photos'), -1::bigint, 'who uploaded it is still not readable');
reset role;

-- 3. Consent record shape -------------------------------------------------------------------------------
select throws_ok(format($$ insert into public.place_photos (place_id, storage_path, origin, consent_kind, consent_at)
                           values (%L, 'x/y.jpg', 'venue', 'venue_site_written', now()) $$, pg_temp.id('P1')), '23514', null,
  'a website photo needs the page it came from');
select throws_ok(format($$ insert into public.place_photos (place_id, storage_path, origin, consent_kind)
                           values (%L, 'x/y.jpg', 'venue', 'venue_upload') $$, pg_temp.id('P1')), '23514', null,
  'a consent kind needs a time');
select throws_ok(format($$ insert into public.place_photos (place_id, storage_path, origin, consent_kind, consent_at)
                           values (%L, 'x/y.jpg', 'partner', 'venue_upload', now()) $$, pg_temp.id('P1')), '23514', null,
  'only a venue photo carries a venue consent');
select throws_ok(format($$ insert into public.place_photos (place_id, origin) values (%L, 'venue') $$, pg_temp.id('P1')), '23514', null,
  'a photo that is not removed still needs a file or a link');

-- 4. No Google source may hold a photo ------------------------------------------------------------------
select throws_ok(format($$ insert into public.place_photos (place_id, outside_url, origin, source_id)
                           values (%L, 'https://example.test/a.jpg', 'link_only', (select id from public.sources where key = 'google')) $$, pg_temp.id('P1')),
  '23514', null, 'a Google source cannot hold a photo');
select throws_ok(format($$ insert into public.place_photos (place_id, outside_url, origin)
                           values (%L, 'https://lh3.googleusercontent.com/p/abc', 'link_only') $$, pg_temp.id('P1')),
  '23514', null, 'a Google photo link cannot be stored');
select throws_ok(format($$ update public.place_photos set source_id = (select id from public.sources where key = 'google') where id = %L $$, pg_temp.g('1')),
  '23514', null, 'a photo cannot be moved to a Google source');

-- 5. Who may manage a venue's photos --------------------------------------------------------------------
select is(private.can_manage_place_photos(pg_temp.id('P1'), pg_temp.uid('vince')), false, 'staff without a verified claim may not');
insert into public.venue_claims (place_id, user_id, method, status, verified_at, terms_version)
values (pg_temp.id('P1'), pg_temp.uid('vince'), 'code', 'verified', now(), 'test');
select is(private.can_manage_place_photos(pg_temp.id('P1'), pg_temp.uid('vince')), true, 'the owner of a verified claim may');
select is(private.can_manage_place_photos(pg_temp.id('P2'), pg_temp.uid('vince')), false, 'not at another place');
select is(private.can_manage_place_photos(pg_temp.id('P1'), pg_temp.uid('carol')), false, 'a stranger may not');
insert into public.venue_staff (place_id, user_id, role) values (pg_temp.id('P1'), pg_temp.uid('dave'), 'host');
select is(private.can_manage_place_photos(pg_temp.id('P1'), pg_temp.uid('dave')), false, 'a host may not');
select is(private.can_manage_place_photos(pg_temp.id('P1'), null), false, 'nobody signed in may not');
select is(pg_temp.try('carol', format('select private.can_manage_place_photos(%L, %L)', pg_temp.id('P1'), pg_temp.uid('carol'))), '42501',
  'the app roles cannot call the check');
reset role;
select ok(has_function_privilege('service_role', 'private.can_manage_place_photos(uuid, uuid)', 'execute'),
  'the API''s service key may call the check');
select is(pg_temp.try('anon', format($$ insert into public.place_photos (place_id, storage_path, origin) values (%L, 'a/b.jpg', 'venue') $$, pg_temp.id('P1'))),
  '42501', 'the apps cannot write place photos');
reset role;

-- The data-quality counts (ps2011) count only photos the place page may show. P1 has two (1 and 3); the
-- others have no consent, a paused or opted-out source, or are removed.
update public.places set city_id = (select id from public.cities where slug = 'nairobi') where id = pg_temp.id('P1');
update public.place_photos set created_at = now() - interval '100 days' where place_id = pg_temp.id('P1');
create or replace function pg_temp.counted(w bigint, o bigint) returns bigint language sql as $$
  select pg_temp.rows('sam', format($q$select 1 from public.admin_quality_coverage
    where city_id = (select id from public.cities where slug = 'nairobi') group by city_id
   having sum(with_photos) = %s and sum(photos_over_90d) = %s$q$, w, o)) $$;
select is(pg_temp.counted(1, 2), 1::bigint, 'the counts take the two photos the page may show');
reset role;
update public.place_photos set removed_at = now(), removed_reason = 'venue', storage_path = null
 where id in (pg_temp.g('1'), pg_temp.g('3'));
select is(pg_temp.counted(0, 0), 1::bigint, 'once removed, neither they nor the hidden rows are counted');
reset role;

-- 6. Upload links for the place photos bucket -----------------------------------------------------------
select lives_ok(format($$ insert into public.upload_links (bucket, path, user_id) values ('place-photos', %L, %L) $$,
  pg_temp.id('P1') || '/' || pg_temp.g('99') || '.jpg', pg_temp.uid('vince')), 'an upload link may name the place photos bucket');
select throws_ok(format($$ insert into public.upload_links (bucket, path, user_id) values ('elsewhere', %L, %L) $$,
  pg_temp.id('P1') || '/' || pg_temp.g('98') || '.jpg', pg_temp.uid('vince')), '23514', null, 'but no other bucket');

-- 7. Take photos: consent, the copy, and what takes it away ---------------------------------------------
insert into public.take_media (id, take_id, storage_path, share_consent, share_consent_at, place_copy_path) values
  (pg_temp.g('801'), pg_temp.id('take_live'), pg_temp.uid('alice') || '/' || pg_temp.g('801') || '.jpg', true, now(),
   pg_temp.id('P1') || '/' || pg_temp.g('801') || '.jpg'),
  (pg_temp.g('802'), pg_temp.id('take_live'), pg_temp.uid('alice') || '/' || pg_temp.g('802') || '.jpg', false, null, null);
select throws_ok(format($$ update public.take_media set place_copy_path = %L where id = %L $$,
  pg_temp.id('P1') || '/' || pg_temp.g('802') || '.jpg', pg_temp.g('802')), '23514', null, 'no place-page copy without consent');
select throws_ok(format($$ update public.take_media set share_consent = true where id = %L $$, pg_temp.g('802')), '23514', null,
  'consent needs its time');

-- Withdrawn: the copy's path is cleared and its file queued.
update public.take_media set share_consent = false where id = pg_temp.g('801');
select is((select place_copy_path from public.take_media where id = pg_temp.g('801')), null, 'withdrawing consent clears the copy');
select is((select share_consent_at from public.take_media where id = pg_temp.g('801')), null, 'and its time');
select ok(exists (select 1 from public.storage_deletions where path = pg_temp.id('P1') || '/' || pg_temp.g('801') || '.jpg' and from_table = 'take_media'),
  'the copy is queued for deletion');

-- Deleting the Take (soft delete): consent goes at once.
update public.take_media set share_consent = true, share_consent_at = now(), place_copy_path = pg_temp.id('P1') || '/' || pg_temp.g('801') || '.jpg'
 where id = pg_temp.g('801');
update public.takes set deleted_at = now() where id = pg_temp.id('take_live');
select is((select share_consent from public.take_media where id = pg_temp.g('801')), false, 'deleting the Take withdraws consent');
select is((select place_copy_path from public.take_media where id = pg_temp.g('801')), null, 'and clears the copy');
update public.takes set deleted_at = null where id = pg_temp.id('take_live');

-- The anon read of take_media still follows the Take's own rule (hidden Takes stay hidden).
insert into public.take_media (id, take_id, storage_path, share_consent, share_consent_at) values
  (pg_temp.g('803'), pg_temp.id('take_pending'), pg_temp.uid('alice') || '/' || pg_temp.g('803') || '.jpg', true, now());
select is(pg_temp.rows('anon', format('select 1 from public.take_media where id = %L', pg_temp.g('803'))), 0::bigint,
  'a consented photo of a hidden Take is not readable signed out');
reset role;

-- Deleting the account with Takes kept as "former user": consent goes.
update public.take_media set share_consent = true, share_consent_at = now(), place_copy_path = pg_temp.id('P1') || '/' || pg_temp.g('801') || '.jpg'
 where id = pg_temp.g('801');
select lives_ok($$ select private.delete_account('00000000-0000-4000-8000-00000000a11c'::uuid, true) $$, 'alice deletes her account, keeping her Takes');
select is((select share_consent from public.take_media where id = pg_temp.g('801')), false, 'a former user''s photo is no longer shared');
select is((select place_copy_path from public.take_media where id = pg_temp.g('801')), null, 'and its copy is cleared');

select * from finish();
rollback;
