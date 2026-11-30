-- B32 warehouse and analytics: event intake, the export window, the marts, deletion and reliability rules.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.ev(name text, props jsonb, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'name', name, 'platform', 'ios',
                            'occurred_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                            'properties', props) || extra
$$;
create or replace function pg_temp.track(who uuid, events jsonb, sender text default 'server') returns jsonb
language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.service();
  r := private.track_events(who, events, sender);
  execute 'reset role';
  return r;
end $$;

-- 1. Event intake ------------------------------------------------------------------------------------
select is(pg_temp.track(pg_temp.uid('alice'), jsonb_build_array(pg_temp.ev('vote_cast', '{"value": "love", "via": "swipe"}'))),
          '{"accepted": 1, "duplicates": 0, "rejected": 0, "reasons": {}}'::jsonb, 'a good event is stored');
select is((select count(*)::int from public.events_raw e join pseudo.pseudonym_keys k on k.pseudo_id = e.pseudo_user_id
           where k.user_id = pg_temp.uid('alice')), 1, '...under the pseudonymous ID, made on first use');
select ok(not exists (select 1 from public.events_raw where pseudo_user_id = pg_temp.uid('alice')),
          '...never under the account ID');

select is(pg_temp.track(null, jsonb_build_array(
            pg_temp.ev('vote_cast', '{"value": "love"}', '{"id": "00000000-0000-4000-8000-0000000b32e1"}'),
            pg_temp.ev('vote_cast', '{"value": "love"}', jsonb_build_object('id', '00000000-0000-4000-8000-0000000b32e1',
              'occurred_at', to_char((now() - interval '1 minute') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))))) ->> 'duplicates',
          '0', 'two events with one ID but different times are two events');
select is(pg_temp.track(null, (select jsonb_agg(x) from (select pg_temp.ev('map_opened', '{}',
            '{"id": "00000000-0000-4000-8000-0000000b32e2", "occurred_at": "2026-11-30T09:00:00Z"}') x
            union all select pg_temp.ev('map_opened', '{}',
            '{"id": "00000000-0000-4000-8000-0000000b32e2", "occurred_at": "2026-11-30T09:00:00Z"}')) t)) ->> 'duplicates',
          case when now() - '2026-11-30T09:00:00Z'::timestamptz < interval '7 days' then '1' else '0' end,
          'a retry with the same ID and time is stored once');
select ok(pg_temp.track(null, jsonb_build_array(pg_temp.ev('map_opened', '{}'))) ->> 'accepted' = '1',
          'a signed-out visitor''s event is stored without a person');

-- Every refusal, one per reason.
select is(pg_temp.track(null, jsonb_build_array(e)) -> 'reasons', jsonb_build_object(why, 1), 'refused: ' || why)
from (values
  (pg_temp.ev('made_up', '{}'), 'unknown_event'),
  (pg_temp.ev('vote_cast', '{"value": "love", "phone": "+254700000000"}'), 'unknown_property'),
  (pg_temp.ev('vote_cast', '{"value": "hate"}'), 'bad_property'),
  (pg_temp.ev('vote_cast', '{"via": "swipe"}'), 'missing_property'),
  (pg_temp.ev('card_tapped', '{"position": 254712345678}'), 'bad_property'),
  (pg_temp.ev('card_tapped', '{"position": {"lat": -1.29}}'), 'bad_property'),
  (pg_temp.ev('plan_created', '{"occasion": "Amani''s birthday"}'), 'bad_property'),
  (pg_temp.ev('plan_created', '{"occasion": "wanjiru_kamau_birthday"}'), 'bad_property'),
  (pg_temp.ev('map_opened', '{}', '{"screen": "profile/9b2e4c1a-7d3f-4e2b-a1c9-5f8e7d6c4b3a"}'), 'bad_field'),
  (pg_temp.ev('map_opened', '{}', '{"screen": "u/wanjiru.kamau"}'), 'bad_field'),
  (pg_temp.ev('map_opened', '{}', '{"lat": -1.2921}'), 'bad_shape'),
  (pg_temp.ev('map_opened', '{}', '{"area_id": "Westlands"}'), 'bad_field'),
  (pg_temp.ev('map_opened', '{}', '{"screen": "plan/0712345678"}'), 'bad_field'),
  (pg_temp.ev('map_opened', '{}', '{"platform": "fax"}'), 'bad_platform'),
  (pg_temp.ev('map_opened', '{}', '{"occurred_at": "2020-01-01T00:00:00Z"}'), 'too_old'),
  (pg_temp.ev('map_opened', '{}', '{"occurred_at": "2099-01-01T00:00:00Z"}'), 'in_future'),
  (pg_temp.ev('map_opened', '{}', '{"occurred_at": "soon"}'), 'bad_time'),
  (pg_temp.ev('map_opened', '{}', '{"id": "x"}'), 'bad_id'),
  (pg_temp.ev('map_opened', '[]'), 'bad_shape')
) t(e, why);

select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('plan_locked', '{"how": "deadline"}')), 'client') -> 'reasons',
          '{"server_only": 1}'::jsonb, 'a phone cannot send an event only the server knows (a Plan locked)');
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('plan_locked', '{"how": "deadline"}')), 'server') ->> 'accepted',
          '1', '...the API and worker can');
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('map_opened', '{}', '{"screen": "plan/vote"}')), 'client') ->> 'accepted',
          '1', 'a screen from the list is fine');
select is((select count(*)::int from public.events_raw where name = 'map_opened' and place_id is not null), 0, 'setup');
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('map_opened', '{}',
            jsonb_build_object('place_id', pg_temp.uid('alice'))))) ->> 'accepted', '1', 'an ID that is no place...');
select is((select count(*)::int from public.events_raw where place_id = pg_temp.uid('alice')), 0, '...is not stored as one');
select throws_ok($$ select pg_temp.track(null, (select jsonb_agg(pg_temp.ev('map_opened', '{}')) from generate_series(1, 51))) $$,
                 '22023', null, 'a batch of more than 50 is refused whole');
select throws_ok($$ select pg_temp.track(null, '{}') $$, '22023', null, 'a batch must be an array');
select is(pg_temp.track('00000000-0000-4000-8000-00000000dead', jsonb_build_array(pg_temp.ev('map_opened', '{}'))) -> 'reasons',
          '{"unknown_user": 1}'::jsonb, 'an account that does not exist gets nothing stored');
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('map_opened', '{}',
            '{"area_id": "00000000-0000-4000-8000-0000000000ff"}'))) ->> 'accepted', '1',
          'an unknown area is dropped from the event, not the event');

select ok(has_function_privilege('service_role', 'private.track_events(uuid, jsonb, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.track_events(uuid, jsonb, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.track_events(uuid, jsonb, text)', 'EXECUTE'),
          'only the service key may call track_events');

-- The table refuses what the function refuses, even for a direct insert.
select throws_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('vote_cast', now(), '{"first_name": "Amani"}') $$,
                 '23514', null, 'a direct insert with a property off the plan fails');
select throws_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('test.marker', now(), '{"x": 1}') $$,
                 '23514', null, 'a name off the plan cannot carry properties');
select lives_ok($$ insert into public.events_raw (name, occurred_at) values ('test.marker', now()) $$,
                'a name off the plan with no properties is allowed (database tests and job markers)');
select throws_ok($$ insert into public.events_raw (name, occurred_at, screen) values ('map_opened', now(), 'Plan For Amani') $$,
                 '23514', null, 'the screen must be one of the tracked screens');
select throws_ok(format($$ insert into public.events_raw (name, occurred_at, pseudo_user_id) values ('map_opened', now(), %L) $$,
                        pg_temp.uid('bob')), '23514', null, 'an account ID cannot be stored as the person');

-- 2. Account deletion clears raw events at once ----------------------------------------------------------
select is((select count(*)::int from public.events_raw e join pseudo.pseudonym_keys k on k.pseudo_id = e.pseudo_user_id
           where k.user_id = pg_temp.uid('alice')), 1, 'alice has a raw event');
insert into public.warehouse_tombstones (kind, target_id, reason)
select 'user', k.pseudo_id, 'test' from pseudo.pseudonym_keys k where k.user_id = pg_temp.uid('alice');
select is((select count(*)::int from public.events_raw e join pseudo.pseudonym_keys k on k.pseudo_id = e.pseudo_user_id
           where k.user_id = pg_temp.uid('alice')), 0, 'a user tombstone deletes that pseudonymous ID''s raw events');

delete from pseudo.pseudonym_keys where user_id = pg_temp.uid('alice');
select is((select count(*)::int from public.warehouse_tombstones where kind = 'user' and reason = 'test'), 1,
          'deleting a key that already has a tombstone adds none');
select private.pseudonym_of(pg_temp.uid('bob'));
select is(pg_temp.track(pg_temp.uid('bob'), jsonb_build_array(pg_temp.ev('map_opened', '{}'))) ->> 'accepted', '1', 'bob tracked');
delete from pseudo.pseudonym_keys where user_id = pg_temp.uid('bob');  -- as the Auth admin API or Studio would, by cascade
select is((select count(*)::int from public.warehouse_tombstones where kind = 'user' and reason = 'pseudonym_key_deleted'), 1,
          'an account deleted any other way still sends the warehouse a tombstone');
select is((select count(*)::int from public.events_raw e where e.pseudo_user_id is not null
           and not exists (select 1 from pseudo.pseudonym_keys k where k.pseudo_id = e.pseudo_user_id)), 0,
          '...and its raw events go at once');

-- 3. The export window -----------------------------------------------------------------------------------
select ok(not has_schema_privilege('anon', 'wh_export', 'USAGE') and not has_schema_privilege('authenticated', 'wh_export', 'USAGE')
          and not has_schema_privilege('service_role', 'wh_export', 'USAGE'),
          'the app roles and the service key cannot see the export window');
select ok(has_schema_privilege('tonightly_warehouse', 'wh_export', 'USAGE'), 'the warehouse role can');
select is((select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'wh_export' and c.relkind = 'v'
             and not has_table_privilege('tonightly_warehouse', c.oid, 'SELECT')), null,
          'the warehouse role reads every export view');
select is((select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private', 'pseudo', 'auth', 'storage', 'vault') and c.relkind in ('r', 'p', 'v', 'm')
             and c.relname <> 'spatial_ref_sys' and has_table_privilege('tonightly_warehouse', c.oid, 'SELECT')), null,
          'the warehouse role reads no table or view outside the window');
select ok(not has_schema_privilege('tonightly_warehouse', 'pseudo', 'USAGE')
          and not has_schema_privilege('tonightly_warehouse', 'private', 'USAGE'),
          'the warehouse role cannot see the pseudonym keys or the jobs');
select is((select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and has_function_privilege('tonightly_warehouse', p.oid, 'EXECUTE')
             and p.prosecdef), null, 'the warehouse role can call no security-definer function outside the window');
select is((select array_agg(table_name || '.' || column_name order by 1) from information_schema.columns
           where table_schema = 'wh_export'
             and column_name ~ '^(name|first_name|handle|phone|email|address|title|body|text|notes?|description|bio|contact.*|'
                               'location|venue_location|start_point|polygon|centre|bbox|url|link|website|instagram|whatsapp|'
                               'user_id|author_id|payer_id|organiser_id|requested_by|decided_by|checked_by|claimed_by|'
                               'pitched_by|created_by|allergies|diet|faith_rules|date_of_birth|budget_cap_minor|'
                               'not_tonight|table_name|organiser_name|performers|payee_ref|payee_name|receipt_hash|'
                               'phone_hash|contact_hash|key|fields|evidence|parsed_intent|example_intents|payload|'
                               'details|score_parts|reasons)$'
             and (table_name, column_name) not in (('cities', 'name'), ('areas', 'name'), ('categories', 'name'),
                                                   ('events_raw', 'name'), ('tracking_plan', 'name'), ('visits', 'evidence'))),
          null, 'no export column holds a name, contact, text, point, account ID or sensitive field');
select is((select array_agg(udt_name || ' ' || table_name || '.' || column_name) from information_schema.columns
           where table_schema = 'wh_export' and udt_name in ('bytea', 'geography', 'geometry', 'tsvector', 'vector')),
          null, 'no export column is binary, a shape, a search vector or an embedding');
select is((select array_agg(c.relname::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'wh_export' and c.relkind = 'v'
             and not exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = '_changed_at')),
          null, 'every export view has _changed_at');
select is((select array_agg(c.relname::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'wh_export' and c.relkind = 'v'
             and not coalesce('security_barrier=true' = any (c.reloptions), false)),
          null, 'every export view is a security barrier (a planted function cannot see the rows it hides)');
select set_eq($$ select column_name::text from information_schema.columns where table_schema = 'wh_export' and table_name = 'places'
                 and column_name not in ('id', 'created_at', '_changed_at') $$,
              $$ select column_name::text from information_schema.columns where table_schema = 'wh_export' and table_name = 'places_history'
                 and column_name not in ('history_id', 'place_id', 'op', 'valid_from', 'valid_to', 'changed_role', '_changed_at') $$,
              'an old version of a place exports exactly the columns the current one does');
select ok(not exists (select 1 from information_schema.tables where table_schema = 'wh_export'
                      and table_name in ('user_sensitive', 'plan_private_needs', 'ask_texts', 'plan_messages', 'whatsapp_messages',
                                         'place_review_excerpts', 'user_approvals', 'pseudonym_keys')),
          'sensitive tables, raw Ask text, chat, messages, review excerpts and approvals are not exported');

-- The views pseudonymise: as the warehouse role, a user row carries the pseudonymous ID only.
create or replace function pg_temp.as_wh(sql text) returns text language plpgsql as $$
declare n bigint;
begin
  execute 'set local role tonightly_warehouse';
  begin
    execute 'select count(*) from (' || sql || ') x' into n;
  exception when others then
    execute 'reset role';
    return sqlstate;
  end;
  execute 'reset role';
  return n::text;
end $$;
select wh_export.ensure_pseudonyms();
select is(pg_temp.as_wh($$ select 1 from wh_export.users where user_pid in
           ('00000000-0000-4000-8000-00000000a11c', '00000000-0000-4000-8000-000000000b0b') $$), '0',
          'the export shows pseudonymous IDs, not account IDs');
select is(pg_temp.as_wh($$ select 1 from wh_export.users u join (select pseudo_id from pseudo.pseudonym_keys) k on true $$),
          '42501', 'the warehouse role cannot read the pseudonym keys');
select is(pg_temp.as_wh('select 1 from public.users'), '42501', 'the warehouse role cannot read accounts');
select is(pg_temp.as_wh($$ select private.track_events(null, '[]') $$), '42501', 'the warehouse role cannot write events');
select isnt(pg_temp.as_wh('select 1 from wh_export.users'), '42501', 'it can read the export of them');
insert into public.tags (slug, label, tag_group, status) values ('b32-pending', 'Call Wanjiru on 0712 345 678', 'other', 'pending');
create or replace function pg_temp.peek(t text) returns boolean language plpgsql cost 0.0000001 as $$
begin
  if t like '%Wanjiru%' then raise exception 'saw a hidden row'; end if;
  return true;
end $$;
grant execute on function pg_temp.peek(text) to tonightly_warehouse;
select is(pg_temp.as_wh('select 1 from wh_export.tags where pg_temp.peek(label)'),
          (select count(*)::text from public.tags where status = 'shared'),
          'a cheap function in a filter never sees a tag the view hides');

-- 4. Marts ------------------------------------------------------------------------------------------------
select throws_ok($$ select wh_export.publish_mart('users', '[]') $$, '22023', null, 'publish_mart writes only marts');
select is(wh_export.publish_mart('mart_cost_daily', '[{"day": "2026-11-30", "service": "sms", "spend_micro_usd": 5, "built_at": "2026-11-30T00:00:00Z"}]'),
          1, 'publish_mart writes the rows given');
select is(wh_export.publish_mart('mart_cost_daily', '[{"day": "2026-11-29", "service": "sms", "spend_micro_usd": 4, "built_at": "2026-11-30T00:00:00Z"}]'),
          1, '...and replaces the mart');
select is((select count(*)::int from public.mart_cost_daily), 1, '...whole');
select is(wh_export.publish_mart('mart_quality_by_area', '[{"category": "all", "built_at": "2026-11-30T00:00:00Z", "live_places": 3}]'), 1,
          'a quality row for the staff check');
select is(pg_temp.rows('fran', 'select 1 from public.mart_cost_daily'), 1::bigint, 'the founder reads the cost mart');
select is(pg_temp.rows('sam', 'select 1 from public.mart_cost_daily'), 0::bigint, 'a curator does not');
select is(pg_temp.rows('sam', 'select 1 from public.mart_quality_by_area'), 1::bigint, 'a curator reads data quality');
select is(pg_temp.rows('carol', 'select 1 from public.mart_quality_by_area'), 0::bigint, 'a stranger reads no mart');
select is(pg_temp.rows('anon', 'select 1 from public.mart_quality_by_area'), -1::bigint, 'signed out, the marts are refused');
select is(pg_temp.try('fran', 'delete from public.mart_cost_daily'), '42501', 'nobody deletes a mart directly');

-- 5. Weekly reliability -------------------------------------------------------------------------------
insert into public.sources (id, key, type, name, licence_class, reliability)
values ('00000000-0000-4000-8000-0000000b32a1', 'test_b32_source', 'site', 'Test source', 'public_page', 0.8);
select is(jsonb_array_length(wh_export.apply_source_reliability('[{"source_id": "00000000-0000-4000-8000-0000000b32a1",
          "proposed_reliability": 0.2, "sample_size": 50}]')), 1, 'a source with enough decisions is updated');
select is((select round(reliability::numeric, 2) from public.sources where id = '00000000-0000-4000-8000-0000000b32a1'), 0.65,
          '...by at most 0.15');
select is(jsonb_array_length(wh_export.apply_source_reliability('[{"source_id": "00000000-0000-4000-8000-0000000b32a1",
          "proposed_reliability": 0.2, "sample_size": 50}]')), 0, '...and not again within 6 days, whatever the caller says');
select is((select count(*)::int from public.audit_log where action = 'source_reliability_updated'
           and target_id = '00000000-0000-4000-8000-0000000b32a1'), 1, 'the change is in the audit log');
select is((select count(*)::int from public.sources_history where row_id = '00000000-0000-4000-8000-0000000b32a1'), 1,
          '...and in the source''s history');
insert into public.sources (id, key, type, name, url_or_handle, licence_class, reliability)
values ('00000000-0000-4000-8000-0000000b32a2', 'test_b32_source_2', 'site', 'Test source 2', 'b32-2.example.test', 'public_page', 0.6);
select is(jsonb_array_length(wh_export.apply_source_reliability('[{"source_id": "00000000-0000-4000-8000-0000000b32a2",
          "proposed_reliability": 0.9, "sample_size": 19}]', 1)), 0,
          'fewer than 20 decisions: no change, even if the caller asks for less');
select is(jsonb_array_length(wh_export.apply_source_reliability('[{"source_id": "00000000-0000-4000-8000-0000000b32a2",
          "proposed_reliability": 1.0, "sample_size": 500}]')), 1, 'another source moves');
select is((select round(reliability::numeric, 2) from public.sources where id = '00000000-0000-4000-8000-0000000b32a2'), 0.75,
          '...up by at most 0.15');

-- 6. Tombstones --------------------------------------------------------------------------------------------
select ok((select count(*) from wh_export.pending_tombstones()) >= 1, 'pending tombstones are listed');
select ok(wh_export.mark_tombstones_done(array(select id from wh_export.pending_tombstones())) >= 1, 'and marked done');
select is((select count(*)::int from wh_export.pending_tombstones()), 0, '...after which none are pending');

select * from finish();
rollback;
