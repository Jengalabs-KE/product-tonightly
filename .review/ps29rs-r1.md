# Review: ps29rs, round 1

Reviewer: a fresh session (opus, effort high). It did not write this code.
Fix diff reviewed: `git diff 38459cf7...oracle/ps29rs` (oracle/ps29rs at 35d37219).

Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [minor] apps/admin/test/db/rights.test.ts:107 The database test "the app roles can call no admin function; the service key can call only the actions" fails on `private.admin_goodfor_decide(uuid,uuid,text,text)`. The service key may run it, but the test's allowed list has no entry for it. The same goes for `admin_goodfor_list` and `admin_goodfor_sample`; those are the only three missing (checked by querying `pg_proc` directly). This was already broken before this work: the good-for migration (`20261208123000_pbp41b_01_good_for.sql`, commit d9c50c1) is in the merge base, and main's own copy of this test does not list these functions either. So the merge and the fix did not cause it, and main's copy of the test fails the same way. Suggested fix: add a `goodforFns` set (`admin_goodfor_decide`, `admin_goodfor_list`, `admin_goodfor_sample`) next to `trendingFns`, with a one-line comment, and include it in the `f.service` check and the "must exist" loop. Make the change on main (or here in a follow-up) so the test passes on both.
Tests: fail
Verdict: minors only

## Round 1 entry checks (was round 1 earned?)

- The build brief had a "Done when" with a test per case: yes (four items, each with its test; copied under Context in the review brief).
- The builder ran the tests the diff touches, plus typecheck and lint of the changed package, and pasted the output: yes. It ran typecheck and eslint and pasted the results. For the database test it pasted `ECONNREFUSED 127.0.0.1:54422` and said plainly that the test did not run.
- The builder's self-check against the brief, with its known limits: yes. It names the db test not run and the turbo exec-format error.

## What was checked

1. The change does what the goal says and nothing more. It removes exactly the three marker lines (`<<<<<<< HEAD`, `=======`, `>>>>>>> origin/main`) and adds a hand-over. No values changed. Both sides are kept: five `editorial.*` inputs (HEAD) and two `handCheck.*` inputs (origin/main).
2. Inputs against the schemas:
   - Each of the 32 names in `adminActions` (25 base, 2 `handCheck.*`, 5 `editorial.*` from the spread) has exactly one input. The type is `Record<AdminActionName, …>`, so typecheck would fail on a missing or duplicate key.
   - `editorial.add` and `editorial.edit` use the reason "A reason for the test pick" (26 characters). That fits `pickReason`, 10 to 200 characters after cleaning.
   - `why` is "A reason for the test" (21 characters), which fits 3 to 500.
   - `month` "2099-01-01" fits `^\d{4}-(0[1-9]|1[0-2])-01$`.
   - `handCheck.draw` `{ cityId: uuid, size: 100 }` fits `size` 1 to 500.
   - `handCheck.record` has all four booleans and `itemId`.
   - So no role-gate case passes or fails only because its input is invalid.
3. Rules: no secrets, client data or hard-coded paths in the diff. No `main` change. The hand-over names no AI vendor in commit text.
4. The base merge 38459cf7:
   - `git grep -nE "^(<<<<<<< |>>>>>>> )" oracle/ps29rs` prints nothing.
   - `git show --cc 38459cf7` has a single combined hunk, the one in `rights.test.ts`.
   - Only three files changed on both sides of the merge:
     - `apps/admin/src/contract/admin.ts`: both kept. The editorial import and spread, and the two `handCheck.*` actions.
     - `apps/admin/test/db/rights.test.ts`: the hunk fixed here.
     - `supabase/tests/001_coverage_test.sql`: both kept. The `editorial_picks` anon-readable row, and `is_going_out` in the helper list.
   - No other hunk was resolved badly.
   - In the database, all five `admin_editorial_*` and both `admin_hand_check_*` functions exist and are callable by the service key only, matching `adminActions`.

## Tests run (in this session)

- `pnpm install --frozen-lockfile`: packages installed. It exits 1 on `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), the same as the builder saw. The checks below ran fine.
- `pnpm --filter @tonightly/admin run typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/admin exec eslint test/db/rights.test.ts`: pass, no output.
- `timeout 900 pnpm --filter @tonightly/admin exec vitest run --project db test/db/rights.test.ts` (local database on 127.0.0.1:54422, started with `dockerd`, the network created by hand, then `pnpm db:start`): `Tests 1 failed | 37 passed (38)`.
  - All 32 role-gate cases pass, including the seven under review (`editorial.add`, `.edit`, `.remove`, `.publish`, `.unpublish`, `handCheck.draw`, `handCheck.record`).
  - The one failure is finding 1, which was already broken before this work.
