# pxL2: the words of deleted accounts, the last check (round 5)

Reviewed commit: `027a7fe26`, against `bb6f59f97` and `origin/main` (`14a90f3ab`, already joined in; looked up again at the end).
Blockers: 0
Majors: 2 (both are on `main` too; only for bookings made before the step is put in)
Minors: 2
Tests: pass
Verdict: may it land: **yes**, with the two majors open as rows. The reasons are at the end.

The checker did not write the code. Made-up data only, on local throw-away databases. They are removed.

**The four majors of round 4 are closed, with every near form tried. For bookings made after the step nothing was found.**

## Findings

This repository is public. Open privacy faults stand here by page and severity only. The owner has the detail and a tried fix.

| No. | Severity | Page | What | On `main`? | A booking made after the step? |
| --- | --- | --- | --- | --- | --- |
| 1 | major | `/delete-account`, the line on booking records; booking records, a person who stays | In one rare kind of older booking the line is not so for one person, and another can lose something of their own later. | yes, the same | no |
| 2 | major | The same two places | The same in a second rare kind. It is close to a known limit of the hand-over, but it is not that limit: nothing says so and it is not counted. | yes, the same | no |
| 3 | minor | The same two places | The same in a third kind. By reading, the phone app and the web page can not bring it about. | yes, the same | no |
| 4 | minor | none, the step's time | The step can be much slower than the hand-over says once there are thousands of older bookings. See part 3. | - | - |

- Findings 1 and 2 are in what this change touches: the one-time look at older bookings.
- In no case tried is the new step worse than `main`, other than by the two rules the hand-over names itself. In most it is right where `main` is wrong.
- Against round 4's step, some cases of findings 2 and 3 are worse: they were counted there as "not on record", and now they are not.

**How likely, where only made-up demo venues were ever booked: very unlikely.** Findings 1 and 2 each need several rare things in a row on one older booking. No demo venue makes this happen by itself. Nobody has counted the bookings on the server, so "none" is not shown.

**Sentences of the hand-over that are not so for these kinds:** "The name is of who organised when it was last changed", and "The names that are theirs go". Also, the record can be silent and "not on record" is not said.

## 1. The four majors of round 4, through the API

The booking is made by the code of `main`. Then the step's own file is put in. Then the new code runs. Each case was run four times, with another of the four people deleted first each time, and all of them in the end. The same cases ran on `main` alone, to compare.

| Tried | Cases | Whose name is stored | What goes and what stays |
| --- | --- | --- | --- |
| Major 1: the desk settled it and no request was sent | 4 | right in all | right in all |
| Major 2: handed on and the next organiser was told | 6 | right in all | right in all |
| Major 3: tapped by another than who asked | 4 | right in all | right in all |
| Major 4: who asked is gone, and the organiser of that day told the venue | 6 | right in 4; "not on record" in 2 | right in 4; the known limit in 2 |
| Other near forms: somebody deleted before the step, the night over, a table of their own, everybody gone | 22 | right in 10; "not on record" or cleared by the step's own rule in 4; findings 1 to 3 in 8 | the same |

The line of `/delete-account` is so in every case that is right. In the known limit the name is counted (`bookings.names_left`), as the hand-over says. Notes went with their writer in every case, and no note of anybody else went.

## 2. Many accounts, my own generator and rules

Half of the bookings are from before the step. Accounts are deleted before and after it. A backup from before the step is put back in between with the repository's own deletion list. The step is put in twice on both databases.

| Run | Accounts | Older bookings with a name | Right person | Never sent and over | Not on record | Wrong person | Deleted again after the restore |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 570 | 236 | 200 | 34 | 0 | **0** | 85 |
| 2 | 570 | 220 | 180 | 39 | 1 | **0** | 68 |
| 3 | 570 | 237 | 206 | 29 | 2 | **0** | 81 |
| 4, many rare orders on purpose | 570 | 227 | 171 | 53 | 1 | 2 (finding 3) | 84 |
| 5, many rare orders on purpose | 570 | 236 | 176 | 49 | 3 | 7 (findings 1 and 3) | 93 |

(The rest, 2 in run 1 and 1 in run 5, are names whose account had gone before the step. They go the first night and are counted.)

| Looked at after every night | Runs 1 to 3 | Runs 4 and 5 |
| --- | --- | --- |
| A name of a deleted account that stays, other than in an open approval or by the known limit | 0 | 1 (finding 1) |
| A person who stays and loses something | 0 | 0 |
| A note lost, or left | 0 | 0 |
| A word of a deleted account in any other table | 0 | 0 |
| An account whose time had come and that is still there | 0 | 0 |
| The step the second time changed something | 0 | 0 |

- What others approved keeps words of a deleted account. That is the row that `docs/OPEN-ITEMS.md` has already. It is not new.
- To see that the generator finds faults: on `main` alone (315 accounts) 6 people lost a name and 13 names stayed. With round 4's step (480 accounts) 9 names were lost.
- Runs 4 and 5 make rare orders often. 9 of 463 is not a share to expect.

## 3. The step

| Put in on | Result |
| --- | --- |
| An empty database of `main`, twice | the shape is the same as a fresh build, 0 lines differ |
| A database that has it already, again | 0 lines differ |
| A database with round 4's step | 0 lines differ |
| 100,000 older bookings, 300,000 accounts | all 100,000 have a person stored; the second time 0.2 to 0.3 seconds; the first time is below |

**Its time depends on what the bookings are.** The hand-over says 7.7 seconds for 100,000. On mine, of which two in three were handed on and told:

| Older bookings | "You organise now" notices | This step | Round 4's step | This step with the remedy |
| --- | --- | --- | --- | --- |
| 1,000 | 668 | 0.6 s | | |
| 5,000 | 3,334 | **14.6 s** | 0.7 s | **0.7 s** |
| 100,000 | 0 | 55 s | | |
| 100,000 | 1,000 | 80 s | | |
| 100,000 | 5,000 | 244 s | 17 s | |
| 100,000 | 66,668 | stopped by me after 165 s, not done | | **10.8 s** |

- Why: the step adds its columns and reads them at once. The database has no statistics on them yet, expects 2 bookings, and compares every notice and every plan that is over with every booking. So five times the bookings take 25 times as long.
- The remedy is one line in the step, before the older bookings are read: `analyze public.bookings;`. Tried in a copy of the step.
- For some hundreds of bookings, as a demo has, it is under a second either way.
- With the remedy, on the 100,000: no other value of a booking changed, and the second time changed nothing.

## 4. Tests

Tests: pass

| What | With the change | Without it (round 4's step) |
| --- | --- | --- |
| All SQL tests, a copy of the database for each part | `files 85 ok 6262 not_ok 0 err 0` | |
| The three SQL files of pxL2 | 86, 50 and 33 ok | `files 3 ok 153 not_ok 16`; all 16 in `pxl2_older_names_test.sql` |
| `pxl2-deleted-accounts.test.ts` at 21:30 | `Tests  29 passed (29)` | `Tests  7 failed \| 22 passed (29)`: 6 single cases and the many accounts |
| The same file at 09:00 | `Tests  29 passed (29)` | |
| The same file at 20:00 | `Tests  29 passed (29)` | |
| The same file at 02:00 | `Tests  29 passed (29)` | |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` | |
| `concurrency-check.sh` | `All concurrency checks passed.` | |

For the hours, the clock of the database and that of the app were both moved. All hours are Nairobi time. The test counts of the hand-over are the same as these. Its time for the step is not.

Not checked:
- The server's own database: how many older bookings there are, and of which kind.
- The other API tests, and WhatsApp, web, website, phone and console tests. Types and lint. No code of the API changed in this round.
- The night after the step on the large database. Its code did not change since round 4, which timed it.
- The full restore script; only its deletion list was used.

## Verdict

May it land: **yes**.

- It closes what round 4 found, and nothing tried is worse than `main` beyond the two rules it names.
- What is left can only be on bookings made before the step. Each day it waits, more of those can be made. After it, every new booking stores its person at once.
- Finding 1 has a small tried fix. **Best is to put it in the step before it is put in on the server.** The step works out each booking once: an answer it has stored is not looked at again.
- If real people have booked on the server already, have the owner look at finding 2 first.

## Ready rows

| Where | What | When |
| --- | --- | --- |
| `/delete-account` and booking records | pxL2 check r5, finding 1 (main too). Older bookings only. The owner has the detail and a tried fix. | major, best before the step is put in on the server |
| `/delete-account` and booking records | pxL2 check r5, finding 2 (main too). Older bookings only. The owner has the detail. It can be counted, not worked out. | major, before real people use it |
| `/delete-account` and booking records | pxL2 check r5, finding 3 (main too). Older bookings only, and not from the apps. The owner has the detail. | minor |
| `supabase/migrations/20261224091000_pxl2_01_approvals_of_deleted_accounts.sql` | The step is slow from some thousands of older bookings. Add `analyze public.bookings;` before it reads them. | minor, with finding 1 |
