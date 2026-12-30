# pxparty1-chk3: short check of the one extra repair

Status: finished
Ran as: opus, effort high (as the brief sets it).

Reviewed `d7a7ee7c3` against `2f34a690c` and `origin/main` (`d9959bbac`). **May it land: yes.** 0 blockers, 0 majors, 3 minors, none of them new with this change. Parties stay switched off. The report is `.review/pxparty1-r3.md`.

## What changed

Only two files: this one and the report. No code was changed.

- Major 1 and minors 1 and 2 of round 2 are closed. The major was tried by its own trigger, with a check that is red on the old source.
- Nothing that was right before is broken, and no address reached anybody who may not see it.

## Tests run

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 1 failed \| 194 passed (195)` · `Tests 1 failed \| 3125 passed \| 2 skipped (3128)` |
| The one red file (search, not touched by this change), alone, three times with the change and three times without | `Tests 7 passed (7)`, six times |
| API: parties, guests/called-off | `Test Files 6 passed (6)` · `Tests 88 passed (88)` |
| API: the six plan files | `Test Files 6 passed (6)` · `Tests 129 passed (129)` |
| services/notify, database tests | `Test Files 11 passed (11)` · `Tests 173 passed (173)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 325 passed (325)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| New tests with the old source: API; notices on real tables; notice rules; phone | `3 failed \| 16 passed (19)`; `9 failed \| 32 passed (41)`; `1 failed \| 23 passed (24)`; `5 failed \| 39 passed (44)` |
| My own check: this commit; the old source | `6 passed (6)`; `5 failed \| 1 passed (6)` |
| Rules broken on purpose | 8 of 8 red |
| Types and lint of the changed parts | clean |

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local databases are stopped and removed.

## Known limits

- The whole phone app was not run a second time after its one red.
- My own check was not added to the repository. The report says what it tried.
- Not tried: a real phone, a real push, a screen reader, the web app, the rest of the API's tests.

## What is left

Four ready rows for `docs/OPEN-ITEMS.md` are at the end of the report, for whoever lands the work.
