# Review: plg3i, targeted check 2 (after round 2)

Reviewer: a fresh session (opus, effort high) that did not write this code and did not do rounds 1 or 2.
Checked: only the fix `git diff ec1d0ff3 69baf0c2` on `oracle/plg3i`, with `.review/plg3i-r2.md` and `.handover/plg3i-fix2.md`.

Check: 2
Fixed: 1
Still open: 0
Tests: pass

## What the fix changed

Two lines in `apps/api/test/guests/guest-routes.test.ts` (99 and 105): `tableAt(plan.id, "1 hour")` for the "not in"
and "not approved" guests, after `decide()` and before the tap. Plus the hand-over `.handover/plg3i-fix2.md`.
No product code, no other test file, no migration and no workflow changed (`git diff --stat ec1d0ff3 69baf0c2` lists
only those two files). Fix commits are authored as Jenga Labs; no AI tool or vendor named.

## Finding 1 (major, database tests not run): fixed

I built my own stand-in database and ran every file myself. All 15 pass, and every count agrees with the fix hand-over.

Database: local Postgres 16.15, PostGIS 3.4.2 (apt), pgvector 0.8.0 built from source, stand-in `auth` (users, uid,
role, jwt), `storage` (buckets and objects, RLS on), `realtime` (messages, topic, send that does nothing) and `vault`
(secrets, decrypted_secrets, create_secret) schemas, roles anon, authenticated, service_role, supabase_admin; then all
61 files in `supabase/migrations` applied in order, none failed. Set-up kept outside the repo. Run in `apps/api` as
`TEST_DATABASE_URL=<my own url> TEST_DB_REUSE=1 timeout 900 npx vitest run <file>`, one file at a time, at 69baf0c.

| File | My result | Hand-over says |
|---|---|---|
| test/guests/guest-routes.test.ts | Tests 16 passed (16) | 16 passed (16) |
| test/night-window.test.ts | Tests 7 passed (7) | 7 passed (7) |
| test/contract/plans-happened.test.ts | Tests 17 passed (17) | 17 passed (17) |
| test/contract/bookings-self.test.ts | Tests 23 passed (23) | 23 passed (23) |
| test/contract/bookings-self-checkin.test.ts | Tests 20 passed (20) | 20 passed (20) |
| test/contract/wiring2.test.ts | Tests 19 passed (19) | 19 passed (19) |
| test/contract/night-homesafe.test.ts | Tests 7 passed (7) | 7 passed (7) |
| test/contract/plans-lifecycle.test.ts | Tests 22 passed (22) | 22 passed (22) |
| test/scenarios/shipped-app.test.ts | Tests 2 passed, 1 expected fail (3) | same |
| test/scenarios/sc-01.test.ts | Tests 4 passed, 2 expected fail (6) | same |
| test/scenarios/sc-04.test.ts | Tests 4 passed, 1 expected fail (5) | same |
| test/scenarios/sc-05.test.ts | Tests 3 passed, 2 expected fail (5) | same |
| test/scenarios/sc-06.test.ts | Tests 2 passed, 1 expected fail (3) | same |
| test/scenarios/sc-19.test.ts | Tests 2 passed, 2 expected fail (4) | same |
| test/scenarios/shapes-bc.test.ts | Tests 12 passed, 4 expected fail (16) | same |

Each line is `Test Files 1 passed (1)`. The guard cases now shown by a run: "is refused before the night opens, and
changes neither plan, booking nor timer" (3 days and 2 h 5 min ahead: 409, snapshot unchanged) and "is open from 2
hours before the table time" both pass.

Expected fails: this task added none and hid none. Against the merge base with `main` (801de84d), the count of
`.fails` markers is unchanged in sc-01, sc-04, sc-05, sc-06, sc-19 and shapes-bc (these files are not touched by the
task). In `shipped-app.test.ts` the task turned two `it.fails` ("We're here moves the plan to happened", "the check-in
writes a visits row") into plain `it`, and both pass. That is the task closing two known gaps, not hiding one. The fix
itself touched no scenario file.

## Finding 2 (minor, "not in" and "not approved" passed for the wrong reason): fixed

Throwaway local edits to `apps/api/src/modules/guests/routes.ts:331`, never committed, tree restored with
`git checkout HEAD` and clean afterwards:

- Whole in/approved check removed, test file at 69baf0c: `Tests 1 failed | 15 passed (16)`, the "not in" case fails at
  `guest-routes.test.ts:100` with "expected 409 conflict, but the call succeeded".
- Only the approval half removed (state check kept), test file at 69baf0c: `Tests 1 failed | 15 passed (16)`, the "not
  approved" case fails at `guest-routes.test.ts:106`, same message.
- Contrast: whole check removed, test file at ec1d0ff3 (before the fix): `Tests 16 passed (16)`. So round 2 was right:
  before the fix the night guard hid the missing check; after it, each case catches its own rule.

Restored tree: `Tests 16 passed (16)`.

## Did the fix change anything else?

No. Only the two lines above and the fix hand-over.

## Still open

Nothing new. Round 2's minor 3 and low 4 were not in scope for this check and were not re-reviewed.

## Tests not run

None of the listed files was skipped. Not run, by the brief's rule: the full suite, lint, typecheck, GitHub Actions.
Limit: the database is a stand-in, not Supabase; realtime broadcast and storage behaviour are not exercised.
