# Review plg3s2b, round 1

Reviewed: `git diff e5260c042...origin/oracle/plg3s2b` (head 24b4fc7), the hand-over `.handover/plg3s2b-build.md`, and the
migrations the code and tests write to (`g2_01_group_loop`, `g2_02_holds_approvals`, `g2_04_review_fixes`, `b08_05`,
`b08_06`). Report only; nothing fixed. Reviewer: a fresh session that did not write this code.

Round: 1
Findings: 4
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/repick.ts:203 and :290 An ask can stay open for ever when a table is confirmed after the lock (the normal booking path). `createAsk` sets the K17 timer to the live K16 (3 hours before the table) when that is sooner, but `lapseAsks` lapses only asks 30 minutes old or past the stored `repick_close_at`, which still holds the lock-time value (90 minutes before). Example: table 8pm, confirmed at 3pm, ask at 4:45pm: the timer fires at 5pm, `lapseAsks` finds nothing due ("none_due"), the timer is marked fired, and no other timer exists. The ask never lapses; the asker sees "open" for good. Fix: lapse by the timer's own due time (store `lapses_at` on the ask, or pass the timer's `due_at` and lapse asks whose own K17 has passed), or move `repick_close_at` when a table is confirmed (the builder's left-over item 2) and have `lapseAsks` use the same `min(30 minutes, live K16, stored K16)` as `createAsk`.
2. [minor] apps/api/src/modules/plans/repick.ts:208 The organiser and co-organiser get no notice for an ask made within 15 minutes of any earlier ask, even one already answered. If the organiser Keeps ask A at 6:05 and B asks at 6:10, nobody is told about B, and B lapses unseen at K17 unless the organiser opens the ask list. Fix: skip the notice only when an ask in the same group is still open.
3. [minor] apps/api/src/modules/plans/repick.ts:237 `listRepickAsks` returns the stored `repick_close_at` as `closeAt`. After a table is confirmed post-lock it shows 90 minutes before the table while asks are refused from 3 hours before; after "Deposit paid" it shows a time still to come while every ask is refused. Fix: return `repickCloseAtFor(...)` (live, capped by the stored value), or move the stored value when the booking changes.
4. [minor] apps/api/src/modules/plans/repick.ts:163 A co-organiser is refused an ask (403). plan/12 1.8 says only "Never the organiser" and the engine allows a co-organiser; this is a rule the spec does not have. It is defensible (the co-organiser can Swap or Pick another), but it should be a decision in plan/12, not only in code. Fix: confirm with the founder and write it into plan/12 1.8, or drop the check.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

Yes. The build brief had "Done when" with a test per case, and `apps/api/test/contract/plans-repick-asks.test.ts` has one
per case. The builder ran the pure, route-table, coverage and wire tests, the notify and contracts suites, eslint and tsc
for the touched packages, and wrote the results (counts, not raw output) in the hand-over. The self-check and known limits
are in `.handover/plg3s2b-build.md`. The database tests were honestly marked "not run".

## Tests this review ran

- apps/api: `test/plans-repick-pure.test.ts`, `test/route-table.test.ts`, `test/coverage.test.ts`, `test/fix1-wire.test.ts`: pass, 4 files, 29 tests (after building `@tonightly/huddle-engine` and `@tonightly/geo`).
- services/notify vitest: pass, 11 files, 221 tests (includes `api-written-types.test.ts`).
- packages/contracts vitest: pass, 3 files, 23 tests.
- apps/api `tsc --noEmit`: clean. eslint on the changed api files: clean.
- `test/contract/plans-repick-asks.test.ts` and `test/contract/plans-lifecycle.test.ts`: not run, needs the database. This container has the Docker client but no daemon and no Supabase stack, so `apps/api/scripts/test-db.sh` cannot build the test database.

Read instead against the migrations: the `bookings` insert (columns, `code` pattern `TNL-XXXXX`, `confirmed_by` set for
`confirmed`, `deposit_paid` from g2_02, the `bookings_scope` trigger), the `plan_private_needs` insert (`plan_id`, `user_id`,
`budget_cap_minor`, `currency` all exist; the FK to `plan_members` holds because the late joiner joined first), the
co-organiser updates (the `plans_sync_co_organiser` trigger needs an approved member, which they are), `job_timers.kind`
(`repick_ask_lapse` is allowed since g2_02), the `plan_repick_asks` columns, unique indexes, status check and
`closed_at` check, and the RLS policy. A 1,500 KES place against a 1,000 KES cap fails the budget filter (10% margin),
so the free late-joiner ask should hold. Simple-mode `castVote` "in" writes kind `pick`, which the engine's `pick_lost`
ground reads. Late joins of a locked loop plan are allowed and default to `in`. I found no insert or query that would
fail on a real database, but these tests remain unproven until run on jenga-cloud.

## Build "Done when", each with a verdict

- Simple mode loser may ask; organiser may not; shape D refuses: met in code (engine plus API, 403 / 409); contract test written, not run.
- One ask per person, two per plan; late joiner's limit ask is free and outside the two: met in code; serialised by the plan row lock; contract test written, not run.
- Nothing before the lock or after K16; out or not approved refused: met in code (409 / 404); contract test written, not run.
- The lock sets `repick_close_at` (90 minutes, 3 hours with a confirmed table): met at the lock and at a swap; not moved later (findings 1 and 3). Pure K16 test passes; contract test not run.
- Asks within 15 minutes show as one; K17 lapses; Keep closes: grouping pure test passes. K17 fails in one real case (finding 1). Keep met.
- On Keep the asker gets the answer, outside the message cap: met (`plan_repick_answer`, `planCap: "outside"`, never held by day); also on a swap.
- A member who is neither organiser nor co-organiser cannot read another person's ask: met (list filters to own asks with no name and no groups; RLS agrees; notices carry only the plan id; the plan view does not read asks).
- With "Deposit paid" set, an ask is refused with a clear message, not a database error: met (409, same test as `private.g2_plan_deposit_paid`).
- With asks turned off for the plan, an ask is refused: met (reads `plans.repick_asks_on`).
- Every type the API writes is known to notify: met (`api-written-types.test.ts` passes).

## Checks from the brief

- Visibility: no path found that shows a member, guest, removed person or outsider another person's ask, reason, preferred place or name. Non-members get 404 before any ask data; a non-host's Keep is 403 before the ask is looked up. Returning a person's own asks (no name, no groups) to any member is safe. The "two asks" refusal tells a would-be asker that two asks exist, but not whose; that is inherent in the rule.
- Races: `createAsk`, `keepAsk`, `lapseAsks` and the swap all lock the plan row first, so two asks at once, Keep against lapse and Keep against swap are serialised. Every database guard (`g2_repick_ask_guard`, unique index, FKs, reason pattern) is checked first by the API with the same or a stricter test, so none surfaces as a 500.
- Timers: one `repick_ask_lapse` timer per ask, `target_id` is the plan, the worker passes it as `planId`. It is not in `LOOP_TIMER_KINDS`, so loop and night reschedules keep it. A run twice or late is harmless (lapses only what is due). Gap: finding 1.
- Rules: no secrets, personal data, hard-coded paths or tool names in the diff; made-up names only.

## The builder's known limits, judged

- K16 not moved after a later table confirmation or "Deposit paid": the ask route checks both live, so asks are refused correctly. But the lapse time goes wrong (finding 1, major) and the shown close time goes wrong (finding 3, minor).
- Keep also closes the other asks grouped with it: acceptable. The organiser sees the group as one (all reasons and places), and plan/12 1.8 says asks within 15 minutes show as one. No finding.
- A lapse is silent: acceptable. plan/12 names only the answer as a notice; the asker sees "lapsed" on next open. No finding.

## Known and outside this part's files (not scored)

- `private.g2_repick_ask_guard` accepts an ask before the lock and from a member who is out or not approved (the API refuses both).
- No guest route for a light guest's one ask (plan/12 1.4).
- No route turns asks off or on; only SQL sets `plans.repick_asks_on`.
