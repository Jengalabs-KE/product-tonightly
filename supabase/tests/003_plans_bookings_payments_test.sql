-- Crews, Plans, the Huddle, parties, bookings, approvals and payments, row by row.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Plans: members only ------------------------------------------------------------------------------
select is(pg_temp.rows('alice', format('select 1 from public.plans where id = %L', pg_temp.id('plan'))), 1::bigint, 'the organiser sees the Plan');
select is(pg_temp.rows('bob', format('select 1 from public.plans where id = %L', pg_temp.id('plan'))), 1::bigint, 'a member sees the Plan');
select is(pg_temp.rows('carol', format('select 1 from public.plans where id = %L', pg_temp.id('plan'))), 0::bigint, 'a stranger does not');
select is(pg_temp.rows('anon', 'select 1 from public.plans'), -1::bigint, 'signed out: refused');
select is(pg_temp.rows('carol', format('select 1 from public.plan_members where plan_id = %L', pg_temp.id('plan'))), 0::bigint,
          'a stranger cannot list who is in a Plan');
select is((select role from public.plan_members where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('alice')), 'organiser',
          'the organiser is added as a member automatically');
select is(pg_temp.try('alice', format('insert into public.plans (organiser_id, title) values (%L, %L)', pg_temp.uid('alice'), 'x')), '42501',
          'even the organiser cannot create a Plan directly: Plans are written by the API');
select is(pg_temp.try('alice', format('insert into public.plan_members (plan_id, user_id) values (%L, %L)', pg_temp.id('plan'), pg_temp.uid('carol'))), '42501',
          'nobody can add a member directly (consent goes through the API)');

-- A pending join (approval needed) does not open the Plan.
insert into public.plan_members (plan_id, user_id, join_approved) values (pg_temp.id('plan'), pg_temp.uid('carol'), false);
select is(pg_temp.rows('carol', format('select 1 from public.plans where id = %L', pg_temp.id('plan'))), 0::bigint,
          'someone waiting for approval cannot see the Plan yet');
select is(pg_temp.rows('carol', format('select 1 from public.plan_members where user_id = %L', pg_temp.uid('carol'))), 1::bigint,
          '...but can see their own pending membership');
delete from public.plan_members where user_id = pg_temp.uid('carol');

-- Private needs: owner only, not even the organiser ------------------------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.plan_private_needs'), 1::bigint, 'a member reads their own private needs');
select is(pg_temp.rows('alice', 'select 1 from public.plan_private_needs'), 0::bigint, 'the organiser cannot read another member''s budget');
select is(pg_temp.rows('dave', 'select 1 from public.plan_private_needs'), 0::bigint, 'nor can another member');
select is(pg_temp.rows('fran', 'select 1 from public.plan_private_needs'), 0::bigint, 'nor the founder');
select is(pg_temp.try('bob', format('update public.plan_private_needs set budget_cap_minor = 1 where user_id = %L', pg_temp.uid('bob'))), '42501',
          'even the owner changes private needs only through the API');
select is((select round(extensions.st_x(start_point::extensions.geometry)::numeric, 3) from public.plan_private_needs), 36.810,
          'a start point is stored rounded to about 500 m');

-- Votes: your own, totals for all, names only with open voting -------------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.votes'), 1::bigint, 'a member sees only their own vote');
select is(pg_temp.rows('dave', 'select 1 from public.votes'), 0::bigint, 'a member who has not voted sees no votes');
select is(pg_temp.rows('carol', 'select 1 from public.votes'), 0::bigint, 'a stranger sees no votes');
select is(pg_temp.rows('dave', 'select 1 from public.plan_vote_totals where love = 1 and pass = 1 and total = 2'), 1::bigint,
          'every member sees the totals');
select is(pg_temp.rows('carol', 'select 1 from public.plan_vote_totals'), 0::bigint, 'a stranger sees no totals');
select is(pg_temp.rows('anon', 'select 1 from public.plan_vote_totals'), -1::bigint, 'signed out: refused');
update public.plans set settings = settings || '{"open_voting": true}' where id = pg_temp.id('plan');
select is(pg_temp.rows('dave', 'select 1 from public.votes'), 2::bigint, 'with open voting on, members see who voted what');
select is(pg_temp.rows('carol', 'select 1 from public.votes'), 0::bigint, '...strangers still see nothing');
update public.plans set settings = settings || '{"open_voting": false}' where id = pg_temp.id('plan');
select is(pg_temp.try('bob', format('insert into public.votes (pitch_id, user_id, value) values (%L, %L, %L)', pg_temp.id('pitch'), pg_temp.uid('bob'), 'love')),
          '42501', 'votes are cast through the API only');
select throws_ok(format('insert into public.votes (pitch_id, user_id, value) values (%L, %L, %L)', pg_temp.id('pitch'), pg_temp.uid('carol'), 'in'),
          '23503', null, 'a non-member''s vote is refused by the database itself');
insert into public.pitches (id, plan_id, place_id) values ('00000000-0000-4000-8000-000000000b02', pg_temp.id('plan'), pg_temp.id('P2'));
select throws_ok(format('insert into public.votes (pitch_id, user_id, value) values (%L, %L, %L)', '00000000-0000-4000-8000-000000000b02', pg_temp.uid('alice'), 'love'),
          '23505', null, 'one Love per member per Plan');

-- Pitches: who pitched is hidden unless allowed ----------------------------------------------------
select is(pg_temp.try('bob', 'select pitched_by from public.pitches'), '42501', 'members cannot read pitched_by from the table');
select is(pg_temp.rows('bob', 'select 1 from public.pitches'), 2::bigint, '...but can read the pitches');
select is(pg_temp.rows('bob', 'select 1 from public.plan_pitches where pitched_by is not null'), 1::bigint,
          'with "show who pitched" on, the view shows the pitcher');
update public.plans set settings = settings || '{"anonymous_pitches": true}' where id = pg_temp.id('plan');
select is(pg_temp.rows('bob', 'select 1 from public.plan_pitches where pitched_by is not null'), 0::bigint,
          'anonymous pitches hide the pitcher');
select is(pg_temp.rows('carol', 'select 1 from public.plan_pitches'), 0::bigint, 'strangers see no pitches');

-- Chat, results -------------------------------------------------------------------------------------
select is(pg_temp.rows('dave', 'select 1 from public.plan_messages'), 1::bigint, 'members read the Plan chat');
select is(pg_temp.rows('carol', 'select 1 from public.plan_messages'), 0::bigint, 'strangers do not');

-- Parties: host, co-hosts and accepted guests; never the address -----------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.party_details'), 1::bigint, 'an accepted guest sees the party');
select is(pg_temp.rows('carol', 'select 1 from public.party_details'), 0::bigint, 'a stranger does not see a private party');
select is(pg_temp.try('alice', 'select private_address_enc from public.party_details'), '42501',
          'not even the host reads the address column; the API serves it after an accepted RSVP');
select is(pg_temp.rows('bob', 'select 1 from public.party_rsvps'), 1::bigint, 'a guest sees only their own RSVP');
select is(pg_temp.rows('alice', 'select 1 from public.party_rsvps'), 2::bigint, 'the host sees every RSVP');
select is(pg_temp.rows('dave', 'select 1 from public.party_rsvps'), 1::bigint, 'an unaccepted guest sees only their own RSVP');

insert into public.plan_members (plan_id, user_id, state) values (pg_temp.id('party'), pg_temp.uid('dave'), 'invited');
select is(pg_temp.rows('dave', 'select 1 from public.party_details'), 0::bigint,
          'an invited guest who is not accepted yet does not see the party details');

-- Crews ------------------------------------------------------------------------------------------------
insert into public.crews (id, name, created_by) values ('00000000-0000-4000-8000-00000000cee1', 'Test crew', pg_temp.uid('alice'));
select is(pg_temp.rows('alice', 'select 1 from public.crews'), 1::bigint, 'the crew creator is a member and sees the crew');
select is(pg_temp.rows('carol', 'select 1 from public.crews'), 0::bigint, 'a stranger does not');
select is(pg_temp.try('alice', format('insert into public.crew_members (crew_id, user_id) values (%L, %L)', '00000000-0000-4000-8000-00000000cee1', pg_temp.uid('carol'))),
          '42501', 'crew members join through the API (invite and accept), not directly');

-- Bookings -----------------------------------------------------------------------------------------
select is(pg_temp.rows('dave', 'select 1 from public.bookings'), 1::bigint, 'Plan members see the booking');
select is(pg_temp.rows('carol', 'select 1 from public.bookings'), 0::bigint, 'strangers do not');
select is(pg_temp.rows('alice', 'select 1 from public.booking_messages'), 1::bigint, 'the organiser sees the venue''s messages');
select is(pg_temp.rows('dave', 'select 1 from public.booking_messages'), 0::bigint, 'other members do not see message text');
select is(pg_temp.rows('dave', 'select 1 from public.booking_events'), 1::bigint, 'members see the booking history');
select is(pg_temp.rows('carol', 'select 1 from public.booking_events'), 0::bigint, 'strangers do not');
select throws_ok(format($$insert into public.bookings (plan_id, place_id, attempt, route, state, requested_slot, party_size, code)
                         values (%L, %L, 2, 'whatsapp', 'sent', now() + interval '3 days', 3, 'TNL-TST2')$$, pg_temp.id('plan'), pg_temp.id('P1')),
          '23505', null, 'only one active booking attempt per Plan');
select throws_ok(format($$update public.bookings set state = 'confirmed' where id = %L$$, pg_temp.id('booking')),
          '23514', null, 'a booking cannot be confirmed without saying who confirmed it');

-- Approvals: single use ------------------------------------------------------------------------------
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at, created_at)
values ('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('alice'), 'booking_send', 'bookings', pg_temp.id('booking'),
        '{"size":3}', 'a hash the API made up', now() + interval '30 minutes', now() - interval '1 year');
select is((select details_hash from public.user_approvals), private.approval_hash('{"size":3}'),
          'the database sets the details hash from the details the user saw');
select cmp_ok((select created_at from public.user_approvals), '>=', now(), 'and the time from its own clock');
select is(pg_temp.rows('alice', 'select 1 from public.user_approvals'), 1::bigint, 'a user sees their own approvals');
select is(pg_temp.rows('bob', 'select 1 from public.user_approvals'), 0::bigint, 'nobody else does');
select is(private.use_approval('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('alice'), 'booking_send', 'bookings',
          pg_temp.id('booking'), '{"size":9}'), false, 'the tool gate refuses when the details to send differ from the tap');
select is(private.use_approval('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('alice'), 'booking_send', 'bookings',
          pg_temp.id('intent'), '{"size":3}'), false, 'or when the target differs');
select is(private.use_approval('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('bob'), 'booking_send', 'bookings',
          pg_temp.id('booking'), '{"size":3}'), false, 'or when it is someone else''s approval');
select is(private.use_approval('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('alice'), 'booking_send', 'bookings',
          pg_temp.id('booking'), '{"size":3}'), true, 'a matching approval is used once');
select is(private.use_approval('00000000-0000-4000-8000-0000000aa001', pg_temp.uid('alice'), 'booking_send', 'bookings',
          pg_temp.id('booking'), '{"size":3}'), false, 'and never twice');
select throws_ok($$ update public.user_approvals set details = '{"size":9}' $$, '42501', null, 'an approval''s details cannot be changed');
select throws_ok($$ delete from public.user_approvals $$, '42501', null, 'an approval cannot be deleted');
select throws_ok(format($$insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
                         values (%L, 'booking_send', 'bookings', %L, '{}', 'h', now() + interval '2 hours')$$, pg_temp.uid('bob'), pg_temp.id('booking')),
          '23514', null, 'a booking approval lasts at most 30 minutes');
select throws_ok(format($$insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
                         values (%L, 'payment_start', 'payment_intents', %L, '{}', 'h', now() + interval '20 minutes')$$, pg_temp.uid('bob'), pg_temp.id('intent')),
          '23514', null, 'a payment approval lasts at most 10 minutes');
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at)
values ('00000000-0000-4000-8000-0000000aa002', pg_temp.uid('bob'), 'payment_start', 'payment_intents', pg_temp.id('intent'),
        '{}', 'h', now() + interval '5 minutes');
update public.user_approvals set used_at = created_at - interval '1 hour' where id = '00000000-0000-4000-8000-0000000aa002';
select cmp_ok((select used_at from public.user_approvals where id = '00000000-0000-4000-8000-0000000aa002'), '>=', now(),
          'a use is stamped with the database clock, so it cannot be back-dated');

-- Payments ---------------------------------------------------------------------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.payment_intents'), 1::bigint, 'the payer sees their payment');
select is(pg_temp.rows('alice', 'select 1 from public.payment_intents'), 1::bigint, 'the organiser sees it (status and amount)');
select is(pg_temp.rows('dave', 'select 1 from public.payment_intents'), 0::bigint, 'another member does not');
select is(pg_temp.rows('carol', 'select 1 from public.payment_intents'), 0::bigint, 'a stranger does not');
update public.plan_members set role = 'cohost' where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave');
select is(pg_temp.rows('dave', 'select 1 from public.payment_intents'), 0::bigint, 'a co-host does not see payments (organiser only)');
select is(pg_temp.try('alice', 'select checkout_request_id from public.payment_intents'), '42501',
          'provider references are not readable by the apps');
select is(pg_temp.try('bob', 'select receipt_hash from public.payment_intents'), '42501', 'nor is the receipt hash');
select throws_ok(format($$insert into public.payment_intents (purpose, payer_id, payee_type, payee_ref, amount_minor, currency, provider,
                         approval_id, idempotency_key, refund_rule) values ('deposit', %L, 'tonightly', 'OUR-TILL', 300000, 'KES',
                         'daraja_sandbox', gen_random_uuid(), 'k2', '{}')$$, pg_temp.uid('bob')),
          '23514', null, 'a deposit can never be paid to a Tonightly account (we never hold customer money)');
select throws_ok(format($$insert into public.payment_intents (purpose, payer_id, payee_type, payee_ref, amount_minor, currency, provider,
                         approval_id, idempotency_key, refund_rule) values ('deposit', %L, 'venue_till', 'T', 300050, 'KES',
                         'daraja_sandbox', gen_random_uuid(), 'k3', '{}')$$, pg_temp.uid('bob')),
          '23514', null, 'Kenyan shilling amounts are whole shillings');
update public.payment_intents set state = 'prompt_sent' where id = pg_temp.id('intent');
select throws_ok(format($$insert into public.payment_intents (purpose, payer_id, target_id, payee_type, payee_ref, amount_minor, currency,
                         provider, approval_id, idempotency_key, refund_rule, state) values ('deposit', %L, %L, 'venue_till', 'T', 300000,
                         'KES', 'daraja_sandbox', gen_random_uuid(), 'k4', '{}', 'prompt_sent')$$, pg_temp.uid('bob'), pg_temp.id('booking')),
          '23505', null, 'one open payment prompt per payer per deposit');

select * from finish();
rollback;
