#!/usr/bin/env bash
# Concurrency checks that pgTAP cannot do (it runs in one session). Each check starts many real
# sessions at once against the local database and counts the winners.
#   1. claim_payment_intent: 20 requests for one intent, each with its own tap -> exactly 1 claim.
#   2. claim_refund_send: 20 workers for one refund -> exactly 1 claim.
#   3. refunds: 20 requests at once, each for the full amount -> exactly 1 refund stored.
#   4. audit chain: 20 sessions x 25 rows at once -> 500 rows, no gap, chain verifies.
#   5. purge against a load that is still running -> nothing from the source is left.
#   6. two nightly clean-ups at once -> each form entry that is over is counted once, and no step fails.
#   7. a nightly clean-up cut off in the middle -> no approval changed; the next one clears them all, once.
# Uses made-up rows and removes what it can afterwards. Audit rows and approvals stay (they are
# append-only), and the pgTAP tests expect an empty database: run `pnpm db:reset` after this.
# Run after `pnpm db:start`:  bash supabase/scripts/concurrency-check.sh
set -euo pipefail
DB=${DB_CONTAINER:-supabase_db_tonightly}
q() { docker exec -i "$DB" psql -U postgres -d postgres -Atq -v ON_ERROR_STOP=1 "$@"; }
N=20
fail=0
TMP=$(mktemp -d)
check() { if [ "$2" = "$3" ]; then echo "ok   $1 ($2)"; else echo "FAIL $1: got $2, want $3"; fail=1; fi; }

U=00000000-0000-4000-8000-00000000c0a1
I=00000000-0000-4000-8000-00000000c0d1
R=00000000-0000-4000-8000-00000000c0f1
S=00000000-0000-4000-8000-00000000c0b1
P=00000000-0000-4000-8000-00000000c0e1

cleanup() {
  rm -rf "$TMP"/* 2>/dev/null || true
  q >/dev/null 2>&1 <<SQL || true
delete from public.refunds where intent_id in ('$I', '${I%1}2');
delete from public.payment_intents where id in ('$I', '${I%1}2');
select set_config('tonightly.recompute', 'on', false);
delete from public.places where id = '$P';
delete from public.purge_runs where source_id = '$S';
delete from public.warehouse_tombstones where source_id = '$S';
delete from public.sources_history where row_id = '$S';
delete from public.sources where id = '$S';
SQL
}
trap cleanup EXIT
cleanup

q >/dev/null <<SQL
insert into public.payment_intents (id, purpose, payer_id, target_id, payee_type, payee_ref, amount_minor, currency, provider,
  idempotency_key, account_reference, refund_rule, refund_rule_text)
values ('$I', 'deposit', '$U', gen_random_uuid(), 'venue_own_till', 'T', 300000, 'KES', 'mock', 'cc-key-1', 'CC-ACC-1', '{}', 'rule');
insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at)
select ('00000000-0000-4000-8000-0000000cc' || lpad(g::text, 3, '0'))::uuid, '$U', 'payment_start', 'payment_intents', '$I',
       '{"amount":"KSh 3,000"}', 'h', now() + interval '5 minutes' from generate_series(1, $N) g;
SQL

# 1. Payment claim
for g in $(seq 1 $N); do
  q -c "select count(*) from private.claim_payment_intent('$I', ('00000000-0000-4000-8000-0000000cc' || lpad('$g', 3, '0'))::uuid, '$U', '{\"amount\":\"KSh 3,000\"}')" &
done > "$TMP/claims" ; wait
check "payment claim: one winner out of $N" "$(grep -c '^1$' "$TMP/claims" || true)" 1
check "payment claim: exactly one tap spent" "$(q -c "select count(*) from public.user_approvals where target_id = '$I' and used_at is not null")" 1

# 2. Refund send claim
q >/dev/null <<SQL
update public.payment_intents set state = 'succeeded' where id = '$I';
insert into public.refunds (id, intent_id, amount_minor, reason, who_acts, due_by) values ('$R', '$I', 100000, 'group_shrank', 'partner', now());
SQL
for g in $(seq 1 $N); do q -c "select count(*) from private.claim_refund_send('$R')" & done > "$TMP/refund" ; wait
check "refund send claim: one winner out of $N" "$(grep -c '^1$' "$TMP/refund" || true)" 1
check "refund send claim: one attempt recorded" "$(q -c "select attempts from public.refunds where id = '$R'")" 1

# 3. Refund total: 20 requests at once for the KSh 2,000 that is left
for g in $(seq 1 $N); do
  q -c "insert into public.refunds (intent_id, amount_minor, reason, who_acts, due_by, request_key) values ('$I', 200000, 'venue_cancelled', 'partner', now(), 'cc-$g')" >/dev/null 2>&1 &
done; wait
check "refund total: never more than was paid" "$(q -c "select sum(amount_minor) from public.refunds where intent_id = '$I' and state <> 'failed'")" 300000

# 4. Audit chain under load
before=$(q -c "select count(*) from public.audit_log")
for g in $(seq 1 $N); do
  q -c "insert into public.audit_log (action, detail) select 'concurrency_check', jsonb_build_object('session', $g, 'row', i) from generate_series(1, 25) i" >/dev/null &
done; wait
after=$(q -c "select count(*) from public.audit_log")
check "audit chain: all rows stored" "$((after - before))" 500
check "audit chain: no gap in positions" "$(q -c "select max(seq) - min(seq) + 1 - count(*) from public.audit_log")" 0
check "audit chain: verifies" "$(q -c "select coalesce(private.verify_chain('audit_log')::text, 'whole')")" whole

# 5. Purge while a load is still running
q >/dev/null <<SQL
insert into public.sources (id, key, type, name, url_or_handle, licence_class) values ('$S', 'cc_vendor', 'vendor', 'Concurrency vendor', 'cc-vendor', 'vendor');
SQL
q >/dev/null <<SQL &
begin;
select set_config('tonightly.source', 'cc_vendor', true);
insert into public.places (id, name, category, location, source_ids)
values ('$P', 'Concurrency Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, '{"cc_vendor":"c1"}');
select pg_sleep(2);
insert into public.place_sources (place_id, source, source_id, licence) values ('$P', 'cc_vendor', 'c1', 'vendor');
commit;
SQL
sleep 0.7
q -c "select private.purge_source('$S')" >/dev/null
wait
check "purge vs running load: no live place left" "$(q -c "select count(*) from public.places where id = '$P' and listing_status = 'live'")" 0
check "purge vs running load: no value left" "$(q -c "select (select count(*) from public.place_field_values where source_id = '$S') + (select count(*) from public.place_sources where source = 'cc_vendor')")" 0
late=$(q -c "select set_config('tonightly.source', 'cc_vendor', true); update public.places set phone = '+000' where id = '$P'" 2>&1 || true)
case "$late" in *"is paused"*) echo "ok   purge: a later write from the source is refused" ;; *) echo "FAIL purge: later write was not refused: $late"; fail=1 ;; esac

# 6. Two nightly clean-ups at once: 20 refused event entries whose 12 months, and those of their contact, are over
q >/dev/null <<SQL
insert into public.event_submissions (channel, status, event_name, organiser, starts_on, venue_name, area, category, contact, contact_type, has_rights, consent_version, created_at, updated_at)
select 'site', 'rejected', 'Concurrency night', 'Made-up organiser', current_date, 'Made-up venue', 'Westlands', 'events', 'cc' || g || '@example.test', 'email', true, 'v1',
       now() - interval '13 months', now() - interval '13 months' from generate_series(1, $N) g;
SQL
sweep() { q -c "begin; select 'gone:' || (r ->> 'event_submissions') || ' failed:' || (select count(*) from jsonb_each_text(r) where value like 'failed%') from (select private.retention_sweep() as r) x; select pg_sleep(2); commit;"; }
sweep > "$TMP/night1" & sweep > "$TMP/night2" &
waited=0
for _ in $(seq 1 15); do
  sleep 0.2
  [ "$(q -c "select count(*) from pg_locks where locktype = 'advisory' and not granted")" = 1 ] && { waited=1; break; }
done
wait
check "two clean-ups at once: the second waits for the first" "$waited" 1
check "two clean-ups at once: each entry counted once, no step fails" "$(cat "$TMP/night1" "$TMP/night2" | grep gone: | sort | tr '\n' ' ')" "gone:0 failed:0 gone:$N failed:0 "
check "two clean-ups at once: no entry left" "$(q -c "select count(*) from public.event_submissions where event_name = 'Concurrency night'")" 0

# 7. A clean-up whose connection is cut after it cleared the approvals of a deleted account, before it is saved
D=$(q -c "select gen_random_uuid()")
q >/dev/null <<SQL
begin;
alter table public.user_approvals disable trigger user_approvals_insert;
insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at, created_at)
select '$D', 'booking_send', 'bookings', gen_random_uuid(), '{"partySize": 2, "tableName": "Made-up name", "notes": "Made-up note"}', 'h', now() - interval '1 hour', now() - interval '2 hours'
  from generate_series(1, $N);
alter table public.user_approvals enable trigger user_approvals_insert;
commit;
SQL
whole="select count(*) from public.user_approvals where user_id = '$D' and details ->> 'tableName' = 'Made-up name' and details ->> 'notes' = 'Made-up note' and details_hash = 'h'"
q -c "set application_name = 'cc-cut'" -c "begin" -c "select 'cleared:' || (private.retention_sweep() ->> 'user_approvals.details')" -c "select pg_sleep(30)" -c "commit" > "$TMP/cut" 2>/dev/null &
cut=0
for _ in $(seq 1 50); do
  sleep 0.2
  [ "$(q -c "select count(pg_terminate_backend(pid)) from pg_stat_activity where application_name = 'cc-cut' and query like 'select pg_sleep%' and state = 'active'")" = 1 ] && { cut=1; break; }
done
wait || true
check "a clean-up cut off: it had cleared them, then the connection went" "$cut $(grep cleared: "$TMP/cut")" "1 cleared:$N"
check "a clean-up cut off: every approval is as it was" "$(q -c "$whole")" "$N"
check "the next clean-up makes it good" "$(q -c "select private.retention_sweep() ->> 'user_approvals.details'")" "$N"
check "the next clean-up: no name or note left, no approval lost" "$(q -c "select count(*) || ' ' || count(*) filter (where details = '{\"partySize\": 2}') from public.user_approvals where user_id = '$D'")" "$N $N"

echo "Note: 40 approvals and 500 audit rows are left behind. Run pnpm db:reset before the pgTAP tests."
if [ "$fail" = 0 ]; then echo "All concurrency checks passed."; else echo "Some concurrency checks FAILED."; exit 1; fi
