# pxL2: the words of deleted accounts, check round 3 of 4

Reviewed commit: `b226b6a02`, against `a53253126` and `origin/main` (`14a90f3ab`, already joined in; looked up again at the end).
Blockers: 0
Majors: 3 (two are new, one is on `main` too; all only for bookings made before this step is put in)
Minors: 2
Tests: pass
Verdict: may it land: **no**, not before findings 1 to 3 are mended. One small addition to the step closed all three in a copy (see "A tried fix").

The checker did not write the code. Made-up data only, on local throw-away databases. They are removed.

For bookings made after the step nothing was found. The cases of round 2 are closed as they were reported. What is left is near forms of them, on older bookings.

## Findings

This repository is public. Open privacy faults stand here by page and severity only. The owner has the trigger, the place in the code and the fix.

1. [major, new] Booking records, a person who stays. In one kind of older booking they still lose something of their own, also on a table that is confirmed. Reproduced through the API in three forms, and met by the many accounts. On `main` these three do not happen. A fourth form is on `main` too.
2. [major, new] `/delete-account`, the line on booking records. In one kind of older booking something now stays for good that `main` takes away. Reproduced through the API. "It goes with the account of the other", in the hand-over, is not so there.
3. [major, main too, in a place this work changes] `/delete-account`, the line on booking records. Finding 2 of round 2 is not closed for two more kinds of older booking. Reproduced through the API here and on `main`. One of the two is a known limit in the hand-over; the other is not named. One of them can also reach what the next organiser approves.
4. [minor] The line "Your name is on this now" can stand above a request that holds an earlier first name of the same organiser. It is their own name, but no longer the one on their profile.
5. [minor] The step is changed in place. A database that already had its earlier version keeps the earlier deletion when the step is run again, and says nothing. No real database had it, as far as the branch shows. Build test databases afresh.

## A tried fix

Work out once, inside the step, whose name each older booking holds, from what is on record, and store it. Then the first name is hardly ever needed as a guide. Tried in a copy, not in this branch: all cases of part 1 came out right, and the many accounts met none of findings 1 to 3. The SQL tests were not run with it.

## 1. The two majors of round 2, by their own triggers and near forms

23 cases through the API, each on this commit and on `main`.

| Tried | Result |
| --- | --- |
| Three people with one first name, deleted in all 6 orders | right in all 6; the last one takes the name along |
| All three in one night; one waits while another goes | right |
| Only a member shares the name, and goes | right |
| C approves in between, three with one name | right |
| Other near forms of major 1 | findings 1 and 2 |
| Told the venue, left, deleted; then the one who asked | right |
| A table booked at the venue themselves; the plan is over; two hand-overs before the morning | right |
| Other near forms of major 2 | finding 3 |
| A booking from before the step in each of 25 states, B left and deletes: once with a name of their own, once with one that A shares (50) | right in all 50 |

## 2. Many accounts in every order

My own generator and my own rules: 504 made-up accounts in 168 plans, six runs of 84. Half of the plans had their bookings from before the step. In each run a backup was taken after round 2 and put back after round 4 with the repository's own deletion list. A recorder of its own noted whose name each booking really held.

`accounts 504, deleted 336, asked 100 and from before the step 93, sent 154, other time taken 40, booked themselves 36, withdrawn 34, desk 122, told the venue 53, left 192, deleted again after the restore 110, names left 40`

| Looked at, after every run of the job and every night | Result |
| --- | --- |
| A word of a deleted account in any table, history or log | only on older bookings (finding 3), in approvals still open, and in the older kind that has its row |
| A word cleared too early; a person who stays loses anything | 3 older bookings (finding 1, one of them the form that is on `main` too); else 0 |
| Notes, desk rows, approvals changed otherwise | 0 |
| An account whose time had come and that is still there | 0 |
| Whose name a booking made after the step holds | right in all |

The branch's own run gave 315 accounts, 220 deleted, 28 names left, no fault. It has none of the kinds in findings 1 to 3.

## 3. The step

- Twice on an empty database: the shape is the same. On a database of `main`, twice: the shape is the same as a fresh build.
- On a full database of `main` (100,000 bookings, 100,000 approvals, 100,000 desk requests): 0.35 seconds, the second time 0.13. No older value changed either time.
- Rights and owners against `main`: five new functions, all owned as the others. Three are for their owner alone, two also for the server. No right is wider. Members read `bookings` by column, all but the two new ones.
- The night with those rows and 300 accounts due: 14.6 and 18.7 seconds in two runs, all 300 gone; the next night 1.9. On `main` the same night took 23.2 seconds and 250 of the 300 failed.
- The look-up the API makes before it: 0.06 seconds.

## 4. The line for the new organiser

It shows only on a request that is not sent, to the organiser, and the name on it is theirs. It does not show above a request they wrote themselves, nor when nobody deleted anything. It shows where only the note went; it is so there too. See finding 4.

## 5. Tests

Tests: pass

| What | With the change | Without it |
| --- | --- | --- |
| all SQL tests, a copy each | `Files=85 ok=6217 not_ok=0` | |
| of these `pxl2_older_names_test.sql` | `1..41`, 41 ok | the deletion as before: 25 ok, 16 not ok |
| API, `pxl2-deleted-accounts.test.ts` | `Tests 15 passed (15)` | the deletion as before: `3 failed / 12 passed (15)`; the API code as before, the six new cases: `3 failed / 3 passed` |
| API, ten more files: booking agent 16, hand-offs 38, new organiser 11, privacy 14, hand-over 23, approvals 15, self booking 25, plan moves 25 and 55, booking trust 6 | `228 passed, 0 failed` | not run |
| `role-rights.test.mjs` | `tests 4, pass 4, fail 0` | not run |
| `concurrency-check.sh` | `All concurrency checks passed.` | not run |
| types of the API | no errors | |
| my cases and my many accounts | they report, they do not fail: see parts 1 and 2 | |

- A first run of the first API file had 1 failure, and three SQL files stopped early. Both came from my set-up: a folder name too long for the encryption program, and a database without the list of steps. Run again with that mended, they are green.
- One of the six new API cases is green without either change, as the hand-over says.

Not checked:
- The server's own database and backups, and how many older bookings there are. If there are none, findings 1 to 3 cannot happen; nobody has shown that.
- The rest of the API tests, and WhatsApp, web, website, phone and console tests. Lint.
- The full restore script; only its deletion list was used.
- Whether the law allows 7 years: that is the advocate's question.

## Ready rows

| Where | What | When |
| --- | --- | --- |
| booking records, a person who stays | pxL2 check r3, finding 1. The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account`, booking records | pxL2 check r3, finding 2. The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account`, booking records | pxL2 check r3, finding 3 (main too). The owner has the detail and a tried fix. | major, before this lands |
| the line for a new organiser | pxL2 check r3, finding 4. | minor |
