# pxL2: the words of deleted accounts, check round 2 of 4

Reviewed commit: `a53253126`, against `5f386aea9` and `origin/main` (`14a90f3ab`, looked up again at the end).
Blockers: 0
Majors: 2 (one is new, one is on `main` too; both only for bookings made before this step is put in)
Minors: 2
Tests: pass
Verdict: may it land: **no**, not before findings 1 and 2 are mended. Both are in the one database function this step already changes. A fix for both was tried in a copy: it closed the cases, and the step's own SQL test stayed green.

The checker did not write the code. Made-up data only, on local throw-away databases. They are removed.

For every booking made after the step, the three majors of round 1 are closed, by their own triggers and by the near forms below. What is left is about older bookings, and about two places this work does not touch.

It does not join with `main` by itself any more: `docs/OPEN-ITEMS.md` clashes. No other file does.

## Findings

This repository is public. Open privacy faults stand here by page and severity only. The owner has the trigger, the place in the code and the fix.

1. [major, new] Booking records, a person who stays. In one kind of older booking they lose something of their own. Reproduced through the API in four forms. On `main` and on `5f386aea9` it does not happen. The hand-over names it as a known limit; by the measure of this check it is a major.
2. [major, main too, in a place this work changes] `/delete-account`, the line on booking records. Finding 2 of round 1 is not closed for one kind of older booking. Reproduced through the API here and on `5f386aea9`. The hand-over does not name it.
3. [minor, new] The line "Your name is on this now. Add a note if the place should know something." can also stand above a request the organiser wrote themselves, with their own note in it. Reproduced through the API; one state was set by hand. Smallest fix: set the mark only on a booking whose name or note was changed.
4. [minor, new] Every signed-in member of a plan has the right to read the two new columns of a booking. One of them says that the last organiser deleted their account; the app itself only says that there is a new organiser. Smallest fix: take the right to read those two columns away, or keep the mark in the hand-off table.

## Rows: not touched by this work, and on `main` too

- A. [major] `/delete-account`, records of what others approved. A second way to the kind of record that already has a row in `docs/OPEN-ITEMS.md`. It is not covered by that row or by the known limits. Reproduced through the API here and on `5f386aea9`. Here the request itself is refused, which is better than before; the record still stays.
- B. [major, before that way of booking is switched on] `/delete-account`, the line on booking records, for requests by WhatsApp. Reproduced with the gateway's own test and the deletion. No code starts such a request today.
- C. [minor] "Download my data": the copy of somebody who left a plan holds the first name of the next organiser. No ID and no note of theirs. The same on `5f386aea9`.

## 1. The three majors of round 1, and near forms

| Tried through the API | Result |
| --- | --- |
| Finding 1: not sent yet; the venue's other time; waiting for the morning (it went out once, under the new name) | closed |
| Two hand-overs one after the other, both by deletion | closed |
| Two people leave first and delete later, the last one first | closed |
| Withdrawn, and the new organiser asks again | closed |
| They leave first and delete later, at three kinds of venue | closed; the new organiser is still told to tell the venue |
| Finding 2: "I told the venue", then that person deletes too; then the third does the same | closed |
| A table booked at the venue themselves: said yes or waiting, left first or not (4 forms) | closed |
| Finding 3: desk request open, handled, dropped, for a hold and for a change, alone in the plan, after leaving; and the staff member who handled it | closed, every account gone, the rows stay |
| WhatsApp | row B |
| Bookings from before the step | findings 1 and 2 |

## 2. Many accounts in every order

My own generator and my own rules, not the ones of the branch: 338 made-up accounts in 112 plans, 6 rounds. They ask, approve, send, book themselves, cancel, use the desk (staff close some), tell the venue, leave, delete, think again. A backup was taken after round 2 and put back after round 4 with the repository's own deletion list. All rules were checked after each of 74 runs of the job or the night.

`accounts 338, deleted 194, asked 108, sent 81, other time taken 6, approved and not used 55, booked themselves 120, cancelled 31, desk 126 (67 handled), told the venue 89, left 102, kept the account 7, deleted again after the restore 79`

| Looked at | Result |
| --- | --- |
| A word of a deleted account in any table, history or log | 0, but in approvals still open and in the older kind that has its row |
| Words of somebody who is leaving, in a request the next organiser can still approve | 0 |
| A word cleared too early; a person who stays loses anything | 0 |
| An account never deleted | 0 |
| Desk rows or approvals lost or changed otherwise | 0 |

These bookings were all made with the step in place. Findings 1 and 2 come from older ones. The branch's own run of 315 accounts gave the same counts as in the hand-over.

## 3. The step

- Twice on an empty database: the second run changes nothing.
- Twice on a full database of this version: no row changed. Twice on a database of `main` with 13 older bookings, 14 approvals and 5 desk requests: no older value changed, and the shape is the same as a fresh build.
- Rights and owners against `5f386aea9`: one new helper, for its owner alone. No right on a table or function is wider. See finding 4 for the two new columns.
- Who can change what they could not: nobody by hand. With the service key it is still refused to take a living person off a desk row, to change or add a note, to open a closed row again, or to delete one. Only the deletion of an account does it.

## 4. The sentences

- "Your account's random ID stays in the record": so, and in all six places.
- "keeps only that you approved it, for what and when": so for a person's own approvals.
- "Booking and payment records, without your name or notes": so for bookings made after the step. See finding 2 and row B.
- The line for the new organiser: so, but see finding 3.
- "A desk request loses the person and the note only when their account is deleted" (`supabase/README.md`): so.

## 5. Tests

Tests: pass

| What | With the change | Without it |
| --- | --- | --- |
| all SQL tests | `Files=84 ok=6176 not_ok=0 incomplete=0` | |
| of these `pxl2_names_on_bookings_test.sql` | `1..33`, 33 ok | the two functions as before: 24 ok, 9 not ok |
| API, `pxl2-deleted-accounts.test.ts` | `8 passed` and `1 passed` (9) | old API code: `6 failed / 3 passed (9)`; old functions: `4 failed / 5 passed (9)` |
| API, privacy, plan hand-over, new organiser | `Tests 48 passed (48)` | the new row of `privacy.test.ts` without its rule: `1 failed / 13 passed (14)` |
| API, four booking and hand-off files | `Tests 128 passed (128)` | not run |
| API, six self booking, approval and plan files | `Tests 113 passed (113)` | not run |
| WhatsApp, two files with approvals | `Tests 20 passed (20)` | not run |
| Web, the two page tests | `Tests 29 passed (29)` | old pages: `5 failed / 19 passed (24)`, one file |
| Website, all | `tests 63, pass 63, fail 0` | old pages: `pass 62, fail 1` |
| Phone, three files | `Tests 62 passed (62)` | old code: `3 failed / 56 passed (59)`, two files |
| `role-rights.test.mjs` | `tests 4, pass 4, fail 0` | not run |
| `concurrency-check.sh` | `All concurrency checks passed.` | not run |
| my many accounts | `Tests 1 passed (1)` | not run |

"The case without a deletion" and two other API cases stay green without the new API code: they guard the database part or what was so before.

Not checked:
- The server's own database and backups, and how many older bookings there are.
- The full restore script; only its deletion list was used, on a copied database.
- The speed of the step and of the night with 100,000 rows: the counts in the hand-over were not repeated.
- The branch joined with today's `main`. The rest of the web, phone, API and console tests. Types and lint.
- Whether the law allows 7 years: that is the advocate's question.

## Ready rows

| Where | What | When |
| --- | --- | --- |
| booking records, a person who stays | pxL2 check r2, finding 1. The owner has the detail and a tried fix. | major, before this lands |
| `/delete-account`, booking records | pxL2 check r2, finding 2 (main too). The owner has the detail and a tried fix. | major, before this lands |
| the line for a new organiser | pxL2 check r2, finding 3: set the mark only where the name or the note was changed. | minor |
| new columns of a booking | pxL2 check r2, finding 4: members of the plan need not read them. | minor |
| `/delete-account`, records of what others approved | pxL2 check r2, row A (main too): a second way to the kind that has a row already. The owner has the detail. | major, before real people use it |
| `/delete-account`, booking records by WhatsApp | pxL2 check r2, row B (main too). The owner has the detail. | major, before that way of booking is switched on |
| "Download my data" | pxL2 check r2, row C (main too): the first name of the next organiser is in the copy of somebody who left. | minor |
