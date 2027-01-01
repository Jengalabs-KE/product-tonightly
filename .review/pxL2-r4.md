# pxL2: the words of deleted accounts, check round 4 of 4

Reviewed commit: `bb6f59f97`, against `b226b6a02` and `origin/main` (`14a90f3ab`, already joined in; looked up again at the end).
Blockers: 0
Majors: 4 (two are new, two are on `main` too; all only for bookings made before the step is put in)
Minors: 1
Tests: pass
Verdict: may it land: **no**, not before findings 1 to 4 are mended, or it is shown that no older booking of these kinds exists.

The checker did not write the code. Made-up data only, on local throw-away databases. They are removed.

**For bookings made after the step nothing was found.** The three majors of round 3 are closed as they were reported. What is left is again on older bookings.

## Findings

This repository is public. Open privacy faults stand here by page and severity only. The owner has the trigger, the place in the code and a tried fix.

| No. | Severity | Page | What | A booking made after the step? |
| --- | --- | --- | --- | --- |
| 1 | major, new | Booking records, a person who stays | In one kind of older booking they lose something of their own, and only a backup brings it back. On `main` this does not happen. | no |
| 2 | major, new | `/delete-account`, the line on booking records | In one kind of older booking the line is not so while somebody else of that plan stays. On `main` it is so there. | no |
| 3 | major, main too | `/delete-account`, the line on booking records; booking records, a person who stays | In a second kind the line is not so for one person, and another can lose something of their own later. | no |
| 4 | major, main too | `/delete-account`, the line on booking records | In a third kind the line is not so while somebody else of that plan stays. It is not the known limit of the hand-over. | no |
| 5 | minor | none, a test | Four cases of `pxl2-deleted-accounts.test.ts` fail when the file runs between 19:00 and 10:00 Nairobi time. They move the app's clock and not the database's. In the day all pass. The code is right. | - |

Each of 1 to 4 was repeated through the API: the booking made by the code of `main`, then the step's own file, then the new code. The same was done on `main` alone, to compare.

The hand-over's sentence "The names that are theirs go, and no other" is not so for these kinds. Two more sentences there are not so either; the owner has them.

How likely: today the booking agent and the desk work at made-up demo venues only. So there may be few such bookings, or none. Nobody has shown it.

## A tried fix

One small addition to `private.name_older_bookings`: it also reads three things that are on record already. Tried in a copy, not in this branch.

- All cases of findings 1 to 4 came out right.
- The many accounts, with the same seeds: nobody who stays lost anything at the step. Five names stayed, all of the kind the hand-over names as a known limit. One other sighting later on was not traced.
- The three SQL files: `ok=147 not_ok=1`. The one is check 27 of `pxl2_older_names_test.sql`. It expects another answer than the addition gives. Whoever builds it must decide which is right.

## 1. The three majors of round 3, by their own triggers and near forms

| Tried | Result |
| --- | --- |
| Major 1 of round 3, its three forms | right in all |
| Major 2 of round 3 | right |
| Major 3 of round 3, both kinds, and what the next organiser approves | right in all |
| Six near forms with a hand-over, a new first name, a table of their own, or a request that waited for the morning | right in all |
| Other near forms | findings 1 to 4, and the known limit |
| After the step: four more forms | right in all |

## 2. The one-time look at older bookings

| Rule | Is the person right? |
| --- | --- |
| 1. Not gone out, no hand-over waiting: who organises now | yes |
| 2. The last who told the venue | yes |
| 3. Who the agent sent it for | yes in every case tried. By reading alone there is one doubt; the demo venues can not make it, so it was not run. The owner has it |
| 4. Else who asked | not always: findings 1 to 4 |
| 5. Not on record, and what the step clears itself | not always: findings 1 to 4. One more kind is really not on record; that is the known limit of the hand-over, and it is on `main` too |

- Two rules fit: the order picks the right person, but for the findings.
- The person is gone already: the name goes the first night and is counted.
- The step again, after new bookings were made: no booking changed.

## 3. Many accounts in every order

My own generator and my own rules, four runs beside each other. People change their first name, type another name, leave (also in the night), tell the venue, take the other time, and ask the desk. Half of the bookings are from before the step. A backup from before the step is put back in between, and the step is put in again.

`accounts 432, deleted 295, asked 63, asked before the step 97, own table 44, sent 152, bookings from before the step 246 (123 on each of the two databases), older names looked at 192, changed their name 239, typed another name 34, left 220, left in the night 19, told the venue 41, took the other time 22, table used 64, refused 15, settled by the desk 26, kept their account 25, deleted again after the restore 90, never sent and over: name gone at the step 5`

| Looked at, after every run of the job and every night | After the step | From before the step |
| --- | --- | --- |
| Something of a deleted account that stays on a booking | 0 | 3 (findings 2 to 4, or the known limit) |
| A person who stays loses something | 0 | 22 (findings 1 and 3) |
| The step names another person | 0 | 2 (findings 1 to 4) |
| A word of a deleted account in any other table, history or log | 0 | 0 |
| A note lost, or left | 0 | 0 |
| An account whose time had come and that is still there | 0 | 0 |

The generator makes rare orders of events often. So 22 is not a share to expect.

The branch's own run: `accounts 408, deleted 280, worked out by the step 126, never sent and over 8, deleted again after the restore 107, plans called off 30`, no fault. It has none of the kinds in findings 1 to 4.

## 4. The step

- Twice on an empty database: the shape is the same. On an empty database of `main`, twice: the shape is the same as a fresh build. Over the version of round 3: only the order of columns differs.
- On a full database of `main` (100,000 older bookings, 300,000 accounts): 9.5 seconds, the second time 0.2. The builder had 7.5 and 0.2 on another machine.
- What it changed there: the name on the 10,000 that were never sent and are over, as it says. No other value of any booking.
- The night after it with 300 accounts due: 28.0 seconds, all 300 gone; the next night 2.3. The same night on `main`, on the same machine: 33.0. So it is not slower than `main`. The builder had 16.8 and 1.3. In mine all three people of each plan went in one night.
- No name was left on the bookings of the 300. No booking of anybody else changed.
- Rights and owners against `main`: four new functions, all owned as the others, and only their owner may run them. No right is wider. Members read `bookings` by column, all but the three new ones.

## 5. Tests

Tests: pass

| What | With the change | Without it |
| --- | --- | --- |
| All SQL tests, a copy each | `Files=85 ok=6241 not_ok=0 err=0` | |
| `pxl2_older_names_test.sql` | 65 ok | round 3's deletion: 27 not ok, 12 ok, then it stops |
| `pxl2_names_on_bookings_test.sql` | 33 ok | round 3's deletion: 5 not ok, 28 ok |
| `pxl2_approvals_of_deleted_accounts_test.sql` | 50 ok | 50 ok; that part did not change in this round |
| API, `pxl2-deleted-accounts.test.ts`, single cases | `Tests  22 passed, 1 skipped (23)` | |
| API, the same file, many accounts | `Tests  1 passed, 22 skipped (23)` | |
| API, the same file, round 3's code and deletion | | `Tests  10 failed, 13 passed (23)`: 8 of the older bookings, the line, the many accounts |
| API, the line's rule, its first part taken out | | `Tests  1 failed, 3 passed, 19 skipped (23)` |
| API, the line's rule, its second part taken out | | `Tests  1 failed, 3 passed, 19 skipped (23)` |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` | not run |
| `concurrency-check.sh` | `All concurrency checks passed.` | not run |
| Types of the API | no errors | |
| My cases and my many accounts | they report, they do not fail: see parts 1 to 3 | |

- As it is committed, the API file gave `Tests  4 failed, 19 passed (23)` in the evening: finding 5. The API counts above are from a copy with one number in the test changed, so that it uses the real clock while the venue is open.
- A first run of the many accounts failed once. Two of my runs shared a counter file. Alone it passed twice.
- Four SQL files stopped early in a first run: my database lacked the list of steps. Run again with it, they are green.
- One new API case is green without the change, as the hand-over says.

Not checked:
- The server's own database: how many older bookings there are, and of which kind.
- The rest of the API tests, and WhatsApp, web, website, phone and console tests. Lint.
- The full restore script; only its deletion list was used.
- "Download my data" was read, not run.

## Ready rows

| Where | What | When |
| --- | --- | --- |
| booking records, a person who stays | pxL2 check r4, finding 1. The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account`, booking records | pxL2 check r4, finding 2. The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account` and booking records | pxL2 check r4, finding 3 (main too). The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account`, booking records | pxL2 check r4, finding 4 (main too). The owner has the detail and a tried fix. | major, before this lands |
| `pxl2-deleted-accounts.test.ts` | pxL2 check r4, finding 5. The test fails by the hour of the day. | minor |
