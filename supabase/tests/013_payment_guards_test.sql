-- Final review, fix 6: payments.
--   * Refunds on one payment can never add up to more than was paid (B23: "can never add up to more
--     than was paid"). The service checks this in memory; with a real database two requests at once
--     both passed the check.
--   * A payment intent is prepared before the payer taps (B23: prepare, tap, start), so it has no
--     approval yet. The column was NOT NULL, which forced a made-up approval ID on every intent.
--   * A claim that loses to another open prompt returns no row, as the README promises, not an error.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Refunds stay inside the payment ---------------------------------------------------------------------
update public.payment_intents set state = 'succeeded' where id = pg_temp.id('intent');   -- KSh 3,000 paid
create or replace function pg_temp.refund_sql(amount bigint, reason text, key text) returns text language sql as $f$
  select format($$insert into public.refunds (intent_id, amount_minor, reason, who_acts, due_by, request_key)
                  values (%L, %s, %L, 'partner', now() + interval '1 hour', %L)$$, pg_temp.id('intent'), amount, reason, key)
$f$;
select is(pg_temp.try('service', pg_temp.refund_sql(100000, 'group_shrank', 'k1')), 'ok', 'a part refund is accepted');
select is(pg_temp.try('service', pg_temp.refund_sql(200000, 'venue_cancelled', 'k2')), 'ok', 'a second one that brings the total to the amount paid is accepted');
select is(pg_temp.try('service', pg_temp.refund_sql(100, 'dispute', 'k3')), '23514', 'one shilling more than was paid is refused');
select is(pg_temp.try('service', $$update public.refunds set amount_minor = 150000 where request_key = 'k1'$$), '23514',
          'an existing refund cannot be raised past the amount paid');
select is(pg_temp.try('service', $$update public.refunds set state = 'failed', failed_at = now() where request_key = 'k2'$$), 'ok', 'a refund fails');
select is(pg_temp.try('service', pg_temp.refund_sql(200000, 'venue_cancelled', 'k4')), 'ok', 'a failed refund does not count: the money can be sent again');
select is(pg_temp.try('service', $$update public.refunds set state = 'requested' where request_key = 'k2'$$), '23514',
          '...and the failed one cannot then be revived on top of it');
select is((select sum(amount_minor)::bigint from public.refunds where intent_id = pg_temp.id('intent') and state <> 'failed'), 300000::bigint,
          'refunds add up to exactly what was paid');

-- An intent is prepared before the tap -------------------------------------------------------------------
create or replace function pg_temp.prepare_sql(id text, target uuid, state text default 'created') returns text language sql as $f$
  select format($$insert into public.payment_intents (id, purpose, payer_id, target_id, payee_type, payee_ref, amount_minor, currency, provider,
                    idempotency_key, account_reference, refund_rule, refund_rule_text, state)
                  values (%L, 'deposit', %L, %L, 'venue_own_till', 'T', 300000, 'KES', 'mock', %L, %L, '{}', 'rule', %L)$$,
                '00000000-0000-4000-8000-000000000d' || id, pg_temp.uid('bob'), target, 'key-' || id, 'ACC-' || id, state)
$f$;
select is(pg_temp.try('service', pg_temp.prepare_sql('11', '00000000-0000-4000-8000-000000000c11')), 'ok',
          'the pay sheet can be prepared before the payer taps (no approval yet)');
select is((select approval_id from public.payment_intents where id = '00000000-0000-4000-8000-000000000d11'), null, '...with no approval on it');
select is(pg_temp.try('service', pg_temp.prepare_sql('12', '00000000-0000-4000-8000-000000000c12', 'prompt_sent')), '23514',
          'an intent cannot be in prompt_sent without the payer''s approval');
select is(pg_temp.try('service', pg_temp.prepare_sql('13', '00000000-0000-4000-8000-000000000c13', 'succeeded')), '23514', 'nor succeeded');
select is(pg_temp.try('service', $$update public.payment_intents set state = 'prompt_sent' where id = '00000000-0000-4000-8000-000000000d11'$$),
          '23514', 'a plain update cannot move it past the tap either');
select is(pg_temp.try('service', $$update public.payment_intents set state = 'timed_out' where id = '00000000-0000-4000-8000-000000000d11'$$),
          'ok', 'an intent nobody tapped can expire without an approval');
update public.payment_intents set state = 'created' where id = '00000000-0000-4000-8000-000000000d11';

-- The claim --------------------------------------------------------------------------------------------
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at) values
  ('00000000-0000-4000-8000-0000000aa011', pg_temp.uid('bob'), 'payment_start', 'payment_intents', '00000000-0000-4000-8000-000000000d11',
   '{"amount":"KSh 3,000"}', 'h', now() + interval '5 minutes');
select is((select approval_id from private.claim_payment_intent('00000000-0000-4000-8000-000000000d11', '00000000-0000-4000-8000-0000000aa011',
          pg_temp.uid('bob'), '{"amount":"KSh 3,000"}')), '00000000-0000-4000-8000-0000000aa011'::uuid,
          'the claim moves it to prompt_sent and records the tap that allowed it');
-- A second pay sheet for the same booking, tapped while the first prompt is still open (D5).
select is(pg_temp.try('service', pg_temp.prepare_sql('14', '00000000-0000-4000-8000-000000000c11')), 'ok', 'a second pay sheet for the same booking');
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at) values
  ('00000000-0000-4000-8000-0000000aa014', pg_temp.uid('bob'), 'payment_start', 'payment_intents', '00000000-0000-4000-8000-000000000d14',
   '{"amount":"KSh 3,000"}', 'h', now() + interval '5 minutes');
select lives_ok($$ select * from private.claim_payment_intent('00000000-0000-4000-8000-000000000d14', '00000000-0000-4000-8000-0000000aa014',
          '00000000-0000-4000-8000-000000000b0b', '{"amount":"KSh 3,000"}') $$,
          'claiming it while the first prompt is open does not raise an error');
select is((select count(*)::int from private.claim_payment_intent('00000000-0000-4000-8000-000000000d14', '00000000-0000-4000-8000-0000000aa014',
          pg_temp.uid('bob'), '{"amount":"KSh 3,000"}')), 0, '...it returns no row: send no second prompt');
select is((select state from public.payment_intents where id = '00000000-0000-4000-8000-000000000d14'), 'created', '...the intent is left as it was');
select is((select used_at from public.user_approvals where id = '00000000-0000-4000-8000-0000000aa014'), null, '...and the tap is not spent');

select * from finish();
rollback;
