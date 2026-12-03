Status: blocked
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Ran both Playwright suites for the first time on jenga-cloud (local Supabase stack, `pnpm dev` on 5186). Queue suite passes. Collections spec needed two test fixes (a race on the audit row, a cold page compile) and now passes.
Files changed: apps/admin/e2e/collections-publish.spec.ts, .handover/pladmin-fixf.md

## Findings table
| Finding | Change | Test |
|---|---|---|
| r2 major 1 / c2 major 1: queue keyboard e2e and collections-publish e2e never ran | Ran both against the real stack. Spec 1 asserted the define audit row right after the 12 rows showed, but the 12 rows were already on screen from earlier loads, so it read the log before the click's write finished (log shows the row arrived seconds later). It now polls for a row newer than the click. `openCollection` waits up to 45 s for the first dev compile of `/collections/[id]` (log: "Compiling /collections/[id]", 5 s default was too short). | Output below |
| c2 minor (url/domain opt-out spelling), c2 low (test name) | Not changed: minors, not on a line I changed (brief rule) | n/a |

## Tests run and result
`pnpm e2e` (via bin/heavy), queue suite: `13 passed (2.9m)`; includes
`✓ 13 [admin] › e2e/specs/2-clear-60.spec.ts:12:1 › a curator clears 60 queue items from the keyboard, well inside an hour (43.0s)` and `60 items: 56 approved, 4 rejected; console time 39.2 s in all, median 605 ms, worst 1714 ms per item.`
`playwright test -c e2e/collections.config.ts` (via bin/heavy), after the fix:
```
✓ 1 collections-publish.spec.ts:55 › 1. the founder loads the rules of the 12 collections (3.7s)
✓ 2 ... 2. the curator starts the collection; unchecked and stale venues are refused with their reason (10.0s)
✓ 3 ... 3. a checked venue goes in only with every by-hand rule ticked; below the minimum, Publish stays off (16.1s)
✓ 4 ... 4. at five venues the curator publishes: the date is written, the audit row is there (8.4s)
✓ 5 ... 5. staff without the curator role cannot open the screen; the curator unpublishes with a reason (9.6s)
5 passed (51.0s)
```
Before the fix (same stack): `1 failed ... expect(received).toBeGreaterThan(expected) Expected: > 0 Received: 0` at the audit line, then (after that was fixed) `Locator: getByTestId('collection-title') ... Timeout: 5000ms`.
`pnpm typecheck`: `$ tsc --noEmit` (no errors). `pnpm lint`: `$ eslint .` (no errors).
`vitest run -c test/collections/vitest.config.ts`: `Test Files 2 failed | 3 passed (5)`, `Tests 19 failed | 57 passed | 2 skipped (78)`. RED. These are the db tests (first message: "<name> as <who> failed: ..."), run against the SHARED local database, which my two e2e runs had just seeded and changed (published `new-this-month`, demo staff, e2e venues). The check at c2 got 78 passed on a throwaway database. I could not see the full error or re-run on a clean database: a second run (and a `--project db` run) has waited since ~13:35 for a heavy slot; both slots are held for over an hour (slot 1: pid 154837 since 12:44, a process that no longer exists; slot 2: pid 293849 since 13:51). I did not run around the gate.

## Self-check against the brief
- Each blocker and major has a fix and a test or quote: the only open major (e2e never run) is done, output above. The db-test run on a clean database is NOT confirmed (see above).
- No file outside the list changed: only e2e/collections-publish.spec.ts (allowed: apps/admin/e2e/collections*.ts) and this hand-over. `git diff --stat origin/main` shows no other file of mine.
- Hand-over says finished: it cannot, because of the red db run.

Known limits: e2e ran in `pnpm dev`, not a production build. The 19 db failures are probably shared-DB state from the e2e seed, not the SQL (the c2 check passed 78 on a clean DB, and I changed no SQL), but I did not prove that.
What is left or risky: a clean-database run of `vitest run -c test/collections/vitest.config.ts` (build the DB with `TEST_DB_NAME=... bash apps/api/scripts/test-db.sh` or reset the shared one, then run) to turn the db count green. The shared local database now holds the e2e demo rows (staff, venues, a published "New this month"); `pnpm seed -- --remove` clears the staff/queue demo rows.
Blocked on: heavy-test gate slots held >1 h (stale pid 154837 in slot 1); I need one slot to run the db tests on a clean database.

## Founder said
nothing
