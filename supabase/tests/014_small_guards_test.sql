-- Final review, fix 7: smaller guards.
--   * Account IDs that were readable by everyone: who claimed a place, who uploaded a place photo,
--     which staff member checked a venue change.
--   * The takedown clock starts when the request arrived: never in the future, never moved later.
--   * One open payment prompt per payer and purpose also when the payment has no target row.
--   * The ops view of the waitlist is readable with the service key, as the README says.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Account IDs in public tables ---------------------------------------------------------------------
update public.places set claimed_by = pg_temp.uid('vince') where id = pg_temp.id('P1');
insert into public.place_photos (place_id, storage_path, origin, uploaded_by) values (pg_temp.id('P1'), 'places/vince.jpg', 'user', pg_temp.uid('vince'));
insert into public.venue_changes (place_id, type, checked_by) values (pg_temp.id('P1'), 'new_menu', pg_temp.uid('sam'));
select is(pg_temp.try('anon', 'select claimed_by from public.places'), '42501', 'signed-out visitors cannot read who claimed a place');
select is(pg_temp.try('carol', 'select claimed_by from public.places'), '42501', 'nor can signed-in users');
select is(pg_temp.rows('anon', format('select 1 from public.places where id = %L and is_claimed', pg_temp.id('P1'))), 1::bigint,
          'everyone can still see that a place is claimed');
select is(pg_temp.rows('anon', format('select id, name, category, location, phone, hours, listing_status from public.places where id = %L', pg_temp.id('P1'))),
          1::bigint, 'and read its page');
select is(pg_temp.rows('anon', 'select jsonb_array_elements(public.places_pins(36.7, -1.3, 36.85, -1.2))'), 1::bigint, 'the map still loads');
select is(pg_temp.try('anon', 'select uploaded_by from public.place_photos'), '42501', 'who uploaded a place photo is not public');
select is(pg_temp.rows('anon', 'select id, place_id, storage_path, origin, credit from public.place_photos'), 1::bigint, 'the photo itself is');
select is(pg_temp.try('anon', 'select checked_by from public.venue_changes'), '42501', 'which staff member checked a venue change is not public');
select is(pg_temp.rows('anon', 'select id, place_id, type, effective_date from public.venue_changes'), 1::bigint, 'the change itself is');
select is((select array_agg(c.table_name || '.' || c.column_name) from private.user_columns() c
           join (values ('places'), ('place_photos'), ('venue_changes'), ('events'), ('deals'), ('menus'), ('collections'), ('takes'),
                        ('take_comments'), ('venue_replies')) t(n) on t.n = c.table_name
           where has_column_privilege('anon', 'public.' || c.table_name, c.column_name, 'SELECT')
             and (c.table_name, c.column_name) not in (('takes', 'author_id'), ('take_comments', 'author_id'), ('collections', 'owner_id'),
                                                       ('venue_replies', 'staff_user_id'))),
          null, 'in public listing tables the only account IDs a visitor can read are authors and list owners');

-- Takedown clock --------------------------------------------------------------------------------------
insert into public.takedown_requests (id, channel, scope, received_at)
values ('00000000-0000-4000-8000-0000000d0e01', 'email', 'item', now() + interval '30 days');
select cmp_ok((select received_at from public.takedown_requests where id = '00000000-0000-4000-8000-0000000d0e01'), '<=', now(),
              'a takedown cannot be recorded as arriving in the future');
select cmp_ok((select due_at from public.takedown_requests where id = '00000000-0000-4000-8000-0000000d0e01'), '<=', now() + interval '24 hours',
              '...so it is due within 24 hours of now');
update public.takedown_requests set received_at = now() + interval '2 days' where id = '00000000-0000-4000-8000-0000000d0e01';
select cmp_ok((select due_at from public.takedown_requests where id = '00000000-0000-4000-8000-0000000d0e01'), '<=', now() + interval '24 hours',
              'the clock cannot be restarted later');
update public.takedown_requests set received_at = now() - interval '3 hours' where id = '00000000-0000-4000-8000-0000000d0e01';
select cmp_ok((select due_at from public.takedown_requests where id = '00000000-0000-4000-8000-0000000d0e01'), '<=', now() + interval '21 hours',
              'an earlier arrival time (an email read late) can still be recorded: it only makes the deadline sooner');

-- One open prompt, with or without a target -----------------------------------------------------------
create or replace function pg_temp.sub_sql(key text) returns text language sql as $f$
  select format($$insert into public.payment_intents (purpose, payer_id, target_kind, payee_type, payee_ref, amount_minor, currency, provider,
                    approval_id, idempotency_key, account_reference, refund_rule, refund_rule_text, state)
                  values ('venue_subscription', %L, 'subscription', 'tonightly_own_till', 'T', 500000, 'KES', 'mock', gen_random_uuid(),
                          %L, %L, '{}', 'rule', 'prompt_sent')$$, pg_temp.uid('vince'), key, 'ACC-' || key)
$f$;
select is(pg_temp.try('service', pg_temp.sub_sql('s1')), 'ok', 'a payment with no target row has an open prompt');
select is(pg_temp.try('service', pg_temp.sub_sql('s2')), '23505', 'a second open prompt for the same payer and purpose is refused');

-- Waitlist view ----------------------------------------------------------------------------------------
select is(pg_temp.try('service', 'select * from private.waitlist_ranked'), 'ok', 'the service key can read the ranked waitlist');
select is(pg_temp.try('carol', 'select * from private.waitlist_ranked'), '42501', 'the apps cannot');

select * from finish();
rollback;
