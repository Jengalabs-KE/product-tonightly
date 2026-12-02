Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: Ran the two browser suites that had never run (queue 13/13, collections publish 5/5) on a local Supabase stack. Re-checked major 2 (fixed in fix2) on the full schema. No code change was needed.
Files changed: .handover/pladmin-fix3.md

## Findings (.review/pladmin-r2.md: 0 blockers, 2 majors)

| Finding | Change | Test |
|---|---|---|
| Major 1: queue keyboard e2e and collections-publish spec never run, no output pasted | Ran both; both pass unchanged (output below) | `pnpm e2e`: 13 passed. `playwright test -c e2e/collections.config.ts`: 5 passed |
| Major 2: opt-out check misses outside ids | Already fixed in a9f94cb (pladmin-fix2); no new change. Its database tests had not run on the full Supabase stack by their builder; they do now | `apps/admin/test/collections/collections.db.test.ts:146` "refuses a venue opted out by an outside id (the Google place id the discovery takedown writes)" and :158, inside the 78 passed below |

## How the stack was run
A separate throwaway Supabase stack (a copy of `supabase/` in the scratch folder; project id `pladminfix3`, ports 55421, 55422 and 55424, bound to 127.0.0.1), all migrations plus seed. The shared `tonightly` stack was not touched. Console: `pnpm dev` on 5186 against it. Stack, network and dev server are removed.

Variables set for the runs: `SUPABASE_DB_CONTAINER=supabase_db_pladminfix3`, `ADMIN_SEED_DB_URL` and `ADMIN_TEST_DB_URL` to port 55422, `TONIGHTLY_MAIL_URL=http://127.0.0.1:55424`. Script messages that say "shared local database" or "54424" are fixed text; the runs used the throwaway stack. Every test command except lint went through `bin/heavy`.

## Tests run and result (raw output; heavy's waiting lines left out)

`pnpm --filter @tonightly/admin e2e`
```
$ playwright test -c e2e/playwright.config.ts
b21 migrations applied to the shared local database.
Removed the b21 demo rows (0 listings could only be set to removed; audit rows stay: they are append-only).
Seeded: 4 staff, 1 member, 41 places, 12 events, 70 queue items, 4 takedowns, 3 reports, 2 claims, 3 bookings.
Sign in at http://127.0.0.1:5186 with rehema@staff.tonightly.test (curator), tom@staff.tonightly.test (moderator), wairimu@staff.tonightly.test (ops), jabari@staff.tonightly.test (founder); the code arrives at http://127.0.0.1:54424.

Running 13 tests using 1 worker

  ✓   1 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:18:1 › 1. the queue puts events in the next 48 hours first (12.3s)
  ✓   2 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:29:1 › 2. an item shows the source on the left and the fields on the right, evidence highlighted (9.7s)
  ✓   3 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:47:1 › 3. approve, edit, merge and reject with a reason, from the keyboard (47.3s)
  ✓   4 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:111:1 › 4. risky posters wait for a person and are never published on their own (12.9s)
  ✓   5 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:126:1 › 5. takedowns show a visible 24-hour countdown (8.6s)
  ✓   6 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:156:3 › 6. curator sees only their screens, and the others are not there (35.0s)
  ✓   7 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:156:3 › 6. moderator sees only their screens, and the others are not there (23.5s)
  ✓   8 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:156:3 › 6. ops sees only their screens, and the others are not there (26.4s)
  ✓   9 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:156:3 › 6. founder sees only their screens, and the others are not there (31.3s)
  ✓  10 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:173:1 › 6. a member without a staff role is refused (6.2s)
  ✓  11 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:184:1 › every admin action above is in the activity log, with who did it (9.8s)
  ✓  12 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:194:1 › no sensitive profile data is shown: no person's phone, email, date of birth or allergies on any screen (32.9s)
60 items: 56 approved, 4 rejected; console time 88.0 s in all, median 1306 ms, worst 3890 ms per item.
  ✓  13 [admin] › e2e/specs/2-clear-60.spec.ts:12:1 › a curator clears 60 queue items from the keyboard, well inside an hour (1.6m)

  13 passed (6.1m)
```

`pnpm --filter @tonightly/admin exec playwright test -c e2e/collections.config.ts`
```
b21 migrations applied to the shared local database.
NOTICE:  extension "unaccent" already exists, skipping
Seeded: 4 staff, 1 member, 41 places, 12 events, 70 queue items, 4 takedowns, 3 reports, 2 claims, 3 bookings.
Sign in at http://127.0.0.1:5186 with rehema@staff.tonightly.test (curator), tom@staff.tonightly.test (moderator), wairimu@staff.tonightly.test (ops), jabari@staff.tonightly.test (founder); the code arrives at http://127.0.0.1:54424.

Running 5 tests using 1 worker

  ✓  1 [admin] › e2e/collections-publish.spec.ts:54:1 › 1. the founder loads the rules of the 12 collections (7.3s)
  ✓  2 [admin] › e2e/collections-publish.spec.ts:65:1 › 2. the curator starts the collection; unchecked and stale venues are refused with their reason (16.7s)
  ✓  3 [admin] › e2e/collections-publish.spec.ts:86:1 › 3. a checked venue goes in only with every by-hand rule ticked; below the minimum, Publish stays off (23.9s)
  ✓  4 [admin] › e2e/collections-publish.spec.ts:105:1 › 4. at five venues the curator publishes: the date is written, the audit row is there (15.1s)
  ✓  5 [admin] › e2e/collections-publish.spec.ts:125:1 › 5. staff without the curator role cannot open the screen; the curator unpublishes with a reason (13.3s)

  5 passed (1.4m)
```

`pnpm --filter @tonightly/admin typecheck` (exit 0)
```
$ tsc --noEmit
```

`pnpm --filter @tonightly/admin lint` (exit 0)
```
$ eslint .
```

`pnpm --filter @tonightly/admin test`
```
$ vitest run --project unit

 RUN  v5.1.2 /home/ubuntu/Work/state/wt/pladmin-fix3-a1/apps/admin


 Test Files  2 passed (2)
      Tests  21 passed (21)
   Start at  22:29:35
   Duration  1.15s (transform 48%, import 42%, tests 10%, worker 1%)
```

`pnpm --filter @tonightly/admin test:db` (after `supabase db reset` of the throwaway stack)
```
$ vitest run --project db

 RUN  v5.1.2 /home/ubuntu/Work/state/wt/pladmin-fix3-a1/apps/admin


 Test Files  4 passed (4)
      Tests  99 passed (99)
   Start at  22:30:42
   Duration  8.86s (tests 77%, import 21%, transform 1%, worker 1%)
```

`pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts` (same clean database)
```
 RUN  v5.1.2 /home/ubuntu/Work/state/wt/pladmin-fix3-a1/apps/admin


 Test Files  5 passed (5)
      Tests  78 passed (78)
   Start at  22:30:52
   Duration  10.55s (tests 67%, import 28%, transform 4%, worker 1%)
```

### Red runs before the reset (state left by the browser runs)
The first database runs were made on the database the browser suites had just used:
- `test:db`: 1 failed, 98 passed. `test/db/rights.test.ts:92`: `private.admin_collection_add(uuid,uuid,uuid,text[]): expected true to be false`. The collections SQL was loaded by then, and this test does not list its actions as callable by the service key.
- collections vitest: 19 failed, 59 passed, with "this collection is already started" in the errors shown (the e2e leaves "New this month" started).
Both pass in full on a clean database (above).

## Self-check against the brief
- Each blocker and major has a fix and a test or quote: yes, the table. No blockers.
- No file outside the list changed: only this hand-over (`git status` was clean before writing it).
- Hand-over says `Status: finished` and is committed (server: commit, never push).

## Known limits
- Browser suites ran on a fresh throwaway database (no Nairobi import), not the shared one.
- The browser suites were not repeated after the database reset; the code was the same for all runs.

## What is left or risky
- For the integrator: `apps/admin/test/db/rights.test.ts` (outside this part's files) will fail once `src/collections/sql/b21_02_collections.sql` is in the database before it runs, for example when it becomes a migration. The test's list of service-callable actions needs the collection actions.
- `test:db` and the collections database tests need a database the browser suites have not used.
- Minors still open, no line of theirs changed here: r2 4 (ops pause and owner handover refused as opt-out), 5 (opt-out after publish stays featured), 6 (screen preview has no opt-out flag), 7 (fixture phone `+254700000000`); c2's raw url/domain matching and its test name.
- Shared admin files (src/components, src/server, src/lib): no lines needed.

## Founder said
nothing
