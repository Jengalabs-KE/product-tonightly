# pfp5-chk4: the one check of the last repair of the plan screens

Status: finished

Ran as: the model the brief names, effort high. No helper sessions.

Result: `.review/pfp5-r4.md`. No blockers, no majors, 3 minors. Verdict: yes, it may land.

## What changed

Only two files: the report and this hand-over. No code, no test, no other document.

## Tests run

On b20c0217f, which holds today's main 38d5ae279. Parts at the same time, each with its own temporary folder, and each API part with its own fresh database.

| What | Count lines |
|---|---|
| App: plan folder, `src/ui`, `onePersonStores`, `sheetRoom` | Test Files 10, 10 and 9 passed; Tests 217 passed, 124 passed, 123 passed and 2 skipped (125) |
| App: onboarding and place folders | Test Files 8, 8 and 8 passed; Tests 73, 66 and 127 passed |
| API: plan, pitch, vote, guest, crew and booking tests | Test Files 20, 21 and 21 passed; Tests 366, 308 and 344 passed |
| New tests on the old code | Tests 7 failed (7) |
| New tests with one half of the repair taken out, each half | Tests 2 failed, 5 passed (7), both times |
| The fix for the minors on a copy, plan folder | Test Files 8, 7 and 7 passed; Tests 187 passed, 77 passed, 103 passed and 2 skipped (105) |
| Types: app, its node config, API | no errors |
| Lint: what the branch touches in the app and the API | no errors |

## Done when

- **The report is pushed:** yes, with this commit.
- **No test runs any more:** yes. The local database and the private copies are gone too.

## Known limits

- "Still sending…" was not drawn on a small phone with the largest text.
- The cases were tried on the stand-in server, not on the real one.
- Nothing was tried on a phone.

## What is left

- The merge session lands the branch and puts the three rows of the report into `docs/OPEN-ITEMS.md`.
- Row 1 must be fixed before `I_DECIDE` is on in production. The fix is in the report: four lines, tried.
- The phone checks in `.review/pfp5-r3.md`.
