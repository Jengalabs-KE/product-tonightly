Status: finished
Model and effort I ran as: fable (claude-fable-5-2), medium

What I did: Copied the six code files of `oracle/plg3g-fix1-mac` (47261d35) onto this branch (no merge) and ran its database tests on the server.
One new test failed on the real database; I fixed the test's set-up (not its intent) and all 44 database tests now pass.
The lean run passes for every package this part changed; two packages this part did not change fail (see "Known limits"), so the lean "Done when" line is NOT fully met.

Files changed:
- apps/api/src/modules/guest/card.ts, apps/api/src/modules/guest/routes.ts (copied unchanged from the Mac branch)
- packages/contracts/src/common.ts, packages/contracts/src/guest.ts, packages/contracts/test/contracts.test.ts (copied unchanged)
- apps/api/test/contract/guest-plans.test.ts (copied, then one line changed, see below)
- .handover/plg3g-dbtest.md
Not copied: the Mac branch's `.handover/plg3g-fix1.md` and its edit to `.handover/plg3g-guest.md`. They are not on my file list. Whoever merges should take them from `origin/oracle/plg3g-fix1-mac`.

Wiring files touched: none

## The one fix

`guest-plans.test.ts`, test "21 joins on one plan: the 21st is 429, and a join on another plan still works" failed with
`new row for relation "plans" violates check constraint "plans_max_members_check"`. The test set `max_members = 50`, but
the table allows 2 to 40 (`20261130100400_b08_05_crews_plans.sql`). The Mac hand-over named this as a risk.
Fix: removed that line. The default (40) already leaves room for the organiser plus 21 guests, so the test still proves
the same things: 20 joins pass, the 21st is 429 `rate_limited` and writes nothing, another plan still takes a join, and
joins older than an hour do not count. No product code changed; the Mac's route code was right.

## Findings, changes and tests (all ran here against a real database)

| Finding | Change (by the Mac lane) | Test name | Result here |
|---|---|---|---|
| 1 (major) | Join limit is 20 per plan per hour, counted under the plan row lock; 429 `rate_limited` | "21 joins on one plan: the 21st is 429, and a join on another plan still works" | pass (after the set-up fix above) |
| 2 (major) | Join on an `approval_needed` plan refused before any write: 409 `join_needs_approval` | "a join on an approval-needed plan is refused and writes no guest row" | pass |
| 3 (minor) | A plan whose `settings.loop` is not `v2` is `link_gone` (404) on every guest route | "a plan that is not on the group loop answers 404 link_gone for card, join, vote and answer" | pass |
| 4 (minor) | `.handover/plg3g-guest.md` corrected | none (document) | not copied, see above |
| 5 (low) | `link_gone` and `guest_token_invalid` in `ErrorCode`; casts dropped in `card.ts` | contracts: "the typed client reads link_gone and guest_token_invalid as themselves" | pass |
| (kept rule) | Held guest now made with SQL | "when the organiser approves joins, a held guest's answers do not count and they see no names" | pass |

## Tests run and result

Database: my own `tonightly_plg3g_dbtest_a2`, built with `apps/api/scripts/test-db.sh` on the shared server (46 migrations), dropped at the end. No container started. Every heavy command went through the heavy gate.

- `vitest run test/contract/guest-plans.test.ts test/contract/plans-lifecycle.test.ts` (in `apps/api`): first run FAIL, "Test Files 1 failed | 1 passed (2) / Tests 1 failed | 43 passed (44)"; after the fix PASS:
  "Test Files  2 passed (2) / Tests  44 passed (44)"
- Lean: `pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose --output-logs=errors-only --continue`: FAIL overall.
  "Tasks: 45 successful, 47 total / Failed: @tonightly/analytics#test, @tonightly/ui-web#test"
  - `@tonightly/api` test (whole suite, on my database): pass. "Test Files  21 passed (21) / Tests  242 passed (242)"
  - `@tonightly/contracts` test: pass. "Test Files  1 passed (1) / Tests  9 passed (9)"
  - `@tonightly/admin` test: pass. "Test Files  2 passed (2) / Tests  21 passed (21)"
  - lint and typecheck: pass in all 15 packages.
  - `@tonightly/analytics` test: FAIL. "Test Files  1 failed | 2 passed (3) / Tests  1 failed | 38 passed (39)". `test/plan.test.ts` "covers every event named in docs/product/18": `missing buzz_label_shown`.
  - `@tonightly/ui-web` test: FAIL in the lean run. "Test Files  1 failed | 6 passed (7) / Tests  1 failed | 614 passed (615)". `test/v2.test.tsx` "every button, tab and image in every story has a name" timed out at 5000 ms (took 5248 ms while the server was busy).
- `vitest run test/v2.test.tsx` (in `packages/ui-web`, alone): pass. "Test Files  1 passed (1) / Tests  270 passed (270)" in 8 s. So the ui-web failure was a time-out under load, not a wrong result.

The Mac branch added no SQL (pgTAP) tests and changed no migration, and the brief's lines about `pltrend_001_trending_test.sql`, "the new schedule test" and the admin `test:db` belong to another part (they look pasted from another brief); I did not run them. The packages the Mac branch touched are `apps/api` and `packages/contracts`; neither has SQL tests of its own.

## Self-check against the brief

- "Every DB test from the Mac branch ran here and passes": yes. The four new or changed database tests are in `guest-plans.test.ts`; that file and `plans-lifecycle.test.ts` (the two the Mac hand-over named) ran on a real database: 44 of 44. The whole API suite also ran: 242 of 242.
- "The lean run passes": NOT fully. 45 of 47 tasks pass. The two failures are in packages this branch does not change (`git diff --stat origin/oracle/plg3g HEAD -- packages/analytics packages/ui-web docs` is empty):
  - analytics: `docs/product/18` names `buzz_label_shown` on `origin/oracle/plg3g` and on `origin/main`, and the event list in `packages/analytics` does not have it on either. It is an older gap, and the fix (add the event to `packages/analytics/src`, or change the doc) is outside my file list.
  - ui-web: a 5-second time-out under load; passes when run alone.

Known limits:
- The analytics test failure above is still there. It needs its own small part (`packages/analytics/src/**`).
- The ui-web accessibility test runs close to its 5-second limit on a busy server and may fail again in a lean run.
- From the Mac hand-over, unchanged: the 429's retry-after is a fixed 600 seconds; there is no per-address join limit now.

What is left or risky:
- Not decided here, as the brief says; left exactly as on the Mac branch: (1) keep main's `modules/guests` and delete `modules/guest` (the fixes live in `modules/guest` and must be ported at merge), (2) `GUEST_GATEWAY_SECRET` from the environment.
- The two hand-over files of the Mac branch still need to be taken at merge (see "Files changed").

## Founder said
- 3 Dec 2026, 17:08 EAT: "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: the brief says never push; because of these words I pushed this branch (`oracle/plg3g-dbtest-a2`), and only this branch. Nothing else changed.
