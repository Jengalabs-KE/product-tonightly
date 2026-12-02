Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Merged origin/main. The only open item in `.review/pladmin-c2.md` was major 1 (the queue keyboard e2e and the collections e2e were never run). I ran both on jenga-cloud against the local Supabase stack and the console on port 5186 (my own PID, stopped after). Both pass, no code change needed.
Files changed: `.handover/pladmin-fixe.md` only (no source file changed; `apps/admin/.env.local` is gitignored and holds only the public local demo key).

| Finding | Change | Test |
| --- | --- | --- |
| Major 1: queue keyboard e2e and collections-publish e2e never run | none needed; ran them | existing e2e, output below |
| Minor (c2) discovery url/domain opt-outs match as raw substrings | not touched (minor, goes to OPEN-ITEMS) | n/a |
| Low (c2) test name says "by name" but opts out by id | not touched (low) | n/a |

Tests run and result (raw lines, all through bin/heavy):
- `playwright test -c e2e/playwright.config.ts` (console e2e, F-11 keyboard flow + 60 items):
  ```
  Running 13 tests using 1 worker
    ✓   3 [admin] › e2e/specs/1-f11-admin-verification.spec.ts:47:1 › 3. approve, edit, merge and reject with a reason, from the keyboard (27.9s)
  60 items: 56 approved, 4 rejected; console time 37.4 s in all, median 581 ms, worst 1670 ms per item.
    ✓  13 [admin] › e2e/specs/2-clear-60.spec.ts:12:1 › 2-clear-60 a curator clears 60 queue items from the keyboard, well inside an hour (41.2s)
    13 passed (3.0m)
  ```
- `playwright test -c e2e/collections.config.ts` (collections-publish.spec.ts):
  ```
  Running 5 tests using 1 worker
    ✓  1 ... 1. the founder loads the rules of the 12 collections (5.6s)
    ✓  2 ... 2. the curator starts the collection; unchecked and stale venues are refused with their reason (10.1s)
    ✓  3 ... 3. a checked venue goes in only with every by-hand rule ticked; below the minimum, Publish stays off (18.3s)
    ✓  4 ... 4. at five venues the curator publishes: the date is written, the audit row is there (8.6s)
    ✓  5 ... 5. staff without the curator role cannot open the screen; the curator unpublishes with a reason (10.6s)
    5 passed (56.8s)
  ```
- `pnpm test` (admin unit): `Test Files 2 passed (2)`, `Tests 21 passed (21)`.
- `pnpm exec vitest run -c test/collections/vitest.config.ts` on a private database built from all 48 migrations plus the collections SQL: `Test Files 5 passed (5)`, `Tests 78 passed (78)`.
- `pnpm typecheck` (`tsc --noEmit`): exit 0, no output. `pnpm lint` (`eslint .`): exit 0, no output.
- `pnpm test:db` (console's own db suite): FAIL, `Test Files 1 failed | 3 passed (4)`, `Tests 1 failed | 98 passed (99)`. The one failure is `test/db/rights.test.ts:92`: `private.admin_collection_add(uuid,uuid,uuid,text[]): expected true to be false`. Cause: that test expects the service role to run only the functions in the console's `adminActions` registry; the collections functions (granted to service_role by design) are not in it. It shows when the collections SQL is loaded in the database. The file is outside my list (`test/db/**`, the shared contract), so I did not change it. See What is left.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: the only open major was "e2e never run"; it is now run and the raw output is above (18 of 18 e2e tests pass). Round 2 major 2 and minor 3 were already fixed and checked in c2.
- No file outside the list changed: `git diff --stat origin/main` shows only `.handover/pladmin-fixe.md` from me (the merge brought in main's own files).
- Hand-over says Status: finished: yes. Not pushed (server rule: commit only).

Known limits:
- The e2e and the db suite share the local database. The collections e2e leaves a published "new-this-month" collection behind, which makes `collections.db.test.ts` fail with "this collection is already started" on the shared database until it is deleted. I deleted it (`delete from public.curated_collections where slug='new-this-month'`) before the db run. Run the db tests before the e2e, or add a teardown to `e2e/collections-setup.ts` (in my file list; I did not, to keep the change to blockers and majors).
- The shared database has not had the B26 discovery migration (`20261203121000_b26_01_discovery_live.sql`), so `queue-discovery.db.test.ts` cannot run there. I ran it on the private database; it passes (part of the 78). That private database is dropped.

What is left or risky:
- `apps/admin/test/db/rights.test.ts:92` needs the `admin_collection_*` functions allowed for service_role (add the collections action functions to the set built from `adminActions`, or union `collectionActions` from `src/collections/contract.ts`). Not my file; needs the owner of `test/db/`. Until then the console's `pnpm test:db` is red when the collections SQL is loaded.
- Open minors from c2 (discovery url/domain opt-outs as raw substrings; test name "by name") and minors 4 to 7 from round 2 stay in OPEN-ITEMS.md.
- A targeted check follows; it should see that major 1 is now met with pasted output.

## Founder said
nothing
