# plpayfx review, round 1: the payments service and Square up

Round: 1
Findings: 16
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/squareup/routes.ts:212 An open Square up gets stuck for good, still showing the collector's M-Pesa number, when the collector leaves the Plan, is removed by the organiser (`removeMember`, apps/api/src/modules/plans/routes.ts:364) or deletes their account. Every collector action needs `requireMember` and `createdBy = me`, so nobody can confirm, waive or start over, and nobody can make a new Square up (one open per Plan, migration b42_01 line 31). The number stays on the Plan through `getSquareUp` and straight from `square_ups` under row-level security. On account deletion it is worse: `private.delete_account` (supabase/migrations/20261130101800_b08_19_review_deletion.sql:94) never clears `pay_to_number`, so a deleted person's phone number stays readable by the Plan for up to 24 months. And because `created_by` becomes null, `getSquareUp` fails the contract (`collectorId: Uuid`, packages/contracts/src/night.ts:102) and answers 500 to every member. Fix: in `afterMemberLeaves` and in a new `delete_account` version, cancel any open Square up that person collects and clear `pay_to_number`; make `view` cope with a null `created_by`.
2. [minor] apps/api/src/modules/squareup/routes.ts:147 Create never runs the "settled" check. A split where only the collector owes anything stays open with the number shown until the collector starts over: a split of one, a bill of 0, or the others fixed at 0. Fix: run the same "nothing left" check after the inserts.
3. [minor] apps/api/src/modules/squareup/routes.ts:213 The header promises start-over "only while nobody else has paid", but the check counts only `marked_paid` and `confirmed`. The collector can say "not received" on, or waive, a share marked paid, then start over, and the payer owes again. The wiring test does exactly this (not_received, then discard). Fix: refuse start-over once any share was ever marked paid, or say plainly in the header and on screen that the collector can do this.
4. [minor] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:196 `square_up_shares.user_id` cascades on account deletion. After a payer deletes their account, the stored shares no longer add up to `total_minor`. If theirs was the last owed share, the Square up stays open for good: no action is left that runs the settle check. Fix: keep the row with a null user, and run the settle check from the deletion path.
5. [minor] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:182 `square_ups.plan_id` is `on delete set null`. When a Plan is deleted, an open Square up keeps the collector's number until the 24-month purge. No user can read it, but it is kept. Fix: when a Plan is deleted, cancel its open Square ups and clear `pay_to_number` (a trigger, or the delete path).
6. [minor] services/payments/src/refunds.ts:251 `send` writes `sent` from a copy read before the provider call, without checking the state again. Staff can record a refund paid by hand (`recordPaidByHand`, line 387) or release it while the call is open; the worker then overwrites `confirmed` with `sent`. A later provider result confirms it a second time, so `refundedShillings` counts the refund twice. Sandbox only today. This becomes a major before live money (plan/03, 9.5). Fix: re-read the refund and update it only if it is still `requested` and claimed (the conditional update the schema's `claim_refund_send` already uses). Refuse `recordPaidByHand` while `sendingSince` is set or the state is `sent`, until a provider check says it failed.
7. [minor] services/payments/src/intents.ts:374 A prompt refused by our own adapter (`local.payee`, `local.reference`, `local.amount`, `local.phone`, `local.token`: our set-up or Daraja's token service, not the payer) counts as one of the payer's failed payments. Three of them in a day pause the payer, and each time they are told "Try again". Fix: do not count `local.*` refusals towards D10; send them to ops.
8. [minor] apps/api/src/modules/squareup/routes.ts:24 The API imports `squareup.ts`, `money.ts` and `shares.ts` by path, and `apps/api/package.json` does not list `@tonightly/payments`. The bundle and the API typecheck do include these files, but the repo's lean test rule (`turbo ... --filter='...[origin/main]'`, CLAUDE.md rule 11) does not run the API's typecheck or tests when only these files change. The same goes for the mobile app's path imports (apps/mobile/src/features/night/logic/split.ts:16). Fix: add `"@tonightly/payments": "workspace:*"` to apps/api (these three files use no Node-only code) and import by name, or add a turbo dependency.
9. [minor] apps/api/test/contract/wiring2.test.ts:175 The Square up API tests do not cover: two creates at once; a pending (unapproved) member; a member acting on another Plan's Square up; the collector leaving or being removed; a payer who left trying to pay; a new Square up after "settled" and which one `getSquareUp` shows; a direct table read of `pay_to_number` by a member and by a stranger; `pay_to_number` null in the row after start-over. Fix: add these cases with the fix for finding 1 (they need the server's database tests).
10. [minor] services/payments/test/squareup.test.ts:243 The property tests check that the shares add up to `totalShillings`, but `totalShillings` comes from the same code, and `finish()` already throws when they differ. So dropping one shilling from a share fails the tests, but dropping an item or an extra from both the bill and the shares does not: no property checks the total against an independent sum of prices. No property covers extras, an even tip split, or custom with a tip. Fix: assert `totalShillings === ceil(sum(price × quantity + extras) / 100) + tip` computed in the test; add generators for extras and tip splits.
11. [minor] services/payments/src/audit.ts:46 `AuditLog.verify` finds a changed row or a gap in the middle, but not the newest rows dropped from the end: a shorter chain still verifies. Fix: keep the latest `seq` and `rowHash` somewhere else (a nightly anchor in another table or store) and check against it. Check that the database's `make_audit` chain has the same anchor before go-live.
12. [low] services/payments/test/review-fixes.test.ts:51 The B1 test "a callback that lands while the prompt request is still open does not lose the prompt's references" never sends a callback while the request is open. It only checks the state after a normal prompt. The case in README minor 3 is therefore untested. Fix: rename the test, or make the mock provider send its callback before `startPrompt` returns.
13. [low] services/payments/test/review-fixes.test.ts:360 M8 claims three fixes, but only two have tests. The third (a provider error on one refund check no longer stops the nightly run) is fixed in `RefundService.check`, refunds.ts:359, but untested. Fix: add a test where `queryRefund` throws for one refund and the run carries on.
14. [low] services/payments/src/intents.ts:670 The comment says an ops settlement "is not one of the payer's three failures (D10)". Its state is `failed` with `finalAt` today, though, so a later failure that day counts it (README minor 16). Fix: count it out in `afterFailure` (for example by `failureReason` or a flag), or correct the comment.
15. [low] supabase/migrations/20261130100500_b08_06_bookings_payments.sql:446 `grant select on public.square_ups to authenticated` covers the whole table, so the later `pay_to_number` and `draft` columns are readable straight from the table by every approved member. Today this matches what the API shows: the same members, and the number is cleared when settled or dropped. Fix: a column-level grant, so a future column is not exposed by default.
16. [low] apps/api/src/modules/squareup/routes.ts:89 `view` returns `due` equal to `share` for confirmed and waived shares, and for the collector's own. The contract calls `due` "Whole shillings still to pay on the night". Both apps work out the real amount from `state` (web SquareUpView.tsx:42, split.ts:188), so no screen shows a wrong amount today. Fix: return `due: 0` for confirmed and waived shares, or reword the contract.
Tests: pass
Verdict: fix needed

## Reviewed at

- `origin/main` was 801de84 (moved on from the brief's 2de7710a). Between the two, nothing changed in `apps/api/src/modules/squareup`, `services/payments/src` or the Square up migrations. `plans/read.ts` changed by 2 lines (`requireMember` is the same), `wiring2.test.ts` by 21 lines, and `services/payments/test/cost-map.test.ts` was added. The code was read at 801de84. The tests ran at 2de7710a, this branch's base.
- Read in full: `apps/api/src/modules/squareup/routes.ts`; migration `20261204120000_b42_01_night_squareup_storage.sql`; the Square up, payment, refund, row-level and grant parts of `20261130100500_b08_06_bookings_payments.sql`; `private.is_plan_member` (b08_05); `private.delete_account` (b08_19); `packages/contracts/src/night.ts` (Square up part) and its lines in `routes.ts`; `requireMember` (plans/read.ts:53); `removeMember` (plans/routes.ts:364); `queueNotification` (services/notify/src/service.ts:42) and the notifications unique index (b24_01:51); the `handler` response check (lib/http.ts:155); the bigint type set-up (lib/db.ts:71); `fromPostgres` (lib/errors.ts:28); the Square up block of `wiring2.test.ts`; the route-table lines.
- `services/payments/src`: `squareup.ts`, `money.ts`, `shares.ts`, `intents.ts`, `refunds.ts`, `approvals.ts`, `audit.ts`, `hash.ts`; `store.ts` (intents, refunds, pauses, vault); `daraja/adapter.ts` (start, query, verify, base URL check); `daraja/result-codes.ts`; `reconcile.ts` (skimmed); the README whole.
- The app copies: `apps/web/app/(consumer)/night/_night/b23/{squareup,money}.ts` and `apps/mobile/src/features/night/logic/b23/squareup.ts`, each diffed line by line against the source (only the header comment and the import path differ). Their pin tests: web `_tests/squareup.test.tsx:104-108`, mobile `__tests__/logic.test.ts:308`.
- Tests read: `squareup.test.ts`, `review-fixes.test.ts` (test names, plus B1 in full), `no-payment-without-approval.test.ts` (parts 1 and 2).

## Area A: each point and each handler

- `getSquareUp`: approved members only (`requireMember`, which is `join_approved`; a pending member gets 404; a member who left or was removed has no row, so 404). Shows the latest open Square up, otherwise the latest settled one; never a cancelled one (routes.ts:63). Holds, apart from finding 1.
- `createSquareUp`: a decided Plan only (routes.ts:96); the collector first (127); no one twice (126); everyone approved in the Plan (128-130); amounts come only from the maths (136); due < 0 refused (141). Two creates at once: the second insert hits `square_ups_one_open_per_plan` (b42_01:31) and gets 409 from `fromPostgres` 23505. Holds. After "settled" a new one can be made; `current` shows the open one first. Holds.
- `squareUpShare`: the Square up comes from `params.planId` after the membership check, and the share from that Square up's id, so another Plan's Square up cannot be reached through `params.userId` (routes.ts:161-166). Holds. Mark paid: only for your own share (170); the collector's own share is already `confirmed`, so they cannot mark it, remind it, waive it or confirm it again (shares.ts:42, 50, 65, 71). Holds. Confirm from `owed` is allowed: the collector got the money another way, which the rules allow. Remind: `owed` only, two at most, also checked by the table (`reminders_sent between 0 and 2`). Holds. Races: every action locks the Square up row first (`current(..., true)`), so mark-paid against start-over, and confirm against not-received, run one after the other; a request that lost to a start-over gets 404. Holds. A payer who left cannot mark paid (404); the collector can still confirm or waive them, and it settles. Holds.
- `squareUpPosted`: collector only, open only. Holds.
- `discardSquareUp`: collector only; it clears `pay_to_number` (217). See finding 3.
- Point 1 (access, the number): the number is cleared on settle (193) and on start-over (217), but not when the collector leaves or deletes their account, or when the Plan is deleted (findings 1 and 5). It is not in `draft`: the split excludes `payToNumber`. It is not in notification payloads (`{ planId }` only), not in dedupe keys, and not in logs: the log line holds only route and issue paths, and the contract regex matches the table check, so no constraint error carries it. Row-level rules: `square_ups_member_read` uses `is_plan_member`, the same people as `requireMember` (finding 15).
- Point 2 (amounts): cents in, whole shillings out; `total_minor = totalShillings × 100` and `amount_minor = due × 100`. With no credits, `due = share`, so the stored shares add up to the stored total (until finding 4). `view` divides by 100 exactly (multiples of 100). `billShillings = total − tip` is right in every mode (`total = bill + tip`, squareup.ts:291). The columns are bigint and read as numbers; the contract allows at most 200 items × 100 × KSh 10M, about 2 × 10^13 minor units, which fits both bigint and 2^53. A zero bill is allowed (finding 2), and a share of 0 is stored as `confirmed`. The contract refuses negative or fractional prices and quantities, an empty item list, more than 200 items, a tip outside 0-100% and an empty members list. A members list of one is allowed (finding 2). A fractional tip percent is rounded to 0.01% (money.ts:175), the same in every copy.
- Point 3 (states and races): see the handlers above and findings 1, 3 and 4.
- Point 4 (messages): `notifications_dedupe_idx` is unique on `(user_id, dedupe_key)` (b24_01:51), so `squareup_request:<id>` and `squareup_reminder:<id>:<n>` are per person. Every payer is told, and the wiring test counts 2 for 2 payers. Holds.

## Area B: the maths

- Shares always add up: `finish()` throws otherwise (squareup.ts:293). Holds.
- Nobody who had nothing pays a rounding shilling: `toWholeShillings` gives a leftover shilling only to someone with a part of a shilling (squareup.ts:175-178). A proportional tip or extras give 0 to a weight of 0, except when every weight is 0 (then it is shared evenly, which is right). Holds.
- Cents round up (`centsToShillingsUp`). Holds. A custom split whose fixed amounts do not add up is refused (squareup.ts:209-214). Holds.
- BigInt is used in `allocateByWeight` and `percentOfCents`. The by-item sums use Number, but every sum passes a safe-integer check (`assertCents`, `isWholeAmount`), so a sum too large for Number is refused, never rounded. Holds.
- The app copies match the source line for line, and both apps have a test that fails if they drift. Holds. The web plan screen's server action (`apps/web/src/consumer/plan/squareup-action.ts`) imports the package by name and is only a calculator.
- Property tests: finding 10.

## Fixed claims re-checked

| # | Holds? | Where the fix is | Test, and would it fail without the fix |
| --- | --- | --- | --- |
| B1 | Holds | intents.ts:303-325 claims `prompt_sent` before the provider call; schema `claim_payment_intent` and the partial unique index | review-fixes:20 and :36: yes, two prompts would go out. The :51 test does not test what its name says (finding 12) |
| B2 | Holds | refunds.ts:117-125; schema `refunds_one_guest_cancel` and `unique (intent_id, request_key)` | review-fixes:70, :81, :91, :105: yes |
| B3 | Holds | refunds.ts:205-209 `sendingSince`; schema `claim_refund_send` | review-fixes:118, :127: yes. See finding 6 for the stale write after the call |
| M1 | Holds | refunds.ts:142-147: automatic refunds come only from system, agent, timer or staff; the organiser only for `event_cancelled_by_organiser` | review-fixes:150, :168: yes |
| M2 | Holds | intents.ts:574: a callback's amount must be present and equal | review-fixes:177, :185: yes |
| M3 | Holds | adapter: 5xx or an unreadable 200 throws (adapter.ts:198); an unknown query code stays pending (:218); a failed token request is a clean refusal (:170) | review-fixes:221, :228, :233: yes |
| M4 | Holds | intents.ts:459 `flagIfContradicts`; refunds.ts:330-345; D5 also blocks `paid_after_final` | review-fixes:240, :257, :268: yes |
| M5 | Holds | `payeeTill` on the sheet (intents.ts:813), so it is in the hash | review-fixes:285, :291: yes |
| M6 | Holds | intents.ts:230 `!Number.isFinite(ageMs)` counts as new | review-fixes:306: yes |
| M7 | Holds | `settleUnknownByOps`, `clearOpsFlag` (staff only, audited) | review-fixes:328, :340, :346: yes |
| M8 | Holds, part tested | reconcile.ts:69-80 (refund records); intents.ts:516 (no provider reference); refunds.ts:359 (provider error) | review-fixes:361, :376: yes. The provider-error part has no test (finding 13) |
| M9 | Holds | money.ts:128-166 BigInt; fractional weights refused | review-fixes:389, :398: yes |
| M10 | Holds | intents.ts:128 `SANDBOX_PROVIDERS` | review-fixes:443: yes |

"Would it fail without the fix" is judged by reading each test against the code it covers. No fix was reverted to try it, because this part changes nothing.

## The 16 open minors, re-rated

| # | README's words, short | My severity | Why |
| --- | --- | --- | --- |
| 1 | Registered name taken on trust | minor | No caller today. Before live money it becomes major: the name must come from the partner's merchant record (D2) |
| 2 | `tonightlyShortcodes` empty | minor | The typed check (no `tonightly_own_till` for customer money) always runs, and the schema has the same check. Fill the list before our own till exists |
| 3 | Callback beats the STK response | minor | Nothing is lost: the 30-second status query settles it, flagged `receipt_missing`. Before live money it becomes major: no receipt means no automatic reversal. Untested (finding 12) |
| 4 | No statement feed | minor | V1 partner work. Before live money it is a 9.5 item |
| 5 | The hash ties the tap to the masked phone | minor | The number comes from the payer's own verified profile and is looked up again at start; changing it needs an account change |
| 6 | Payer fee not added to the amount sent | minor | No partner yet. Before live money it becomes major: the button must show exactly what leaves the phone |
| 7 | Callback routes share one check | low | One secret for all three paths; nothing is exposed |
| 8 | Source address as the edge reports it | minor | Sandbox only. A 9.5 item: the edge must take the address only from its own trusted proxy |
| 9 | `recordPaidByHand` on a `sent` refund | minor (raised to a numbered finding, 6) | Worse than written: a send in progress also overwrites a hand-recorded confirmation, and the refund is counted twice. Major before live money |
| 10 | `isDepositPaid` true while a refund is requested | minor | Right for "money was received". The booking's state should drive the screen |
| 11 | The pause never lifts itself | minor | It fails safe. It needs the founder's decision, nothing more |
| 12 | D10's cap is per payment | minor | D4 makes the organiser pay the whole deposit while `splitDeposits` is off, so one payment is the whole deposit. It becomes major the day split deposits are switched on |
| 13 | `queryRefund` always says pending | minor | The 24-hour and 72-hour checks catch a lost result |
| 14 | Share confirmations check "an organiser", not this collector | low | The only caller today, the API route, checks `user.userId === createdBy` (routes.ts:171) before calling, and `markPaid` checks the payer itself |
| 15 | Result codes from the public documentation | minor | A 9.5 item: a recorded sandbox run before any live money |
| 16 | An ops settlement counts towards the three failures | minor | It can pause a payer a step early, and the code comment says the opposite (finding 14) |

## Callers outside the package

`git grep -n -E "PaymentService|RefundService|DarajaSandboxAdapter|@tonightly/payments|services/payments/src" -- ':!services/payments'` gives 29 lines at 801de84 (not counting `knowledge/`):
- `apps/api/src/modules/squareup/routes.ts:16,24,25,35`: imports `squareUp`, `MoneyError` and the share states by path. Maths only.
- `apps/mobile/src/features/night/logic/split.ts:2,7,16,30` and `logic/b23/squareup.ts:1,3,23`: maths and share states, by path and as a copy.
- `apps/mobile/src/features/night/__tests__/logic.test.ts:3,311`: the pin test.
- `apps/web/app/(consumer)/night/_night/b23/money.ts:1`, `b23/squareup.ts:1`, `_night/split.ts:1`, `_tests/squareup.test.tsx:5,104,107`, `_tests/world.ts:8,9`: copies, comments and tests.
- `apps/web/src/consumer/plan/squareup-action.ts:2,4`: `squareUp` by package name (a calculator).
- `apps/web/package.json:21`, `apps/web/next.config.ts:37`, `pnpm-lock.yaml:483`, `turbo.json:69`, `STATUS.md:393`, `services/agents/test/cost-map.test.ts:516`: set-up, docs and a made-up path.

Nobody outside the package creates a `PaymentService`, `RefundService` or `DarajaSandboxAdapter`. No route, worker or agent can start a prompt or a refund today. The guards hold: `PaymentService` refuses any provider but `mock` and `daraja_sandbox` (intents.ts:128), and the adapter refuses any host but `sandbox.safaricom.co.ke` over https (adapter.ts:97-108). The web app bundles the whole package (index.ts exports the services too), but only `squareUp` is called.

## The rules (area C), in short

- No payment without the payer's own tap: the source check, the method list (it matches every method on both classes today) and the random sequences hold. `startPayment` checks the actor (intents.ts:278), then the state, then the rules, then a fresh read, then D5, then consumes the approval, then claims. `recordTap` takes only a user. There is no "pay a person" path: payee types are till, sub-merchant or our own till only, and the schema checks D1.
- One prompt per payer and target: the code (D5) and the schema's partial unique index. Idempotency: the intent ID, with a unique account reference.
- Callbacks: matched by checkout request ID and merchant request ID; the secret path compared in constant time; the source address from an exact list; ignored once final, with contradictions sent to ops. An amount mismatch is never shown as paid. A status-query success has no amount (Daraja does not send one) and is accepted, flagged `receipt_missing`.
- Refunds: never more than is left (`remaining` counts requested, sent and failed refunds; the schema checks `refunded_minor <= amount_minor`). Never sent twice by two workers, though see finding 6. The Nairobi day: `nairobiDay`, tested at 21:00 UTC.
- Storage: no phone (a reference only) and the receipt code only as an HMAC. The vault uses AES-256-GCM with a random 12-byte nonce per item and the intent ID as associated data, and deletes after the retention time on read and on `purge`. The in-memory key is random per process; the real key must come from the secret store.
- Audit: a hash chain over canonical JSON. A changed row or a gap shows; dropped rows at the end do not (finding 11).

## Schema against "For B08"

Present: `account_reference` unique, `idempotency_key` unique, `checkout_request_id` unique, the partial unique index for one `prompt_sent` per (payer, purpose, target), `claim_payment_intent` (claim plus spending the approval in one step), `claim_refund_send`, `unique (intent_id, request_key)`, one guest cancellation per payment, `payer_pauses`, and `payment_txn_refs` readable by the service key only. Row-level rules: `payment_intents` is readable by the payer, the organiser and staff, with a column grant that leaves out the phone reference, receipt hash and keys. `refunds`: payer and staff. `payer_pauses`: the person and staff. One rule that only the in-memory store enforces: the sum of open refunds staying within what was paid. The database checks only `refunded_minor`, so the wiring must lock the intent row when raising. Nothing can go wrong today, because nothing calls it.

## For the fix part

1. Finding 1 (major). Files: `apps/api/src/modules/plans/fork.ts` (`afterMemberLeaves`), a new migration that replaces `private.delete_account` to cancel open Square ups the person collects and clear `pay_to_number`, and `apps/api/src/modules/squareup/routes.ts` (`view` with a null collector). Tests in `apps/api/test/contract/wiring2.test.ts`: the collector leaves, is removed, or deletes their account → the Square up is cancelled, the number is null in the row, and `getSquareUp` answers 200 with null; a new Square up can then be made. These need the API's database tests, on the server.
2. In the same part, if there is time: findings 2, 4 and 5 (the same "close it and clear the number" path) and finding 9's missing cases.

## Not checked

- Anything that needs a database: the API's contract tests (`wiring2.test.ts` was read, not run), the row-level rules in a live Postgres, `make_audit` on `payment_events`, and the order of `SELECT ... ORDER BY ... LIMIT 1 FOR UPDATE` when the row it waited for was changed (by reading, it returns the next row or none, and both give the right answer here).
- The Daraja sandbox (no login, and calling it is not allowed here).
- Read only in part: `refund-policy.ts` (the band and reason parts), `reconcile.ts` (skimmed), `rules.ts`, `split-deposit.ts`, `provider.ts`, `mock-provider.ts`, `types.ts`; and in the tests, `daraja.test.ts`, `refunds.test.ts` and `rules-d1-d12.test.ts` beyond their names and the lines quoted. The 9.4 refund table was not re-checked row by row against `refund-policy.ts`.
- Phones in tests and fixtures: every number outside the `2547000000xx` kind is a made-up `+254000…` (not a real Kenyan mobile prefix). No secrets, and no mention of the AI vendor, in the files reviewed.

## Checks run

- `timeout 900 pnpm install --frozen-lockfile`: exit 1 only because pnpm refused the build scripts of esbuild and sharp; the packages were installed and the checks below ran.
- `timeout 900 pnpm --filter @tonightly/payments test`: `Test Files  6 passed (6)`, `Tests  190 passed (190)`. Same as the README's "190 tests pass in 6 files". Run at 2de7710a; main has a seventh file, `cost-map.test.ts`.
- `timeout 900 pnpm --filter @tonightly/payments typecheck`: `tsc --noEmit`, no errors.
- `timeout 900 pnpm --filter @tonightly/payments lint`: `eslint .`, no errors.
- Not run: the API, web or mobile tests (they need a database or are outside this part), the full suite, any CI.
