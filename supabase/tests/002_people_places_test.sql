-- People, profiles, sensitive data, staff, places and the review-text switch, row by row.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Accounts ---------------------------------------------------------------------------------------
select is(pg_temp.rows('carol', 'select 1 from public.users'), 1::bigint, 'a user reads only their own account row');
select is(pg_temp.rows('carol', format('select 1 from public.users where id = %L', pg_temp.uid('alice'))), 0::bigint,
          'a user cannot read another account (phone hash, email, trust score)');
select is(pg_temp.rows('fran', 'select 1 from public.users'), 8::bigint, 'the founder reads accounts for support');
select is(pg_temp.try('carol', format('update public.users set first_name = %L where id = %L', 'X', pg_temp.uid('carol'))),
          'ok', 'a user can change their own first name');
select is(pg_temp.try('carol', format('update public.users set first_name = %L where id = %L', 'X', pg_temp.uid('alice'))), 'ok', 'an update aimed at someone else raises no error...');
select is(pg_temp.rows('service', format('select 1 from public.users where id = %L and first_name = %L', pg_temp.uid('alice'), 'Test Alice')),
          1::bigint, '...and changes nothing: alice''s name is unchanged');
select is(pg_temp.try('carol', format('update public.users set trust_score = 1 where id = %L', pg_temp.uid('carol'))), '42501',
          'a user cannot raise their own trust score');
select is(pg_temp.try('carol', format('update public.users set kind = %L where id = %L', 'member', pg_temp.uid('carol'))), '42501',
          'a user cannot change their account kind');
select is(pg_temp.try('carol', format('update public.users set phone_hash = %L where id = %L', 'x', pg_temp.uid('carol'))), '42501',
          'a user cannot set their phone hash directly');

-- Public profiles ----------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.public_profiles'), 8::bigint, 'public profiles of members are readable signed out');
select is((select array_agg(column_name::text order by column_name) from information_schema.columns
           where table_schema = 'public' and table_name = 'public_profiles'
             and column_name in ('phone_hash', 'phone_enc', 'email', 'trust_score', 'status')),
          null, 'the public profile view has no phone, email, trust score or status');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid('alice'), pg_temp.uid('carol'));
select is(pg_temp.rows('carol', format('select 1 from public.public_profiles where id = %L', pg_temp.uid('alice'))), 0::bigint,
          'someone you blocked cannot see your public profile');
select is(pg_temp.rows('alice', format('select 1 from public.public_profiles where id = %L', pg_temp.uid('carol'))), 0::bigint,
          'and you no longer see theirs');
select is(pg_temp.rows('carol', 'select 1 from public.blocks'), 0::bigint, 'the blocked person cannot see the block');

update public.user_profiles set privacy = privacy || '{"hide_from_search": true}' where user_id = pg_temp.uid('alice');
update public.users set kind = 'guest' where id = pg_temp.uid('dave');
select is(pg_temp.rows('anon', format('select 1 from public.public_profiles where id in (%L, %L)', pg_temp.uid('alice'), pg_temp.uid('dave'))),
          0::bigint, 'signed out, people hidden from search and web guests are not listed');
select is(pg_temp.rows('vince', format('select 1 from public.public_profiles where id in (%L, %L)', pg_temp.uid('alice'), pg_temp.uid('dave'))),
          0::bigint, 'nor for a signed-in stranger');
select is(pg_temp.rows('bob', format('select 1 from public.public_profiles where id in (%L, %L)', pg_temp.uid('alice'), pg_temp.uid('dave'))),
          2::bigint, 'people in the same Plan still see each other');
select is(pg_temp.rows('alice', format('select 1 from public.public_profiles where id = %L', pg_temp.uid('alice'))), 1::bigint,
          'you always see your own profile');
update public.user_profiles set privacy = privacy || '{"hide_from_search": false}' where user_id = pg_temp.uid('alice');
update public.users set kind = 'member' where id = pg_temp.uid('dave');
select is(pg_temp.try('carol', 'select trust_score from public.users'), '42501', 'a user cannot read their own trust score');
select is(pg_temp.try('carol', 'select phone_hash from public.users'), '42501', 'or their phone hash');

-- Own-data tables: the owner writes, others cannot ------------------------------------------------
select is(pg_temp.try('carol', format('insert into public.user_profiles (user_id, bio) values (%L, %L)', pg_temp.uid('carol'), 'hi')),
          'ok', 'a user can create their own profile');
select is(pg_temp.try('carol', format('insert into public.user_profiles (user_id, bio) values (%L, %L)', pg_temp.uid('dave'), 'hi')),
          '42501', 'a user cannot create a profile for someone else');
select is(pg_temp.try('carol', format('insert into public.user_sensitive (user_id, allergies) values (%L, %L)', pg_temp.uid('dave'), '{nuts}')),
          '42501', 'a user cannot write someone else''s sensitive profile');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, place_id) values (%L, %L)', pg_temp.uid('dave'), pg_temp.id('P1'))),
          '42501', 'a user cannot save a place for someone else');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, place_id) values (%L, %L)', pg_temp.uid('carol'), pg_temp.id('P1'))),
          'ok', 'a user can save a place for themselves');
select is(pg_temp.rows('bob', 'select 1 from public.saves'), 0::bigint, 'nobody else sees your saves');
select is(pg_temp.try('carol', format('insert into public.notification_prefs (user_id, type) values (%L, %L)', pg_temp.uid('dave'), 'plan_reminder')),
          '42501', 'a user cannot set someone else''s notification settings');

-- Sensitive profile: owner only; staff get nothing ------------------------------------------------
select is(pg_temp.rows('alice', 'select 1 from public.user_sensitive'), 1::bigint, 'the owner reads their sensitive profile');
select is(pg_temp.rows('bob', 'select 1 from public.user_sensitive'), 0::bigint, 'a crew mate cannot read it');
select is(pg_temp.rows('fran', 'select 1 from public.user_sensitive'), 0::bigint, 'even the founder cannot read it from the console');
select is(pg_temp.rows('mo', 'select 1 from public.user_sensitive'), 0::bigint, 'nor a moderator');
select is(pg_temp.rows('anon', 'select 1 from public.user_sensitive'), -1::bigint, 'signed out: refused');

-- Staff roles ---------------------------------------------------------------------------------------
select is(pg_temp.rows('sam', 'select 1 from public.staff_roles'), 1::bigint, 'a curator sees only their own role');
select is(pg_temp.rows('fran', 'select 1 from public.staff_roles'), 3::bigint, 'the founder sees every staff role');
select is(pg_temp.rows('fran', 'select 1 from public.audit_log where action like ''staff_role.%'''), 3::bigint,
          'every staff role change is in the audit log');
select is(pg_temp.rows('sam', 'select 1 from public.audit_log'), 0::bigint, 'a curator cannot read the audit log');

-- Consent proof is append-only ----------------------------------------------------------------------
insert into public.consents (user_id, type, granted, wording_version, surface)
values (pg_temp.uid('carol'), 'location', true, 'v1', 'onboarding');
select is(pg_temp.rows('carol', 'select 1 from public.consents'), 1::bigint, 'a user sees their own consent records');
select is(pg_temp.rows('bob', 'select 1 from public.consents'), 0::bigint, 'nobody else does');
select cmp_ok((select created_at from public.consents where user_id = pg_temp.uid('carol')), '>=', now(), 'consent time comes from the database clock');
insert into public.consents (user_id, type, granted, wording_version, surface, at, created_at)
values (pg_temp.uid('carol'), 'contacts', true, 'v1', 'onboarding', now() - interval '8 years', now() - interval '8 years');
select is((select count(*)::int from public.consents where at < now() - interval '1 day'), 0, 'so consent proof cannot be back-dated');
select is(pg_temp.try('service', 'update public.consents set granted = false'), '42501', 'the service key cannot change a consent record');
select throws_ok($$ update public.consents set granted = false $$, '42501', null, 'nor can the database owner, through SQL');
select throws_ok($$ delete from public.consents $$, '42501', null, 'or deleted');

-- Places ----------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', format('select 1 from public.places where id in (%L, %L)', pg_temp.id('P1'), pg_temp.id('P2'))),
          1::bigint, 'signed out, only live places show');
select is(pg_temp.rows('carol', format('select 1 from public.places where id = %L', pg_temp.id('P2'))), 0::bigint,
          'a hidden place is hidden from users too');
select is(pg_temp.rows('sam', format('select 1 from public.places where id = %L', pg_temp.id('P2'))), 1::bigint,
          'staff see hidden places');
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.9, -1.2))'), 1::bigint,
          'the map read returns only live places');
select is((select city_id from public.places where id = pg_temp.id('P1')), (select id from public.cities where slug = 'nairobi'),
          'a new place gets its city from its location');
insert into public.places (id, name, category, location, source_ids)
select '00000000-0000-4000-8000-0000000000e9', 'Test Westlands Bar', 'drinks',
       extensions.st_pointonsurface(polygon::extensions.geometry)::extensions.geography, '{}'
from public.areas where slug = 'westlands';
select is((select a.slug from public.places p join public.areas a on a.id = p.area_id where p.id = '00000000-0000-4000-8000-0000000000e9'),
          'westlands', 'a new place gets its area from B11''s shapes');
select is((select count(*)::int from public.areas where polygon is null or attribution is null), 0,
          'every area has a shape and the attribution its licence asks for');
select is(pg_temp.rows('anon', 'select 1 from public.place_sources'), -1::bigint, 'raw source facts are not public');
select is(pg_temp.rows('carol', 'select 1 from public.sources'), 0::bigint, 'nor is the source list');

update public.places set source_ids = '{"overture":"test-ov-1","google":"test-g-1"}' where id = pg_temp.id('P1');
select is((select count(*)::int from public.place_external_ids where place_id = pg_temp.id('P1')), 2,
          'outside IDs written by the v0 loader are copied to place_external_ids');
select is(pg_temp.rows('anon', format('select 1 from public.place_external_ids where place_id = %L', pg_temp.id('P1'))), 2::bigint,
          'outside IDs of live places are readable');

-- Venue staff -------------------------------------------------------------------------------------------
insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref)
values (pg_temp.id('P1'), '+000 test', now(), 'claim_flow', 'test');
select is(pg_temp.rows('vince', 'select 1 from public.venue_messaging_optins'), 1::bigint, 'venue staff see their own opt-in');
select is(pg_temp.rows('carol', 'select 1 from public.venue_messaging_optins'), 0::bigint, 'others do not');
select is(pg_temp.rows('vince', 'select 1 from public.venue_bookings'), 1::bigint, 'venue staff see bookings at their place');
select is(pg_temp.rows('vince', 'select 1 from public.bookings'), 0::bigint, '...only through the view, not the full booking row');
select is((select array_agg(column_name::text order by column_name) from information_schema.columns
           where table_schema = 'public' and table_name = 'venue_bookings'),
          array['code', 'confirmed_slot', 'id', 'party_size', 'place_id', 'requested_slot', 'state', 'table_name'],
          'the venue view shows party size, time and first name, not notes or the organiser');
select is(pg_temp.rows('carol', 'select 1 from public.venue_bookings'), 0::bigint, 'non-staff see no venue bookings');

-- Review-text switch --------------------------------------------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class) values ('vendor_test', 'vendor', 'Test vendor', 'vendor-test', 'vendor');
insert into public.place_review_excerpts (place_id, source_id, body, rating, market)
values (pg_temp.id('P1'), (select id from public.sources where key = 'vendor_test'), 'Test excerpt', 4, 'KE');
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint,
          'with the Kenya switch off (launch value), no excerpt is served');
update public.app_config set value = 'true' where scope = 'country:KE' and key = 'vendor_review_text';
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 1::bigint, 'switch on: served at once');
update public.app_config set value = 'false' where scope = 'country:KE' and key = 'vendor_review_text';
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint, 'switch off: hidden at once, no job needed');
update public.app_config set value = 'true' where scope = 'country:KE' and key = 'vendor_review_text';
update public.sources set paused = true where key = 'vendor_test';
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint, 'a paused source stops all reads at once');
update public.sources set paused = false where key = 'vendor_test';
insert into public.app_config (scope, key, value, is_public) values ('city:nairobi', 'vendor_review_text', 'false', true);
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint, 'a city can switch it off on its own');
delete from public.app_config where scope = 'city:nairobi' and key = 'vendor_review_text';
update public.app_config set value = 'false' where scope = 'country:KE' and key = 'vendor_review_text';
select is(private.delete_switched_off_excerpts(), 1::bigint, 'the follow-up job deletes excerpts where the switch is off');
select is(pg_temp.rows('fran', 'select 1 from public.app_config_history where row_data ->> ''key'' = ''vendor_review_text'''), 5::bigint,
          'every change to a setting is kept in its history');

-- Settings ------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.app_config where not is_public'), 0::bigint, 'internal settings are not public');
select cmp_ok(pg_temp.rows('anon', 'select 1 from public.app_config where is_public'), '>', 0::bigint, 'feature flags are');
select is(private.config_value('verification.listing', (select id from public.cities where slug = 'nairobi')) ->> 'auto_publish',
          '0.90', 'Nairobi''s auto-publish line is 0.90 at launch');
select is(private.config_value('booking.timers') ->> 't2_min', '45', 'the booking final window is 45 minutes');

select * from finish();
rollback;
