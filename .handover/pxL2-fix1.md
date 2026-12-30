# pxL2-fix1: the name and the note of a deleted account go everywhere they were promised to go

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Base: 5f386aea9 joined with origin/main of 30 Dec 2026. Repair after round 1 of 4 (`.review/pxL2-r1.md`).
Made-up data only, on local throwaway databases. No real database was touched, nothing was deployed.

## What now holds

| When | What happens |
| --- | --- |
| The organiser deletes the account and somebody takes the plan over | At that moment their name and note leave every request that is not over. It stands under the new organiser's first name, with no note |
| The new organiser opens a request that has not gone out | They read one line before they send: "Your name is on this now. Add a note if the place should know something." |
| The plan changes hands without a deletion | Nothing changes |
| The new organiser deletes their account too | Their name goes from the booking, whoever asked for it |
| Somebody who once asked the desk for a table deletes the account | The account goes when its time has come. The desk's row stays, without the person and the note |
| A person's own approvals, while they stay | Whole, as they were |

- A table the organiser booked at the venue themselves has no name until the new organiser says the venue was told. The venue still has the old one, so the new name there would be untrue. An older test asks for this and is as it was.
- The five places on four pages now say: "Your account's random ID stays in the record." (The review's list has six places; all six say it.)

## What changed

- **Step `20261224091000`, changed in place:** `bookings.name_by` (whose name stands there, set by a rule of the table wherever the name is set) and `bookings.name_taken_over`; indexes; `private.delete_account` clears by `name_by`, and older rows by the same plan and the same first name; `private.g4_desk_guard` lets the person and the note go only when that account is gone.
- **API:** `bookings/agent/handover.ts` (`wordsLeave`), `plans/handover.ts`, `plans/organiser-gone.ts`, `bookings/handoff.ts` (the line). The copy of a person's own data shows of a booking under their name only the booking and that name.
- **Phone:** the line stands above the booking form.
- **Words:** web `/privacy`, website `/privacy/app` (2), `docs/legal/01` (2), `docs/legal/08`.
- `docs/OPEN-ITEMS.md`: the row about the desk is gone. One new row, by page and severity: older approvals by another person.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests, three at a time on copies | `Files=84 ok=6176 not_ok=0 incomplete=0` |
| of these, new: `pxl2_names_on_bookings_test.sql` | `1..33` |
| API: booking, plan hand-over, privacy, worker and WhatsApp files, a database each | 46 files, 689 passed. WhatsApp is 12 of them |
| of these, new: `pxl2-deleted-accounts.test.ts` | `Tests 9 passed (9)` |
| Web, all page tests | `Tests 1 failed / 3365 passed (3366)`. The one was a fault in a new check; put right, its file is `24 passed (24)`. First screens: `67 measured, 0 over 300.0 KB` |
| Website, all | `# tests 63  # pass 63  # fail 0` |
| Phone, the plan pages | `Test Files 27 passed`, `Tests 662 passed / 2 skipped (664)` |
| Contracts | `Tests 379 passed (379)` |
| `supabase/scripts/concurrency-check.sh` | `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `# tests 4  # pass 4  # fail 0` |
| Types and lint of api, contracts, web, website, phone | no errors |

- One WhatsApp file (`venue-terms`) was red once in the last run: "Too many tries". The WhatsApp files share one counter of made-up phone numbers, and three ran side by side. Before and after, by itself, it is `9 passed (9)`. It is counted as passed above.
- No GitHub Actions run was started.

**Many accounts in every order** (part of the 9): 315 accounts in 105 plans, 7 rounds of ask, take over, approve, tell the venue, desk, use, run out, delete and keep, with a restore from a backup in the middle by the repository's own script. All rules are checked after each run of the job and each night. Last run:

`accounts 315, deleted 223, asked 124, asked the desk 116, approved and not used 81, booking_send used 111, counter_accept used 15, told the venue 44, left without a deletion 71, kept their account 13, deleted again after the restore 91`

No word of a deleted account was left in any table, history or log but in approvals still open and the kind in "Known limits"; none was cleared too early; every account whose time had come was gone.

**Red without the change:**

| Without | Red |
| --- | --- |
| All of it (code and database of 5f386aea9) | the 9 API tests, 3 phone tests, 5 web tests, 1 website test; the new SQL file does not run |
| Only the new API code | 6 of the 9 API tests |
| Only the two changed database functions | 4 of the 9 API tests, 9 of the 33 SQL checks |

The case "without a deletion nothing changes" is red only because the column is missing: it guards what was so before. The new row in the API's older privacy test was not tried without its change.

**The nightly run:** 100,000 bookings, 100,000 desk requests, 100,000 approvals, 300 accounts due that night: 17.2 seconds, 300 plans handed over, 300 accounts gone. The next night: 1.1 seconds.
**The step, run twice on that database:** 0.2 seconds, no row changed.
**Rights and owners against 5f386aea9:** the only difference is the new helper `private.booking_name_by()`, for its owner alone.

## Done when

1. The next organiser holds no words of a deleted person: done.
2. The new organiser's name goes with their account: done, older rows too.
3. An account that asked the desk is deleted; the row in `docs/OPEN-ITEMS.md` is gone: done.
4. The pages say that the random ID stays: done.
5. The counts are here, the branch is pushed, no test runs any more: done.

## Known limits

- **Older approvals by another person** stay whole, as the owner decided: the row in `docs/OPEN-ITEMS.md`. That covers also those given after a plan changed hands without a deletion.
- **A choice of mine, please look at it:** somebody hands the plan on first and asks for deletion later. Then too their words leave what is still open, at the moment they ask. The brief names only the hand-over by deletion; without this the next approval could still take them in.
- A request that is already over keeps the words until the account itself goes. Nobody approves it again.
- If the person thinks again within the 7 days, the plan, the name and the note do not come back to the request.
- Older rows are found by the same plan and the same first name. Two people with one first name in a plan: the name goes with the first of them who is deleted. A name typed by somebody else, or a first name changed since, is not found.
- The desk's row also loses the link to a member of staff whose account is deleted.

## What is left

- Round 2 of the review.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
