# pxblock-run

Status: finished

Commit tested: c21119746838b6c454737ccc9597d9302e23b6b9, still the tip of `oracle/pxblock-land`. It holds main c894e238b, which had not moved at the end of the run.
Ran on the model and effort the brief sets. No code was changed.

**Result:** every check that ran passed. One database-rules file is red with the usual command, and it is red on main in the same way. The cause is the runner, not the blocking work (see "The one red file").

## Counts

Each part with a database had its own, built from all 169 steps in order. Never more than four parts ran at a time, on four cores.

```
Database rules, usual command            Files=79, Tests=5942   Result: FAIL   (one file, below)
  that file, whole folder visible        Files=1, Tests=23      Result: PASS

API contract tests, part 1 of 3          Test Files  31 passed (31)   Tests  484 passed (484)
API contract tests, part 2 of 3          Test Files  30 passed (30)   Tests  438 passed (438)
API contract tests, part 3 of 3          Test Files  30 passed (30)   Tests  382 passed (382)
  together: all 91 files, 1304 tests

All other files in apps/api/test, 1/3    Test Files  29 passed (29)   Tests  434 passed (434)
All other files in apps/api/test, 2/3    Test Files  29 passed (29)   Tests  420 passed | 9 expected fail (429)
All other files in apps/api/test, 3/3    Test Files  29 passed (29)   Tests  446 passed (446)
  together: all 87 files (parties, guests, worker, privacy, scenarios, weekly, sign-in, integration, admin, the API's own)

API Takes                                Test Files  11 passed (11)   Tests  155 passed (155)
API Seen                                 Test Files  2 passed (2)     Tests  20 passed (20)
API Ask                                  Test Files  19 passed (19)   Tests  179 passed (179)
API consents                             Test Files  1 passed (1)     Tests  31 passed (31)
API editorial                            Test Files  1 passed (1)     Tests  6 passed (6)
API freshness                            Test Files  2 passed (2)     Tests  20 passed (20)
API advisory                             Test Files  3 passed (3)     Tests  39 passed (39)

API WhatsApp, with a database            Test Files  12 passed (12)   Tests  121 passed (121)
API WhatsApp, offline                    Test Files  5 passed | 1 skipped (6)   Tests  43 passed | 10 skipped (53)
  the skipped file, given a database     Test Files  1 passed (1)     Tests  10 passed (10)

services/whatsapp                        Test Files  30 passed (30)   Tests  910 passed (910)
services/notify, no database             Test Files  18 passed (18)   Tests  292 passed (292)
services/notify, with a database         Test Files  10 passed (10)   Tests  132 passed (132)
services/notify, its database rules      total 27 checks, 0 failed, 0 files with problems

Cost map (services/agents)               Test Files  2 passed (2)     Tests  61 passed (61)
tests/unit                               Test Files  19 passed (19)   Tests  172 passed (172)
```

The 9 "expected fail" are scenario tests that the repository itself marks as known gaps (`it.fails`).

## The one red file

`supabase/tests/pxterms_terms_records_test.sql`, first result, as it was:

```
psql: .../pxterms_terms_records_test.sql:58: error: .../supabase/migrations/20261224090000_pxterms_01_terms_records.sql: No such file or directory
Tests: 21 Failed: 0. Non-zero exit status: 3. Parse errors: No plan found in TAP output
Files=79, Tests=5942   Result: FAIL
```

- **Cause:** line 58 of the file reads a step from `../migrations`. The usual command shows its runner only `supabase/tests`, so the file stops there. 21 of its 23 checks run and pass; the last two do not run.
- **With the whole `supabase` folder visible**, on a new database built from all 169 steps: `Files=1, Tests=23, Result: PASS`.
- **How the repository runs it:** `supabase test db`, in `.github/workflows/check.yml` line 232 and in `supabase/README.md`. There is no package script for it.
- **On main (c894e238b) the usual command is red too**, with the same message: `Files=77, Tests=5902, Result: FAIL`. With the whole folder visible it is green there: `Files=1, Tests=23, Result: PASS`.
- The test file, its step and the CI file are the same on main and on this commit. It came with the terms records (1c0418a9e). Until it is repaired, a full CI run is red at this step, with or without the blocking work.

## Two first results that were a set-up gap

The shared packages (`geo`, `huddle-engine`, `fixtures`) had not been built yet in the new checkout. Because of that, the first run of tests/unit was `Test Files 1 failed | 18 passed (19), Tests 5 failed | 167 passed (172)` ("Failed to resolve entry for package @tonightly/huddle-engine"), and the first types run of `apps/api` said "Cannot find module" for two of them. After the build, both are clean. The counts above are from after the build.

## Web and phone: no run needed

`git diff --quiet 944551a24 c21119746 -- apps/web apps/mobile packages` finds no difference. Outside notes and documents, the join changes only `apps/api/src/modules/whatsapp` and `services/whatsapp`.

## Types and lint

Types: `apps/api`, `services/whatsapp` and `services/notify` clean. Lint: all three clean.

## Look 1: a block with the organiser, then JOIN or "I'm in" by WhatsApp

**Somebody who is not on the plan does not get in, and the answer names nobody.** The API's join looks for the block before it adds anyone (`apps/api/src/modules/plans/routes.ts`, `joinPlan`), and WhatsApp uses that same join. They read exactly what a wrong code gives: "That plan code didn't work. Check the link from your crew, or open the plan in the app." The organiser gets no message and no notice.

**Somebody already on the plan who blocked the organiser themself, and stayed,** can still answer. They are counted as in. The answer gives the plan and its time and names nobody; the organiser gets no notice about it. This is the rule the app has for such a member.

Tried with a throw-away test with made-up people, not committed: JOIN and the tap, a block made by either side, an open and a decided plan, two runs without a block (they get in), and the member who stayed.

```
Test Files  1 passed (1)   Tests  12 passed (12)
```

## Look 2: the three step numbers

20261224090200, 20261224090300 and 20261224090400 are free. On every branch of the remote, only the four branches of this same work have them (the build, its two repairs and the landing branch), with the same file names. Looked at again at the end.

## Done when

- All parts run on exactly this commit, counts in: yes.
- Web and phone shown unchanged: yes.
- The two answers: yes.
- Types and lint: yes, clean.
- Pushed, and no test runs any more: yes. The local database is stopped and the test checkouts are removed.

## Known limits

- The skipped file, the red file and the throw-away test were run after the main parts.
- No full CI run, no web or phone run.

## What is left

- For the orchestrator: the red file needs a small repair of its own (the file must not read outside `supabase/tests`, or the runner must see the whole folder). It is on main already and does not come from the blocking work.
