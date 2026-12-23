Round: 1
Blockers: 0
Majors: 0
Minors: 4 (1 from this branch, 3 already on main)
Tests: pass (every test suite on the merge). One lint check, `services/ingest`, still fails on the merge, and it fails the same way on `main`.
Verdict: ready to land. All four named checks fail on `main` and pass on the merge, each for a true reason. No check was weakened, skipped or narrowed.

## The four named checks

| Check | On `main` | On the merge | Is the reason true? |
|---|---|---|---|
| `apps/api/test/contract/approvals-standing.test.ts`, "a table time outside the window asks the organiser" | Fails when run at 05:30 UTC, passes at 12:00 | 15 of 15 at 04:35, 05:30, 06:25 and 12:00 UTC | Yes. The table is always at 16:30 UTC tomorrow, but the window was counted from the clock, so between 04:30 and 06:30 UTC it covered the table. It is now counted from the table's own time. The check itself is the same. |
| `apps/api/src/modules/ask/test/level1.test.ts`, "with every free host at its limit" | 1 failed, 13 passed: no host was called | 14 of 14 | Yes. The rules now read "pizza in Kileleshwa" alone. The new Ask has words the rules do not know, so all three hosts are called, all refuse, and the rules answer. Every expected result is the same. |
| `tests/unit/visible-name.test.ts` | 1 failed, 4 passed | 5 of 5 | Yes. The test file is not touched and its list of allowed names did not grow. Six names in the code changed. See finding 1. |
| Type check of `tests` | 5 errors | Clean | Yes. The errors came from settings that lose their type when mobile code is read too. The fix adds types only: no cast, no ignore line, and nothing taken out of the check. The added `@tonightly/geo` makes its build run first, and the lockfile matches (a frozen install works). |

The clock test used a temporary set-up file that moved the test's clock. It was removed afterwards.

## Minor from this branch

1. [minor, read from the code] `apps/mobile/src/features/onboarding/phonePlans.ts:9`, `apps/mobile/src/shell/prefs.ts:11`, `apps/web/src/consumer/kept/keptList.ts:5`, `apps/web/app/(guest)/_lib/linkPlans.ts:8`, `apps/web/src/consumer/session/AgeAsk.tsx:16`. **Anything saved under the old names is lost to the person, and stays on the device.**
   - The hand-over says the old data is no longer read. It does not say that signing out no longer clears it either. Old plan titles, and the codes of plan links opened, would stay in that browser or phone.
   - The rename was a choice, not an accident. `visible-name.test.ts` also has a list for saved names, with the note "Renaming one would lose what a person has saved". Using that list would have changed nothing for people.
   - **Why it is minor:** the plans kept without an account landed on `main` on 23 Dec 2026. The last move of staging that `STATUS.md` records is 9 Dec, so nobody outside the team should have such data. I could not check the server.
   - **Smallest fix:** none if no build from 23 Dec has gone out. If one has, delete or move the old names once when the app opens.

## Minors already on main

2. [minor] `services/ingest/tests/test_wikiviews_db.py:193`. **The `ingest` lint fails for a real reason.** The line has 122 characters and the limit is 120. The hand-over puts this failure down to Docker not building. Docker does not build here either, but the same lint tool at the pinned version, run without Docker, finds this one error on `main` and on the merge. The `warehouse` lint is clean when run the same way. Until the line is split, the full lint on `main` stays red. Smallest fix: split the line.

3. [minor] **Two test files can fail when the machine is busy.**
   - `apps/web/src/consumer/test/age-declared.test.tsx:116`, "Create account: the tick is on the account by the time the name is saved". With the machine kept busy it failed in 3 of 8 runs on `main`, and in 1 of 8 on the merge. It is very likely the web failure the hand-over could not name.
   - `apps/mobile/src/features/night/__tests__/album.test.tsx`. It failed in 2 of 20 runs on the merge, a different test each time, both while other heavy work was running. It did not fail in 22 runs on `main`. The album's code and its test are the same on both, so I put it down to load, but I did not see it fail on `main`.
   - Smallest fix: wait for the saved answer in the first, and allow longer waits in the second.

4. [minor, also in the hand-over] `apps/api/src/modules/ask/vitest.config.ts`. The Ask module's 14 test files (117 tests), `level1` among them, are not part of `pnpm turbo run test`. If `level1` breaks again, a normal run will not show it. Smallest fix: add a second test step to the API's `test` script.

## What was reviewed

The build branch `pxmainred-fix-bhym58` at `b2fa3bf`, on a local merge with `origin/main` at `11a3e8c`. No conflict, and the merge was not pushed. `main` had not moved when I last looked during the review.

## What was checked and holds

- **No check weakened:** no skip, no ignore line, no removed or looser expectation in any changed test.
- **The renamed names match everywhere:** no reader, writer or test still uses one of the six old names. Sign-out clears the new ones.
- **The tester-code lock** (`apps/api/src/modules/auth/testers.ts:41`) is used in one place only, so the new name still lets one try through at a time.
- **The model settings:** the two changed files in `services/agents` differ only in types. The code that runs is the same.

## Tests

On the merge:

- api, whole suite in three parts, each on its own fresh database: `Tests  541 passed | 1 expected fail (542)`, `Tests  541 passed | 9 expected fail (550)`, `Tests  655 passed (655)`; 138 files, all passed
- api, Ask module: `Test Files  14 passed (14)` `Tests  117 passed (117)`
- web: `Test Files  147 passed (147)` `Tests  2254 passed (2254)`; first screens: `63 measured, 0 over 300.0 KB`
- mobile, first run: `Tests  1 failed | 1995 passed | 2 skipped (1998)` (finding 3); second run: `Test Files  125 passed (125)` `Tests  1996 passed | 2 skipped (1998)`; `main` gives the same count as the second run
- mobile against the real API: `Test Files  2 passed (2)` `Tests  5 passed (5)`
- agents: `Test Files  48 passed (48)` `Tests  2202 passed (2202)`
- tests: `Test Files  26 passed (26)` `Tests  394 passed | 4 expected fail | 48 todo (446)`
- the other JavaScript packages (admin, analytics, contracts, core, fixtures, geo, huddle-engine, notify, payments, ranking, site, tokens, trust, ui-native, ui-web, whatsapp-gateway): all passed, `Tasks:    18 successful, 18 total`
- `turbo run typecheck lint --continue`: `Tasks:    48 successful, 50 total`. Every type check passes. The two failures are the `ingest` and `warehouse` lints, whose Docker image does not build here.
- ingest, run without Docker, on a fresh database: `1129 passed`; the same on `main`
- warehouse, run without Docker: `49 passed, 15 deselected`. The 15 need its own database build and were not run.

Not run: the browser and phone journeys (`journey`, `e2e`), and the database's own tests in `supabase/tests`. This branch changes no page layout and no migration.
