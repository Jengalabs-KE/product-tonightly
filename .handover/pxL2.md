# pxL2: approvals of a deleted account lose the name and the notes

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Base: origin/main f0d22ad67. Made-up data only, on a local throwaway database. No real database was touched.

## What now holds

Once an account is deleted **and** the approval is used or has run out, the nightly clean-up leaves only that it was given, for what and when.

| The approval | What happens |
| --- | --- |
| Used, account deleted | Name and notes go the same night, also when it still had time left |
| Run out, account deleted | The same |
| Open and unused, account deleted | Stays as shown; goes by itself the night after it is used or has run out |
| Revoked, account deleted | Counts as open until its time runs out, then goes |
| Account only waiting to be deleted | Nothing changes |
| Another person's approval of the same booking | Nothing changes |
| Account deleted before this step | Cleared by the first nightly run after it is put in |

- What stays: who (the account's random ID), the action, the booking, all its times, and of the details the place, the times and the number of people. That is a list of what may stay, each with a fixed form. Anything else typed goes, whatever it is called.
- The code (hash) of the old details goes too: it could be used to test a guess at a name. It is made again from what is left.
- The log gets a count (`user_approvals.details`) and no name.
- The 7 years did not change.

## What changed

- `supabase/migrations/20261224091000_pxl2_01_approvals_of_deleted_accounts.sql`: one helper, one more change the guard of the table allows, one step in the clean-up. It clears nothing when it is put in. It can run twice. Nobody but the clean-up can do it, the service key included.
- The same sentence, word for word: web `/privacy` and `/delete-account`, website `/delete-account` and `/privacy/app` (twice), `docs/legal/01` (twice), `08` (P14), `19` (row 37), and the README in the copy of a person's own data. A test holds them together.
- The advocate's question on the keeping period stays: `docs/legal/19` row 34 and `docs/legal/README.md` question 9. A test holds that too.
- Two older tests of page words expect the new words, because the old ones are no longer true. The older check in `012_deletion_test.sql` stays, and one more follows it.
- `supabase/README.md`, `docs/OPEN-ITEMS.md` (one row).

## Tests run

| What | Count |
| --- | --- |
| database from zero | 173 migrations, last 20261224091000 |
| all SQL tests in supabase/tests | `Files=83 ok=6143 not_ok=0`, every file ran its whole plan |
| the new SQL test in it | `1..50`, 50 ok |
| the new SQL test with one rule broken at a time | 17 of 17 turned it red |
| `supabase/scripts/concurrency-check.sh` (new part 7: the connection is cut in the middle) | `All concurrency checks passed.` |
| API: privacy, approvals, hand-over, kept photos, worker, party privacy, wiring, terms, cost map | `Test Files 13 passed (13)`, `Tests 150 passed (150)` |
| API: new organiser, bill parts, bookings, hand-offs, called off, sign-in, submissions | `Test Files 10 passed (10)`, `Tests 213 passed (213)` |
| API, takes (the two files that delete accounts) | `Test Files 2 passed (2)`, `Tests 64 passed (64)` |
| API, WhatsApp (the three files with approvals and clean-up) | `Test Files 3 passed (3)`, `Tests 34 passed (34)` |
| services/agents, cost map | `Test Files 2 passed (2)`, `Tests 61 passed (61)` |
| web app, the two page tests | `Test Files 2 passed (2)`, `Tests 24 passed (24)` |
| website, `tests/app-privacy.test.ts` | `tests 30, pass 30, fail 0` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| types and lint: API, web app, website | `Tasks: 11 successful, 11 total`, exit 0 |

- Red without the change: the new SQL test and the new check in 012 on a database without the step; the new API test there (`1 failed | 13 passed`); the page tests with the old pages (web `9 failed | 10 passed`, website `fail 1`).
- The SQL files ran with psql, three at a time on copies of the fresh database, not with `supabase test db`.
- Not run: the rest of the web, website, phone and console tests. None of their code changed.

## Done when

1. An approval of a deleted account keeps only that it was given, for what and when, and only after it is used or has run out: yes, tested.
2. One step with the given number, can run twice, clears nothing by itself, older deletions are cleared by the nightly job with a count and no name: yes, tested.
3. The pages and docs/legal say so in the same sentence, the advocate's question stays a row: yes, tested.
4. The copy of a person's own data and staff show the same: yes, tested. The copy shows approvals as they are held. The console has no page that shows what is in an approval; what staff may read of a deleted account has no name or note.
5. Made-up set (used, run out, open, revoked, two people on one booking, a venue still standing), no other row changed; a stop in the middle loses nothing and the next run makes it good: yes, once with an error at the third row and once with the connection cut.

Counts are here, it is pushed, no test runs any more: yes.

## Choices to confirm

- **Revoked, with time left:** kept until its time is over, because the brief says "used or has run out".
- **Place, times and number of people stay**, as "for what and when". Clearing is for good, so the smaller cut was taken. If they should go too, the list in `private.approval_kept` gets shorter and the next night does the rest.

## Known limits

- A payment's approval keeps no amount after this. The payment record has it, for the same 7 years.
- A new detail that should stay must be named in `private.approval_kept`, or it goes.
- A backup from before still has the words until it clears. If one is restored, the next nightly run clears them again.

## Left

- The row in `docs/OPEN-ITEMS.md` on account deletion and one kind of booking record. It is older than this piece and was not touched.
- `STATUS.md` was not changed: not a file of this piece.
- This branch's name was given by the session and has a word that repo rule 8 forbids. Rename it when it lands.
