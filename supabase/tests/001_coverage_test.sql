-- Every table and view: row-level security is on, the grants are exactly the planned ones, and
-- each wrong role (signed out, or signed in as a stranger) fails to read or write.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table rel as
  select c.relname::text as name, c.relkind = 'v' as is_view
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v') and not c.relispartition
    and c.relname not in ('spatial_ref_sys', 'geography_columns', 'geometry_columns');

create temp table anon_readable(name text);
insert into anon_readable values ('activities'), ('app_config'), ('areas'), ('categories'), ('cities'), ('collection_items'),
  ('collections'), ('curated_collections'), ('deals'), ('deposit_rules'), ('event_series'), ('event_sessions'),
  ('events'), ('menu_items'), ('menus'), ('place_external_ids'), ('place_photos'), ('place_ratings_external'),
  ('place_review_excerpts'), ('place_stats'), ('place_tags'), ('places'), ('public_profiles'), ('tags'),
  ('take_comments'), ('take_media'), ('takes'), ('venue_changes'), ('venue_replies'),
  -- Good-for (pbp41): the ten tags, and the levels that are shown (the rule is in the policy).
  ('good_for_tags'), ('good_for_levels');
-- ps29 editorial lane: published picks of live places (the rule is in the policy; tested in ps29_editorial_test.sql).
insert into anon_readable values ('editorial_picks');

-- 1. Row-level security on everywhere ------------------------------------------------------------
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'pseudo') and c.relkind in ('r', 'p') and not c.relrowsecurity
     and c.relname <> 'spatial_ref_sys'),
  null, 'every table in public and pseudo has row-level security on');

-- 2. Grants are exactly the planned ones -----------------------------------------------------------
select set_eq(
  $$ select name from rel where has_any_column_privilege('anon', 'public.' || quote_ident(name), 'SELECT') $$,
  $$ select name from anon_readable $$,
  'signed-out visitors can read exactly the public tables');

select set_eq(
  $$ select name from rel where has_any_column_privilege('authenticated', 'public.' || quote_ident(name), 'INSERT') $$,
  array['user_profiles', 'user_sensitive', 'saves', 'notification_prefs', 'waitlist', 'venue_claims', 'event_submissions', 'takedown_requests'],
  'signed-in users can insert only into their own profile, sensitive profile, saves, notification settings and the four site forms');
select set_eq(
  $$ select name from rel where has_any_column_privilege('anon', 'public.' || quote_ident(name), 'INSERT') $$,
  array['waitlist', 'venue_claims', 'event_submissions', 'takedown_requests'],
  'signed-out visitors can insert only into the four site forms (tested in 007)');
select set_eq(
  $$ select name from rel where has_any_column_privilege('authenticated', 'public.' || quote_ident(name), 'UPDATE') $$,
  array['users', 'user_profiles', 'user_sensitive', 'saves', 'notification_prefs'],
  'signed-in users can update only those tables and a few columns of their account');
select set_eq(
  $$ select name from rel where has_table_privilege('authenticated', 'public.' || quote_ident(name), 'DELETE') $$,
  array['user_sensitive', 'saves', 'notification_prefs'],
  'signed-in users can delete only their sensitive profile, saves and notification settings');
select set_eq(
  $$ select column_name::text from information_schema.column_privileges
     where table_schema = 'public' and table_name = 'users' and grantee = 'authenticated' and privilege_type = 'UPDATE' $$,
  array['first_name', 'photo_path', 'city_id', 'language'],
  'on their account, users can change only name, photo, city and language');
select is(
  (select count(*)::int from rel where
     has_any_column_privilege('anon', 'public.' || quote_ident(name), 'UPDATE')
     or has_table_privilege('anon', 'public.' || quote_ident(name), 'DELETE')),
  0, 'signed-out visitors can change or delete nothing');
select is(
  (select count(*)::int from rel, unnest(array['anon', 'authenticated']) r where
     has_table_privilege(r, 'public.' || quote_ident(name), 'TRUNCATE')
     or has_table_privilege(r, 'public.' || quote_ident(name), 'TRIGGER')
     or has_table_privilege(r, 'public.' || quote_ident(name), 'REFERENCES')),
  0, 'no app role can truncate, add triggers or reference any table');
select ok(not has_schema_privilege('anon', 'pseudo', 'USAGE') and not has_schema_privilege('authenticated', 'pseudo', 'USAGE'),
  'the pseudonym schema is invisible to the app roles');
select set_eq(
  $$ select name from rel where not has_any_column_privilege('authenticated', 'public.' || quote_ident(name), 'SELECT') $$,
  array['answer_cache', 'audit_anchors', 'events_raw', 'page_cache', 'payment_txn_refs', 'storage_deletions', 'warehouse_tombstones',
        -- B09: sign-in, sessions, rate limits and the worker queue are API-only.
        'auth_codes', 'api_sessions', 'auth_identities', 'rate_limits', 'jobs', 'job_schedules', 'worker_heartbeats', 'plan_removals', 'tester_codes', 'account_marks',
        -- B28: the register of voice-note upload links, so every note is deleted (API only).
        'ask_voice_uploads',
        -- B42 step 2: the night rows and one-time upload links are API-only.
        'plan_night', 'upload_links',
        -- The Crew link: invite links and Crew removals are API only.
        'crew_invite_links', 'crew_removals',
        -- pt42: the last "Home safe?" ask per Plan is API-only.
        'plan_night_asks',
        -- LO: link-out counts and the two-day visitor hashes are API-only.
        'linkout_daily', 'linkout_seen',
        -- Good-for (pbp41): the evidence rows and the weekly sample are service-only. (Reports are read by their reporter.)
        'good_for_evidence', 'good_for_samples',
        -- pdrdt: Reddit mention counts are for the discovery writer and the service key only.
        'reddit_mention_counts',
        -- pdig: the Instagram trends job's counts are service-only (the writer's role has its own policies).
        'discovery_trend_tag_days', 'discovery_trend_venue_days', 'discovery_trend_area_days',
        'discovery_trend_own_posts', 'discovery_trend_targets', 'discovery_trend_runs',
        -- pt41: the shared album on a happened Plan is API-only (the API checks member or guest token).
        'plan_album_photos',
        -- ps34: turned-down options, sent reminders, "Still coming?" answers and guests' bill parts are API-only.
        'plan_rejects', 'plan_reminders_sent', 'plan_still_coming', 'square_up_guest_shares',
        -- pt36: the line for a seat is API-only (the organiser sees it through the plan view).
        'plan_seat_line',
        -- pt38: a guest's limits are API-only.
        'plan_guest_limits',
        -- idecide-suggest: what a guest types is API-only.
        'plan_guest_words',
        -- idecide-suggest: what the limits on a plan's link count, nothing about who; API-only.
        'plan_guest_counts',
        -- pt28: "tell me if a table or ticket frees up" alerts are API-only.
        'freed_alerts',
        -- pb5: the made-up places the booking agent may book are API-only.
        'demo_venues',
        -- pt35b: guests' "Still coming?" answers are API-only, like members'.
        'plan_guest_still_coming',
        -- pb2b: "Tell me when it opens" dates are API-only.
        'plus_open_requests'],

  'service-only tables are not granted to anyone');

-- 3. Functions -------------------------------------------------------------------------------------
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null, 'every security-definer function pins its search_path');
select set_eq(
  $$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'EXECUTE') $$,
  array['places_pins', 'place_category_counts', 'actor', 'is_staff', 'is_blocked_between', 'comment_across_block', 'flag_on',
        'flag_on_country', 'place_is_live', 'source_readable', 'is_venue_staff', 'review_text_on', 'event_is_live', 'event_source_live', 'plan_kept_place',
        'is_crew_member', 'is_plan_member', 'is_plan_host', 'plan_setting', 'has_accepted_rsvp',
        'audience_allows', 'take_visible', 'booking_plan', 'caller_role', 'shares_group', 'is_plan_organiser',
        -- B09: Realtime asks it whether the signed-in caller may listen to a Plan's topic.
        'plan_topic_member',
        -- pex20: the policy on activities asks it whether a thing to do has a readable source.
        'activity_has_source',
        -- ps13: the places search, run as the caller, asks it whether a place is for going out.
        'is_going_out',
        -- pxanyage2: the places policy, run as the caller, asks it whether a place is a casino or a strip club.
        'is_kept_out',
        -- ps209: the read policies on ratings and excerpts ask for an own source's market and review-text switch.
        -- Approved by Nilay 11 Dec 2026, DECISIONS.md #47.
        'own_row_market_on', 'source_review_text_on',
        -- pt39: the votes policy asks whether a plan's votes are hidden until the vote closes.
        'plan_votes_hidden',
        -- pu2: the source-quality view calls it as the reader; it answers zero to anyone not staff.
        'source_quality_extra',
        -- pf18: the Takes policy asks whether a Take's place or event is listed (or merged into one that is).
        'take_listed',
        -- pxl6r: the place page asks which web address may be shown; the lists and the map whether the reader's rule hid
        -- a place. Both answer about what anybody may see.
        'place_website_shown', 'event_link_may_show', 'event_ticket_shown', 'place_rule_hidden'],
  'the app roles can call only the map reads and the yes/no policy helpers');
select ok(not has_function_privilege('authenticated', 'private.delete_account(uuid, boolean)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.purge_source(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.export_user_data(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.use_approval(uuid, uuid, text, text, uuid, jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.claim_payment_intent(uuid, uuid, uuid, jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.claim_refund_send(uuid)', 'EXECUTE'),
  'data-rights, purge, sweep and approval functions are for the service key only');

-- 4. Each wrong role tries every table and fails ---------------------------------------------------
-- Writes as a signed-out visitor.
select is(pg_temp.try('anon', format('insert into public.%I default values', name)), '42501',
          format('anon cannot insert into %s', name)) from rel
where not is_view and name not in ('waitlist', 'venue_claims', 'event_submissions', 'takedown_requests');
select is(pg_temp.try('anon', format('delete from public.%I where false', name)), '42501',
          format('anon cannot delete from %s', name)) from rel where not is_view;
select is(pg_temp.try('anon', format('update public.%I set %I = %I where false', r.name, a.attname, a.attname)), '42501',
          format('anon cannot update %s', r.name))
from rel r join lateral (select attname from pg_attribute
                where attrelid = ('public.' || quote_ident(r.name))::regclass and attnum > 0 and not attisdropped
                  and attidentity = '' and attgenerated = '' order by attnum limit 1) a on true
where not r.is_view;
select isnt(pg_temp.try('anon', format('insert into public.%I default values', name)), 'ok',
            format('anon cannot insert into view %s', name)) from rel where is_view;

-- Writes as a signed-in stranger, except the few own-data tables (tested by row in 002 to 007).
select is(pg_temp.try('carol', format('insert into public.%I default values', name)), '42501',
          format('a signed-in user cannot insert into %s', name))
from rel where not is_view and name not in ('user_profiles', 'user_sensitive', 'saves', 'notification_prefs',
                                            'waitlist', 'venue_claims', 'event_submissions', 'takedown_requests');
select is(pg_temp.try('carol', format('delete from public.%I where false', name)), '42501',
          format('a signed-in user cannot delete from %s', name))
from rel where not is_view and name not in ('user_sensitive', 'saves', 'notification_prefs');
select is(pg_temp.try('carol', format('update public.%I set %I = %I where false', r.name, a.attname, a.attname)), '42501',
          format('a signed-in user cannot update %s', r.name))
from rel r join lateral (select attname from pg_attribute
                where attrelid = ('public.' || quote_ident(r.name))::regclass and attnum > 0 and not attisdropped
                  and attidentity = '' and attgenerated = '' order by attnum limit 1) a on true
where not r.is_view and r.name not in ('user_profiles', 'user_sensitive', 'saves', 'notification_prefs');
select isnt(pg_temp.try('carol', format('insert into public.%I default values', name)), 'ok',
            format('a signed-in user cannot insert into view %s', name)) from rel where is_view;

-- Reads as a signed-out visitor: everything that is not public is refused outright.
select is(pg_temp.rows('anon', format('select 1 from public.%I', name)), -1::bigint,
          format('anon cannot read %s', name))
from rel where name not in (select name from anon_readable);

-- More rows about other people, so the stranger check below has something to find in most tables.
insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-00000000cee1', 'Test crew', pg_temp.uid('alice'));
insert into public.crew_members (crew_id, user_id) values ('00000000-0000-4000-8000-00000000cee1', pg_temp.uid('bob'));
insert into public.plan_availability (plan_id, user_id, answer) values (pg_temp.id('plan'), pg_temp.uid('bob'), 'works');
insert into public.plan_results (plan_id, winning_pitch_id, locked_how, engine_version, weights_version)
values (pg_temp.id('plan'), pg_temp.id('pitch'), 'deadline', 'test', 'test');
insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to)
values ('00000000-0000-4000-8000-0000000005a1', pg_temp.id('plan'), pg_temp.uid('alice'), 600000, 'KES', 'even', 'organiser');
insert into public.square_up_shares (square_up_id, user_id, amount_minor) values ('00000000-0000-4000-8000-0000000005a1', pg_temp.uid('bob'), 200000);
insert into public.refunds (intent_id, amount_minor, reason, who_acts, due_by) values (pg_temp.id('intent'), 300000, 'venue_declined', 'partner', now());
insert into public.payment_events (intent_id, kind) values (pg_temp.id('intent'), 'callback');
insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
values (pg_temp.uid('alice'), 'booking_send', 'bookings', pg_temp.id('booking'), '{}', 'x', now() + interval '5 minutes');
insert into public.visits (user_id, place_id, visit_date, evidence) values (pg_temp.uid('bob'), pg_temp.id('P1'), current_date, 'self');
insert into public.venue_claims (place_id, user_id, method, terms_version) values (pg_temp.id('P1'), pg_temp.uid('vince'), 'code', 'v1');
insert into public.data_requests (user_id, type) values (pg_temp.uid('bob'), 'export');
insert into public.reports (reporter_id, target_table, target_id, reason) values (pg_temp.uid('bob'), 'takes', pg_temp.id('take_live'), 'test');
insert into public.notifications (user_id, type) values (pg_temp.uid('bob'), 'test');
insert into public.notification_prefs (user_id, type) values (pg_temp.uid('bob'), 'test');
insert into public.devices (user_id, push_token, platform) values (pg_temp.uid('bob'), 'test-token', 'ios');
insert into public.follows values (pg_temp.uid('alice'), pg_temp.uid('bob'));
insert into public.blocks values (pg_temp.uid('alice'), pg_temp.uid('dave'));
insert into public.contact_matches values (pg_temp.uid('alice'), pg_temp.uid('bob'));
insert into public.take_drafts (author_id, draft_text) values (pg_temp.uid('bob'), 'x');
insert into public.take_reactions values (pg_temp.id('take_pending'), pg_temp.uid('bob'), 'helpful');
insert into public.usage_counters (user_id, day, meter) values (pg_temp.uid('bob'), current_date, 'asks');
insert into public.saves (user_id, place_id) values (pg_temp.uid('bob'), pg_temp.id('P1'));
insert into public.taste_profiles (user_id) values (pg_temp.uid('bob'));
insert into public.consents (user_id, type, granted, wording_version, surface) values (pg_temp.uid('bob'), 'location', true, 'v1', 'test');
insert into public.field_reports (user_id, target_table, target_id, claim) values (pg_temp.uid('bob'), 'places', pg_temp.id('P1'), 'closed');
insert into public.event_submissions (submitter_id, channel) values (pg_temp.uid('bob'), 'app');
insert into public.collections (owner_id, title) values (pg_temp.uid('bob'), 'Private list');
insert into public.whatsapp_contacts (phone_hash, user_id) values ('test-hash', pg_temp.uid('bob'));
insert into public.agent_runs (agent, user_id, trigger) values ('finder', pg_temp.uid('bob'), 'ask');
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values (pg_temp.uid('bob'), 'place', pg_temp.id('P1'), 'date_night');
update public.places set phone = '+000 test' where id = pg_temp.id('P2');   -- writes places_history
-- pex20: a thing to do with a link and a value from our own checks.
insert into public.activities (id, city_id, area_id, title, kind, point, listing_status)
select '00000000-0000-4000-8000-0000000ac701', c.id, (select id from public.areas where city_id = c.id order by slug limit 1),
       'Test forest walk', 'outdoors', extensions.st_setsrid(extensions.st_makepoint(36.83, -1.24), 4326)::extensions.geography, 'live'
from public.cities c where c.slug = 'nairobi';
insert into public.activity_sources (activity_id, source_id, url)
values ('00000000-0000-4000-8000-0000000ac701', (select id from public.sources where key = 'staff'), 'https://activities.example/forest');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class)
values ('00000000-0000-4000-8000-0000000ac701', 'setting', '"outdoor"', (select id from public.sources where key = 'staff'), 'ours');

-- Reads as a signed-in stranger: in every non-public table and view Carol may read, Carol sees no
-- row that is not about Carol. Tables the role may not read at all must refuse (-1).
create temp table own_cols as
  select table_name, array_agg(column_name) as cols from private.user_columns()
  where has_column_privilege('authenticated', 'public.' || quote_ident(table_name), column_name, 'SELECT')
  group by table_name;
insert into own_cols values ('users', array['id']) on conflict do nothing;
select is(
  pg_temp.rows('carol', format('select 1 from public.%I t where true %s', r.name,
    coalesce((select string_agg(format(' and %I is distinct from %L', c, pg_temp.uid('carol')), '')
              from own_cols o, unnest(o.cols) c where o.table_name = r.name), ''))),
  case when has_any_column_privilege('authenticated', 'public.' || quote_ident(r.name), 'SELECT') then 0 else -1 end::bigint,
  format('a stranger sees nothing of other people in %s', r.name))
from rel r where r.name not in (select name from anon_readable);

-- Sanity: the fixture really has rows there, so the zeros above mean something.
select cmp_ok(pg_temp.rows('service', format('select 1 from public.%I', name)), '>', 0::bigint,
              format('fixture has rows in %s', name))
from unnest(array['plans', 'plan_members', 'votes', 'plan_private_needs', 'pitches', 'plan_messages', 'party_details',
                  'party_rsvps', 'bookings', 'booking_messages', 'booking_events', 'payment_intents', 'user_sensitive',
                  'user_profiles', 'staff_roles', 'venue_staff', 'agent_actions', 'audit_log', 'crews', 'crew_members',
                  'plan_availability', 'plan_results', 'square_ups', 'square_up_shares', 'refunds', 'payment_events',
                  'user_approvals', 'visits', 'venue_claims', 'data_requests', 'reports', 'notifications',
                  'notification_prefs', 'devices', 'follows', 'blocks', 'contact_matches', 'take_drafts', 'take_reactions',
                  'usage_counters', 'saves', 'taste_profiles', 'consents', 'field_reports', 'event_submissions',
                  'whatsapp_contacts', 'agent_runs', 'places_history', 'users', 'good_for_reports',
                  'activities', 'activity_sources', 'activity_field_values']) as name;

-- pex20: the new tables are in the check above, and nothing around them is open to the app roles.
select is(
  (select array_agg(name order by name) from rel where name in ('activities', 'activity_field_values', 'activity_sources')),
  array['activities', 'activity_field_values', 'activity_sources'],
  'the coverage check lists the three new activity tables');
select ok((select relrowsecurity from pg_class where oid = 'ranking.activity_docs'::regclass),
  'ranking.activity_docs has row-level security on');
select ok(not has_any_column_privilege('anon', 'ranking.activity_docs', 'SELECT')
          and not has_any_column_privilege('authenticated', 'ranking.activity_docs', 'SELECT')
          and not has_any_column_privilege('service_role', 'ranking.activity_docs', 'SELECT'),
  'the activity search documents are reachable only through functions');
select ok(not has_function_privilege('authenticated', 'private.activity_takedown(text, text, uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.activity_takedown(text, text, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.admin_remove_activity(uuid, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.activity_remove_by_domain(text, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.activity_drop_facts(uuid[], uuid[], text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'ranking.refresh_activities(uuid[])', 'EXECUTE')
          and has_function_privilege('service_role', 'private.activity_takedown(text, text, uuid)', 'EXECUTE'),
  'activity takedown and purge functions are for the service key only');
select ok(not has_function_privilege('service_role', 'private.admin_remove_activity(uuid, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.admin_remove_activity(uuid, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.admin_remove_activity(uuid, text)', 'EXECUTE'),
  'the service key cannot call the admin_ remove function directly (it uses activity_takedown)');

select * from finish();
rollback;
