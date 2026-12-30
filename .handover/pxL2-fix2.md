# pxL2-fix2: names on older bookings, when an account is deleted

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Base: a53253126 joined with origin/main (16cf127c3) of 30 Dec 2026. `docs/OPEN-ITEMS.md` clashed: both sides are kept. Repair after round 2 of 4 (`.review/pxL2-r2.md`, copied in).
Made-up data only, on local throwaway databases. No real database was touched, nothing was deployed.

## What now holds

| When | What happens |
| --- | --- |
| An account is deleted, and an older booking can hold that person's name | The name goes, also when all they did was tell the venue their name |
| The same first name is also that of somebody who stays, and who had to do with the booking | The name is left. If that is one person, the booking is theirs from then on, and the name goes with their account |
| A name was left | The night's report and the log have the number, as `bookings.names_left`. No name is written |
| Somebody is waiting to be deleted | Their name leaves open requests, so the next organiser's approval does not hold it. Older bookings follow the same rule |
| The line "Your name is on this now" | Only above a request whose name or note was changed |
| A member reads a booking from the database | Everything as before, but not whose name it is, nor that it was taken over |
| Somebody taps on a sheet that is out of date | "The details changed since you opened this. Check them and tap again." Nothing is stored |

"Had to do with the booking" means: asked for it, organises the plan now, did something on it, approved something for it, or the agent wrote to the venue for them.

## What changed

- **Step `20261224091000`, in place:** four helpers (`booking_people`, `older_names_of`, `older_name_stays`, `booking_names_go`), used by `delete_account`; one line in the night's report; three indexes more, one less; the right of members to read `bookings` is by column.
- **API:** `bookings/agent/handover.ts`, `plans/organiser-gone.ts` (both ask the same helpers as the deletion), `approvals/routes.ts` (row A: a few lines, so it is done).
- **Docs:** `supabase/README.md`; rows B and C in `docs/OPEN-ITEMS.md`.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests, on copies | `Files=85 ok=6217 not_ok=0 incomplete=0` |
| of these, new: `pxl2_older_names_test.sql` | `1..41` |
| API: booking, plan, privacy, worker (32 files) and WhatsApp (12 files), a database each | `files 44`, `tests passed 722, failed 0`. WhatsApp is 142 of them |
| of these, `pxl2-deleted-accounts.test.ts` (6 new, and the many accounts) | `Tests 15 passed (15)` |
| Console, four database files (the right to read a booking changed) | `Tests 123 passed (123)` |
| Phone, six files of the booking pages | `Tests 378 passed (378)` |
| `supabase/scripts/concurrency-check.sh` | `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `# tests 4  # pass 4  # fail 0` |
| Types and lint of the API | no errors |

No page changed, so the web and website tests were not run. No GitHub Actions run was started.

**Many accounts in every order:** 315 accounts in 105 plans, half with bookings from before the step, four in five plans with a shared first name, 7 rounds, a restore from a backup in the middle. The test keeps for itself whose name each booking really holds, and checks every rule after each run of the job and each night. Last run:

`accounts 315, deleted 222, asked 65 and from before the step 62, asked the desk 111, approved and not used 74, booking_send used 113, counter_accept used 2, told the venue 57, left 55, left after telling the venue 45, kept their account 7, names left to somebody who stays 28, deleted again after the restore 94`

No word of a deleted account was left but in an approval still open and a name that is also that of somebody who stays; nobody who stays lost anything; every account whose time had come was gone.

**Red without the change:**

| Without | Red |
| --- | --- |
| The new deletion (the function as round 2 saw it) | 16 of the first 30 SQL checks; 2 of the single API cases; the many accounts |
| The new API code | 3 of the single API cases: the approval of the next organiser, the line, the sheet out of date |
| The rule for who stays | 11 SQL checks, 1 single API case, the many accounts |
| What people did on a booking | 3 SQL checks, 2 single API cases, the many accounts |
| What the agent wrote for them | 1 SQL check |
| Handing the booking to the one who is left | 6 SQL checks |

One new API case ("the one who booked deletes and the organiser has that first name") is green without the change: an older rule of the database puts the organiser's name back there. The SQL test has the form that is red.

**One older test changed:** `pb5-tilly-booking.test.ts` tapped twice with details that were not the booking's. The tap itself is refused now. The test checks that, then puts such a tap on record by hand and checks, as before, that the gate refuses it.

**The nightly run:** 100,000 bookings (50,000 of them older), 100,000 desk requests, 100,000 approvals, 300 accounts due: 14.8 seconds, 250 plans handed over, 300 accounts gone, 1,000 names left. The next night: 1.1 seconds.
**The step on a database of main with 100,000 older bookings:** 0.3 seconds, the second time 0.1. No older value changed either time.
**Rights against main:** the helpers are for their owner; two of them also for the server. Nothing is wider. Members' right to read `bookings` is narrower by two columns.

## Done when

1. Major 1, the name of a person who stays, and the count: done.
2. Major 2, in the deletion, in `wordsLeave` and in the query before it: done.
3. Minor 3, the mark: done.
4. Minor 4, the two columns: done.
5. Row A: done, not a row. Rows B and C: rows.
6. The counts are here, the branch is pushed, no test runs any more: done.

## Known limits

- A name left because two people share it can be that of the one who went. It goes with the account of the other. This is the rule of the brief.
- A first name changed since is still not found on an older booking.
- Row A compares requests of the booking agent only. Other bookings have no sheet of the API's to compare with; see row B.
- A new column of `bookings` needs its own `grant select` from now on, or members cannot read it.

## What is left

- Round 3 of the review.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
