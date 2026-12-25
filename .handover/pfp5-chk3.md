# pfp5-chk3: third and last check of the plan screens

Status: finished

Ran as: the model the brief names, effort high as the brief sets it. No helper sessions.

Reviewed: 51850e07db1fd5b3512e8f2a74bf25e06e5b759e. The report is `.review/pfp5-r3.md`.

## Result

**Hold it for the owner.** 0 blockers, 2 majors, 6 minors.

1. On an "I decide" plan, a refused yes to a new time is taken as saved, because the plan still holds the old yes. New in this round.
2. On a slow connection, an older time answer can replace a newer one without a word. It was there in round 2 and was missed.

One small fix for both was tried on a copy. All plan tests, types and lint pass with it, and no test had to change. It is written out in the report.

The layout commit 0bfbf5982 may land alone on main now. It was tried on main 4db071e55 and tested.

## What changed

Only `.review/pfp5-r3.md` and this file. No code.

## Tests run

| What | Count lines |
|---|---|
| App, the whole run, 6 parts | Test Files 178 passed (178), Tests 2740 passed, 2 skipped (2742) |
| Kit, the whole run | Test Files 30 passed (30), Tests 1401 passed (1401) |
| API: all plan contract tests | Test Files 31 passed (31), Tests 582 passed (582) |
| API: all guest tests, other plan and pitch tests | Test Files 26 passed (26), Tests 372 passed (372) |
| of which `guest-place` | Test Files 1 passed (1), Tests 41 passed (41) |
| Types: app, node config, kit, API. Lint: app, kit, API | no errors |
| Layout commit alone on main: kit sheets and titles | Test Files 10 passed (10), Tests 668 passed (668) |
| Layout commit alone on main: app sheets, tabs, plan screens | Test Files 7 passed (7), Tests 129 passed (129) |
| The fix for the majors, on a copy: plan folder | Test Files 19 passed (19), Tests 318 passed, 2 skipped (320) |

Rows with several parts are added up here. The lines as printed are in the report. Nothing in the whole run failed, so nothing was run again on main.

## Done when

- **1. The major, in all orders:** done. The five ways hold. Two other orders fail: the two majors.
- **2. The line in the page:** done, 24 drawings of the real pages. Nothing hidden, nothing under the phone's buttons.
- **3. The missing counts, the wait, the server change:** done. The counts are green. While it waits, the page does not say so (minor 1). The server change is safe for old phone builds and has no database step.
- **4. No test weakened, the whole run:** done.
- **Report written, no code changed:** done.

## Known limits

- The drawings and the slow connection were tried in a desktop browser with made-up data, not on a phone.
- Major 1 was tried on the tests' stand-in server. The real server's rule was read.
- The fix was tried but not reviewed by anyone else.
- The whole run was not repeated on main with the layout commit, as the brief allows one whole run only.
- `scripts/db-start.sh` stopped here too until its network was made by hand. The script was not changed.

## What is left

- The owner's word: take the small fix, with one test for each major, or land it as it is.
- The phone list in the report.
