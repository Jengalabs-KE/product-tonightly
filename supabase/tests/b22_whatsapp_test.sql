-- B22 WhatsApp go-live: who can read the WhatsApp tables, append-only consent proof, the opt-in
-- methods, the service-only functions and the table sweep.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Made-up rows (hashes are random hex, numbers in the reserved fake range).
insert into public.whatsapp_optouts (phone_hash, since) values ('ph_00000000000000000000000000000b22', now());
insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
values ('00000000-0000-4000-8000-000000000b22', 'ph_00000000000000000000000000000b22', 'wa_plan_updates', true, 'whatsapp_reply', 'wa-join-v1', now());
insert into public.whatsapp_member_links (member_ref, phone_hash) values (pg_temp.uid('bob')::text, 'ph_00000000000000000000000000000b22');
insert into public.whatsapp_plan_threads (plan_ref, phone_hash, added_at) values (pg_temp.id('plan')::text, 'ph_00000000000000000000000000000b22', now());
insert into public.whatsapp_booking_threads (booking_ref, plan_ref, venue_ref, state, slot, data)
values (pg_temp.id('booking')::text, pg_temp.id('plan')::text, pg_temp.id('P1')::text, 'sent', now() + interval '1 day', '{}');
insert into public.whatsapp_state (kind, key, value) values ('alert', '2026-12-01:warn', '{}');
insert into public.whatsapp_inbound (event_key, kind, event_at, sealed) values ('m:wamid.test1', 'message', now(), '\x00'::bytea);
insert into public.whatsapp_send_keys (key, state, holder) values ('test:key', 'claimed', 'wa-test');
insert into public.whatsapp_lease (name, holder, lease_until) values ('gateway', 'wa-test', now() + interval '30 seconds');
insert into public.whatsapp_agent_events (stream, type, booking_ref) values ('booking', 'request_sent', pg_temp.id('booking')::text);
insert into public.venue_claims (id, place_id, user_id, method, status, terms_version, channel)
values ('00000000-0000-4000-8000-00000000c1a1', pg_temp.id('P1'), pg_temp.uid('vince'), 'code', 'pending', 'v1', 'app');
insert into public.whatsapp_claim_codes (claim_id, place_id, purpose, code_hash, expected_hash, terms_version, expires_at)
values ('00000000-0000-4000-8000-00000000c1a1', pg_temp.id('P1'), 'claim', repeat('a', 64), 'ph_00000000000000000000000000000c1a', 'v1', now() + interval '7 days');
insert into public.staff_roles (user_id, role) values (pg_temp.uid('mo'), 'ops') on conflict do nothing;

-- 1. Nobody outside staff reads any of it; staff read only the operational tables ------------------
select is(pg_temp.rows(who, format('select 1 from public.%I', t)), case when who = 'anon' then -1::bigint else 0::bigint end,
          format('%s reads nothing from %s', who, t))
from unnest(array['whatsapp_optouts', 'whatsapp_consent_log', 'whatsapp_member_links', 'whatsapp_plan_threads', 'whatsapp_booking_threads',
                  'whatsapp_state', 'whatsapp_inbound', 'whatsapp_send_keys', 'whatsapp_lease', 'whatsapp_agent_events', 'whatsapp_claim_codes']) t,
     unnest(array['anon', 'carol', 'bob', 'vince', 'sam']) who;

select is(pg_temp.rows('mo', format('select 1 from public.%I', t)), 1::bigint, format('ops staff read %s', t))
from unnest(array['whatsapp_optouts', 'whatsapp_consent_log', 'whatsapp_booking_threads', 'whatsapp_agent_events']) t;
select is(pg_temp.rows(who, format('select 1 from public.%I', t)), 0::bigint, format('%s never reads %s', who, t))
from unnest(array['whatsapp_member_links', 'whatsapp_plan_threads', 'whatsapp_state', 'whatsapp_inbound', 'whatsapp_send_keys',
                  'whatsapp_lease', 'whatsapp_claim_codes']) t,
     unnest(array['mo', 'fran']) who;

select is(pg_temp.try(who, format('insert into public.%I default values', t)), '42501', format('%s cannot write %s', who, t))
from unnest(array['whatsapp_optouts', 'whatsapp_consent_log', 'whatsapp_inbound', 'whatsapp_send_keys', 'whatsapp_claim_codes']) t,
     unnest(array['anon', 'carol', 'mo']) who;

-- 2. Consent proof is never changed -------------------------------------------------------------------
select isnt(pg_temp.try('service', $$update public.whatsapp_consent_log set granted = false$$), 'ok',
            'a consent row cannot be changed, even by the service key');
select is(pg_temp.try('service', $$insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
                                    values (gen_random_uuid(), 'ph_00000000000000000000000000000b22', 'wa_plan_updates', false, 'whatsapp_reply', 'wa-stop-v1', now())$$),
          'ok', 'a withdrawal is a new row');

-- 3. Shapes --------------------------------------------------------------------------------------------
select is(pg_temp.try('service', $$insert into public.whatsapp_optouts (phone_hash, since) values ('+254000100001', now())$$), '23514',
          'an opt-out holds a hash, never a number');
select is(pg_temp.try('service', $$insert into public.whatsapp_member_links (member_ref, phone_hash) values ('x', '254000100001')$$), '23514',
          'a link holds a hash, never a number');
select is(pg_temp.try('service', format($$insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref)
                                          values (%L, '+254000100777', now(), 'recorded_email', 'email-1')$$, pg_temp.id('P1'))), 'ok',
          'a venue opt-in can be a recorded email');
select is(pg_temp.try('service', format($$update public.venue_messaging_optins set how = 'staff_said_so' where place_id = %L$$, pg_temp.id('P1'))), '23514',
          '...but not anything else');
select is(pg_temp.try('service', $$insert into public.whatsapp_state (kind, key, value) values ('anything', 'k', '{}')$$), '23514',
          'small gateway state takes known kinds only');
select is(pg_temp.try('service', $$insert into public.whatsapp_lease (name, holder, lease_until) values ('second', 'x', now())$$), '23514',
          'there is one lease');

-- 4. Functions for the service key only ------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'private.wa_user_phone(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.wa_user_phone(uuid)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.wa_user_phone(uuid)', 'EXECUTE'),
          'only the service key may read an account''s number');
select ok(not has_function_privilege('authenticated', 'private.wa_retention_sweep()', 'EXECUTE')
          and has_function_privilege('service_role', 'private.wa_retention_sweep()', 'EXECUTE'),
          'only the service key runs the WhatsApp sweep');
select is(private.wa_user_phone(pg_temp.uid('carol')), null, 'an account without a number gives nothing');

-- 5. The sweep ------------------------------------------------------------------------------------------
update public.whatsapp_inbound set handled_at = now(), received_at = now() - interval '8 days' where event_key = 'm:wamid.test1';
insert into public.whatsapp_send_keys (key, state, holder, sent_at) values ('test:old', 'sent', 'wa-test', now() - interval '8 days');
update public.whatsapp_send_keys set claimed_at = now() - interval '1 hour' where key = 'test:key';
update public.whatsapp_agent_events set consumed_at = now() - interval '91 days';
select is((private.wa_retention_sweep() ->> 'inbox')::int, 1, 'handled inbox rows go after 7 days');
select ok(not exists (select 1 from public.whatsapp_send_keys where key = 'test:old'), 'sent keys go after 7 days');
select ok(exists (select 1 from public.whatsapp_send_keys where key = 'test:key'), 'a claim left by a crash stays (at most once)');
select is((private.wa_retention_sweep() ->> 'staleClaims')::int, 1, '...and is reported');
select ok(not exists (select 1 from public.whatsapp_agent_events), 'consumed agent events go after 90 days');

-- 6. A deleted account leaves no link to WhatsApp ----------------------------------------------------------
insert into public.whatsapp_contacts (phone_hash, user_id) values ('ph_00000000000000000000000000000d01', pg_temp.uid('dave'));
delete from public.users where id = pg_temp.uid('dave');
select is((select user_id from public.whatsapp_contacts where phone_hash = 'ph_00000000000000000000000000000d01'), null,
          'deleting the account unlinks its WhatsApp contact');

-- 7. Deletions outside the gateway reach the WhatsApp worker --------------------------------------------
insert into public.whatsapp_contacts (phone_hash) values ('ph_00000000000000000000000000000e01');
delete from public.jobs where kind = 'whatsapp.command';
delete from public.whatsapp_contacts where phone_hash = 'ph_00000000000000000000000000000e01';
select is((select count(*)::int from public.jobs where kind = 'whatsapp.command' and payload ->> 'name' = 'forget_hash'
           and payload ->> 'phoneHash' = 'ph_00000000000000000000000000000e01'), 1,
          'a contact deleted outside the gateway queues a forget for the worker');
insert into public.whatsapp_contacts (phone_hash) values ('ph_00000000000000000000000000000e02');
select set_config('tonightly.wa_writer', 'on', true);
delete from public.whatsapp_contacts where phone_hash = 'ph_00000000000000000000000000000e02';
select set_config('tonightly.wa_writer', '', true);
select is((select count(*)::int from public.jobs where kind = 'whatsapp.command' and payload ->> 'phoneHash' = 'ph_00000000000000000000000000000e02'), 0,
          '...but not when the gateway deletes it itself');
insert into public.whatsapp_member_links (member_ref, phone_hash) values (pg_temp.uid('carol')::text, 'ph_00000000000000000000000000000e03');
delete from public.users where id = pg_temp.uid('carol');
select is((select count(*)::int from public.jobs where kind = 'whatsapp.command' and payload ->> 'name' = 'forget'
           and payload ->> 'userId' = pg_temp.uid('carol')::text), 1, 'a deleted account with WhatsApp updates on queues a forget');
select ok(not exists (select 1 from public.whatsapp_member_links where member_ref = pg_temp.uid('carol')::text), '...and its link goes');

update public.venue_messaging_optins set phone_hash = 'ph_00000000000000000000000000000e04', opted_out_at = null where place_id = pg_temp.id('P1');
insert into public.whatsapp_contacts (phone_hash, created_at, last_inbound_at) values ('ph_00000000000000000000000000000e04', now() - interval '13 months', now() - interval '13 months');
delete from public.whatsapp_contacts where phone_hash = 'ph_00000000000000000000000000000e04';
select is((select count(*)::int from public.whatsapp_contacts where phone_hash = 'ph_00000000000000000000000000000e04'), 1,
          'an opted-in venue''s number is not removed by a sweep outside the gateway');
select ok((select payload ? 'at' from public.jobs where payload ->> 'phoneHash' = 'ph_00000000000000000000000000000e01'),
          'a forget says when the row went, so a person who wrote again since is kept');

select * from finish();
rollback;
