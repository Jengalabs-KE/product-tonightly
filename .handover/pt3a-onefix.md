# pt3a-onefix

Status: finished
Model and effort: as the brief set them (effort medium); the model is named in the session's chat report, not in git.
Base: `claude/pt3a-last-test-fixes-r9qed5` at ede730cde, with `main` at 6db548251 merged in. No conflicts. `main` had not moved at the end.

## In short

The one major of the last check is fixed. The guest tests are green on the merged tree. Two WhatsApp tests fail, and the same two fail on `main` alone, so they do not come from this work.

## What changed

- `apps/api/test/guests/my-data.test.ts`: after a guest deletes their data, their ID must be in `private.guest_deletion_list` and in no other table. Their name, words and token must be in no table at all, that list included. The list is not left out of any search. For a name the organiser added, the list is one more place where the ID is expected.
- The database step is now `supabase/migrations/20261224020600_pt3a_01_deletion_list.sql` (was `20261224005000`). Its content is the same. It is the last one on the merged tree.
- `infra/monitoring/README.md`: the file name of that step, one place. This is the only change outside the test file and the rename: the page would else name a file that is gone.

## Tests run, on the merged tree

Each database was built from all 144 steps, with the new number.

- `apps/api/test/guests` (all, `my-data.test.ts` in it): `Test Files  9 passed (9)`, `Tests  147 passed (147)`
- API modules, each with its own settings:
  - takes: `Tests  143 passed (143)`
  - ask: `Tests  118 passed (118)`
  - seen: `Tests  20 passed (20)`
  - whatsapp: `Tests  2 failed | 80 passed (82)`. On `main` alone: `Tests  2 failed | 80 passed (82)`, the same two with the same messages
  - whatsapp/test-offline: `Tests  20 passed | 9 skipped (29)`; again with a scratch database for the 9: `Tests  29 passed (29)`
  - freshness: `Tests  20 passed (20)`
  - editorial: `Tests  6 passed (6)`
  - advisory: `Tests  39 passed (39)`
  - consents: `Tests  31 passed (31)`
- `supabase/tests/pt3a_deletion_list_test.sql`: `Files=1, Tests=23`, `Result: PASS`
- Type check of `apps/api`: exit 0, no errors. Lint of the changed test file: clean.
- Does the test still catch a leak? In a throwaway database I made the list keep the guest's name too: `Tests  15 failed | 15 passed (30)`. So yes.

## Already on `main`, not from this work

- `src/modules/whatsapp/test/order-and-crash.test.ts`, "keeps the delivery and cost rows of what it sent": the spend of the day is 0, not 0.0248.
- `src/modules/whatsapp/test/webhook.test.ts`, "stores each event once, sealed": 2 jobs, not 1.
- I did not look for the cause.

## Done when

- Start from the named branch with `main` merged in: yes
- Only the major fixed, in that test file only: yes, plus the rename and the README line that names it
- Database step numbered 20261224020600: yes
- API guest and my-data tests: green
- All API module tests with their own settings: run. All green but the two that also fail on `main`
- Type checks: green

## Known limits

- `pnpm turbo` cannot start pnpm on this machine ("Exec format error"). The same build and type check ran through pnpm directly.
- Only the type check of `apps/api` ran. No other package's TypeScript changed.
- Not run: the rest of the API's tests, the other database tests, `infra/monitoring/test-backup.sh`. It finds the step by the name `pt3a_01`, which is the same.
- A database that already has the step under the old number would try to apply it again. `main` never had it.

## What is left

- Minors 2 to 5 of `.review/pt3a-lastchk.md` (on `claude/pt3a-lastchk-review-e8ulpn`), and round 1's minors 5 to 12.
- The two WhatsApp tests on `main`.
- By a person on the server: the backup key, the first deploy, the first backup, the cron lines ("For landing" in that report).
- `STATUS.md` is not changed here: the merge session updates it when this lands.
