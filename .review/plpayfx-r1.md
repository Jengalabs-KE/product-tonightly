# plpayfx review, round 1: payments service and Square up (work in progress)

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/squareup/routes.ts:212 When the collector leaves the Plan, is removed by the organiser, or deletes their account, the open Square up can never be settled or dropped: every collector action needs `requireMember` and `createdBy = me`. Their M-Pesa number stays on the Plan (shown by `getSquareUp`, and readable straight from `square_ups` under row-level security). On account deletion `private.delete_account` (supabase/migrations/20261130101800_b08_19_review_deletion.sql:94) does not clear `pay_to_number`, `created_by` becomes null, and `getSquareUp` then fails the contract (`collectorId: Uuid`) with a 500 for every member. No new Square up can be made (one open per Plan). Fix: when a member leaves or is removed (`afterMemberLeaves`) and in `delete_account`, cancel any open Square up they collect and clear `pay_to_number`; make `view` survive a null `created_by`.
2. [minor] apps/api/src/modules/squareup/routes.ts:147 Create never checks for "settled". A split where nobody but the collector owes anything (a split of one, a bill of 0, others fixed at 0) stays open, with the number shown, until the collector starts over. Fix: run the same "nothing left" check after the inserts.
3. [minor] apps/api/src/modules/squareup/routes.ts:213 "Start over only while nobody else has paid" protects only `marked_paid` and `confirmed`. The collector can say "not received" or waive a `marked_paid` share, then start over, and the payer owes again. The wiring test does exactly this (not_received then discard). Fix: say in the header that a share marked paid can be sent back by the collector; or refuse start-over once any share has ever been marked paid.
4. [minor] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:196 `square_up_shares.user_id` cascades on account deletion. Once a payer deletes their account, the stored shares no longer add up to `total_minor`, and if theirs was the last owed share the Square up stays open for good (no action is left that runs the settle check). Fix: keep the row with a null user (or a "former member" marker) and run the settle check on deletion.
5. [minor] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:182 `square_ups.plan_id` is `on delete set null`. When a Plan is deleted, an open Square up keeps the collector's number for up to 24 months (the purge), unreadable by anyone but kept. Fix: on Plan delete, cancel open Square ups and clear `pay_to_number` (trigger or the delete path).
6. [low] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:446 `grant select on public.square_ups to authenticated` is table-wide, so the later `pay_to_number` and `draft` columns are readable by every approved member straight from the table. Today this matches what the API shows (same members, number cleared when settled or dropped), so nothing extra leaks; a column-level grant would keep it that way when the rules change.
Tests: not run yet
Verdict: fix needed

(Area C still being read. This file is updated as the review goes.)
