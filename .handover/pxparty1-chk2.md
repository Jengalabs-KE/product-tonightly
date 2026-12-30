# pxparty1-chk2: check of the repair, round 2 of 2

Status: finished
Ran as: opus, effort high. On the branch this session was assigned. Report only: no product file changed.

**Result:** may `2f34a690c` land: **no**, not before one sentence is changed. 0 blockers, 1 major, 2 minors. The report is `.review/pxparty1-r2.md`.

- **The major:** at a call-off the host can read "there is nobody for you to tell" while a guest who was let in, and then told no, has had no word of either. One sentence, or one more notice, closes it.
- No address and no answer reached anybody who should not have it.
- Majors 1 and 2 and minors 3 to 6 of round 1 are closed.

## What changed

Two files: this one and `.review/pxparty1-r2.md`.

## Tests run

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 195 passed (195)` · `Tests 3122 passed \| 2 skipped (3124)` |
| API, parties and guests/called-off; fresh database | `Test Files 6 passed (6)` · `Tests 84 passed (84)` |
| API, the six plan-close files; a second fresh database | `Test Files 6 passed (6)` · `Tests 129 passed (129)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 163 passed (163)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| New tests on the old source: phone, API, notices | `20 failed \| 20 passed (40)` · `6 failed \| 9 passed (15)` · `6 failed \| 25 passed (31)` |
| Rules broken on purpose | 11 of 11 red |

The six plan files first ran on a shared database by my mistake and had one red. Alone they passed.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The databases are stopped.

## Known limits

- Not tried: a real phone, a real push, a screen reader, the website in a browser, the data export.
- The probes of this check are not in the repository.

## What is left

The major, then the open rows. Parties stay switched off.
