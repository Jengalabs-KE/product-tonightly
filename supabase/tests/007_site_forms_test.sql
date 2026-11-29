-- B05's landing-site forms: insert-only with the public key, contacts sealed, spam limit, retention.
-- Each insert sends exactly the columns apps/site/src/lib/forms sends.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Waitlist -----------------------------------------------------------------------------------------
select is(pg_temp.try('anon', $$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version)
                              values ('Test Wanjiku', '+254 700 000 001', 'phone', 'Westlands', 'professional', 'ABCDEF', 'v1')$$),
          'ok', 'a visitor can join the waitlist with the public key');
select is((select contact from public.waitlist), null, 'the plain contact is not stored');
select is((select private.decrypt_contact(contact_enc) from public.waitlist), '+254 700 000 001', 'it is stored encrypted');
select is(pg_temp.try('anon', $$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version)
                              values ('Again', '+254700000001', 'phone', 'Kilimani', 'student', 'GHJKLM', 'v1')$$),
          '23505', 'the same number again is refused as a duplicate (spaces ignored)');
select ok(exists (select 1 from pg_indexes where indexname = 'waitlist_contact_key'),
          '...under a name with "contact" in it, which the site reads as "already on the list"');
select is(pg_temp.try('anon', $$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version)
                              values ('X', '+254700000009', 'phone', 'Kilimani', 'student', 'ABCDEF', 'v1')$$),
          '23505', 'a taken referral code is refused, so the site retries with a new one');
select is(pg_temp.try('anon', $$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version, invited_at)
                              values ('X', 'x@example.test', 'email', 'Karen', 'family', 'NPQRST', 'v1', now())$$),
          '42501', 'a visitor cannot set columns the site does not send');
select is(pg_temp.try('anon', $$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version)
                              values ('X', 'x', 'email', 'Karen', 'family', 'NPQRST', 'v1')$$),
          '23514', 'a bad contact is refused as invalid');
select is(pg_temp.rows('anon', 'select 1 from public.waitlist'), -1::bigint, 'visitors cannot read the waitlist');
select is(pg_temp.rows('carol', 'select 1 from public.waitlist'), 0::bigint, 'signed-in users cannot either');
select is(pg_temp.rows('fran', 'select 1 from public.waitlist'), 1::bigint, 'the founder can');
select is(pg_temp.rows('sam', 'select 1 from public.waitlist'), 0::bigint, 'a curator cannot');
select is(pg_temp.try('anon', 'update public.waitlist set area = ''x'''), '42501', 'nobody can change an entry');

-- Venue claims from the site -------------------------------------------------------------------------
select is(pg_temp.try('anon', $$insert into public.venue_claims (venue_name, area, claimant_name, role, contact, contact_type,
                                venue_link, whatsapp_bookings, consent_version)
                              values ('Test Grill', 'Westlands', 'Test Owner', 'owner', '+254 700 000 002', 'phone',
                                      'https://grill.example', true, 'v1')$$),
          'ok', 'a venue can send a claim from the site');
select is((select channel || ':' || coalesce(user_id::text, 'no user') || ':' || coalesce(contact, 'sealed')
           from public.venue_claims), 'site:no user:sealed', 'it is stored as a site claim, with no account and the contact sealed');
select is(pg_temp.try('anon', format($$insert into public.venue_claims (place_id, venue_name, area, claimant_name, role, contact,
                                contact_type, consent_version) values (%L, 'X', 'Westlands', 'X', 'owner', '+254700000003', 'phone', 'v1')$$,
                                pg_temp.id('P1'))),
          '42501', 'a site claim cannot attach itself to a place');
select is(pg_temp.try('anon', $$insert into public.venue_claims (venue_name, area, claimant_name, role, contact, contact_type,
                                whatsapp_bookings, consent_version) values ('X', 'Westlands', 'X', 'owner', 'x@example.test', 'email', true, 'v1')$$),
          '23514', 'WhatsApp bookings need a phone contact');
select is(pg_temp.rows('anon', 'select 1 from public.venue_claims'), -1::bigint, 'visitors cannot read claims');

-- Event submissions from the site ---------------------------------------------------------------------
select is(pg_temp.try('anon', format($$insert into public.event_submissions (event_name, organiser, starts_on, venue_name, area, category,
                                contact, contact_type, has_rights, consent_version)
                              values ('Test Night', 'Test Org', %L, 'Test Grill', 'Westlands', 'nightlife', 'org@example.test', 'email', true, 'v1')$$,
                              current_date + 10)),
          'ok', 'an organiser can send an event from the site');
select is((select channel from public.event_submissions), 'site', 'it is stored as a site submission');
select is(pg_temp.try('anon', format($$insert into public.event_submissions (event_name, organiser, starts_on, venue_name, area, category,
                                contact, contact_type, has_rights, consent_version)
                              values ('Old', 'Org', %L, 'V', 'Westlands', 'nightlife', 'org@example.test', 'email', true, 'v1')$$,
                              current_date - 5)),
          '23514', 'an event in the past is refused');
select is(pg_temp.try('anon', format($$insert into public.event_submissions (event_name, organiser, starts_on, venue_name, area, category,
                                contact, contact_type, has_rights, consent_version)
                              values ('No rights', 'Org', %L, 'V', 'Westlands', 'nightlife', 'org@example.test', 'email', false, 'v1')$$,
                              current_date + 5)),
          '23514', 'an event without the rights confirmation is refused');

-- Takedowns from the site ------------------------------------------------------------------------------
select is(pg_temp.try('anon', $$insert into public.takedown_requests (subject, link, request_type, relation, details, contact,
                                contact_type, consent_version)
                              values ('Test Grill page', 'https://tonightly.example/p/1', 'stop_reading', 'venue', 'Please stop',
                                      'owner@example.test', 'email', 'v1')$$),
          'ok', 'anyone can send a takedown request from the site');
select is((select channel || ':' || scope || ':' || state from public.takedown_requests), 'site_form:all_from_domain:received',
          'it enters the takedown queue as a site request');
select is((select due_at - received_at from public.takedown_requests), interval '24 hours', 'with the 24-hour clock running');
select is((select private.decrypt_contact(requester_contact_enc) from public.takedown_requests), 'owner@example.test',
          'and the contact sealed');
select is(pg_temp.try('anon', 'insert into public.takedown_requests default values'), '23514', 'an empty request is refused');
select is(pg_temp.try('anon', $$insert into public.takedown_requests (subject, request_type, relation, contact, contact_type,
                                consent_version, legal_notice) values ('x', 'other', 'other', 'a@example.test', 'email', 'v1', true)$$),
          '42501', 'a visitor cannot set queue fields');

-- Spam limit (B05) -----------------------------------------------------------------------------------
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.9"}', true);
select is(pg_temp.try('anon', format($$insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version)
                              values ('Spam', %L, 'email', 'Karen', 'visitor', %L, 'v1')$$, 's' || i || '@example.test',
                              'SPAM' || substr('ABCDEFGHJK', i, 1) || 'Z')),
          case when i <= 5 then 'ok' else 'P0001' end,
          format('entry %s from one connection in an hour: %s', i, case when i <= 5 then 'accepted' else 'refused' end))
from generate_series(1, 6) i;
select set_config('request.headers', '', true);

-- Deletion and retention ---------------------------------------------------------------------------
select is(private.delete_waitlist_contact('+254 700 000 001'), 1, '"delete me" removes the entry by the contact the person gives');
update public.cities set launched_on = current_date - 91 where slug = 'nairobi';
insert into public.waitlist (name, contact, contact_type, area, persona, referral_code, consent_version, converted_user_id)
values ('Joined', 'joined@example.test', 'email', 'Karen', 'family', 'JNEDXY', 'v1', pg_temp.uid('carol'));
select ok((select (r ->> 'waitlist')::int >= 5 from (select private.retention_sweep() as r) x),
          '90 days after launch the sweep deletes the waitlist');
select is((select count(*)::int from public.waitlist), 1, '...except people who joined the app');

select * from finish();
rollback;
