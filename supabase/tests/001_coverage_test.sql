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
insert into anon_readable values ('app_config'), ('areas'), ('categories'), ('cities'), ('collection_items'),
  ('collections'), ('curated_collections'), ('deals'), ('deposit_rules'), ('event_series'), ('event_sessions'),
  ('events'), ('menu_items'), ('menus'), ('place_external_ids'), ('place_photos'), ('place_ratings_external'),
  ('place_review_excerpts'), ('place_stats'), ('place_tags'), ('places'), ('public_profiles'), ('tags'),
  ('take_comments'), ('take_media'), ('takes'), ('venue_changes'), ('venue_replies');

-- 1. Row-level security on everywhere ------------------------------------------------------------
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'pseudo') and c.relkind in ('r', 'p') and not c.relrowsecurity
     and c.relname <> 'spatial_ref_sys'),
  null, 'every table in public and pseudo has row-level security on');

-- 2. Grants are exactly the planned ones -----------------------------------------------------------
select set_eq(
  $$ select name from rel where has_table_privilege('anon', 'public.' || quote_ident(name), 'SELECT') $$,
  $$ select name from anon_readable $$,
  'signed-out visitors can read exactly the public tables');

select set_eq(
  $$ select name from rel where has_table_privilege('authenticated', 'public.' || quote_ident(name), 'INSERT') $$,
  array['user_profiles', 'user_sensitive', 'saves', 'notification_prefs'],
  'signed-in users can insert only into their own profile, sensitive profile, saves and notification settings');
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
     has_table_privilege('anon', 'public.' || quote_ident(name), 'INSERT')
     or has_any_column_privilege('anon', 'public.' || quote_ident(name), 'UPDATE')
     or has_table_privilege('anon', 'public.' || quote_ident(name), 'DELETE')),
  0, 'signed-out visitors can write nothing');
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
  array['answer_cache', 'audit_anchors', 'events_raw', 'page_cache', 'warehouse_tombstones'],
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
  array['places_pins', 'place_category_counts', 'actor', 'is_staff', 'is_blocked_between', 'flag_on',
        'flag_on_country', 'place_is_live', 'source_readable', 'is_venue_staff', 'review_text_on', 'event_is_live',
        'is_crew_member', 'is_plan_member', 'is_plan_host', 'plan_setting', 'has_accepted_rsvp',
        'audience_allows', 'take_visible', 'booking_plan'],
  'the app roles can call only the map reads and the yes/no policy helpers');
select ok(not has_function_privilege('authenticated', 'private.delete_account(uuid, boolean)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.purge_source(uuid, uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.export_user_data(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.use_approval(uuid, uuid, text, text)', 'EXECUTE'),
  'data-rights, purge, sweep and approval functions are for the service key only');

-- 4. Each wrong role tries every table and fails ---------------------------------------------------
-- Writes as a signed-out visitor.
select is(pg_temp.try('anon', format('insert into public.%I default values', name)), '42501',
          format('anon cannot insert into %s', name)) from rel where not is_view;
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
from rel where not is_view and name not in ('user_profiles', 'user_sensitive', 'saves', 'notification_prefs');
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

-- Reads as a signed-in stranger: in every non-public table and view, Carol sees no row that is not
-- about Carol (the fixture fills plans, votes, needs, bookings, payments, audit rows and more).
create temp table own_cols as
  select table_name, array_agg(column_name) as cols from private.user_columns() group by table_name;
insert into own_cols values ('users', array['id']) on conflict do nothing;
select cmp_ok(
  pg_temp.rows('carol', format('select 1 from public.%I t where true %s', r.name,
    coalesce((select string_agg(format(' and %I is distinct from %L', c, pg_temp.uid('carol')), '')
              from own_cols o, unnest(o.cols) c where o.table_name = r.name), ''))),
  '<=', 0::bigint, format('a stranger sees nothing of other people in %s (0 rows, or refused)', r.name))
from rel r where r.name not in (select name from anon_readable);

-- Sanity: the fixture really has rows there, so the zeros above mean something.
select cmp_ok(pg_temp.rows('service', format('select 1 from public.%I', name)), '>', 0::bigint,
              format('fixture has rows in %s', name))
from unnest(array['plans', 'plan_members', 'votes', 'plan_private_needs', 'pitches', 'plan_messages', 'party_details',
                  'party_rsvps', 'bookings', 'booking_messages', 'booking_events', 'payment_intents', 'user_sensitive',
                  'user_profiles', 'staff_roles', 'venue_staff', 'agent_actions', 'audit_log']) as name;

select * from finish();
rollback;
