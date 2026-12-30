# pxL2-fix3: whose name an older booking holds is worked out once

Status: finished
Put right by pxL2-fix4 (30 Dec 2026): the sentences marked (fix4) were not so when this was written.
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Base: b226b6a02 joined with origin/main (14a90f3ab), no clash. Repair after round 3 of 4 (`.review/pxL2-r3.md`, copied in).
Made-up data only, on local throwaway databases. No real database was touched, nothing was deployed.

## What now holds

| When | What happens |
| --- | --- |
| The step is put in | For each older booking it works out once whose name it holds, from part of what is on record (fix4), and stores it. No name changes, but one: a request that was never sent and is over loses its name |
| An account is deleted | The names that the record says are theirs go. First names decide nothing any more. (fix4) For older bookings the record was not read in full, so some names were given to the wrong person, or to nobody, and one kind of name went with the step though its owner stayed. `.handover/pxL2-fix4.md` has what holds now |
| Nothing on record tells whose name it is | The accounts it can be are stored. The name stays while one of them stays, is counted, and goes with the last |
| A name whose account is gone already | It goes the next night, and is counted (`bookings.names_of_nobody`) |
| The line "Your name is on this now" | Not above an earlier first name of the organiser's own |
| The step is run over an earlier version of itself | The deletion is the new one |

## The order the step went by

(fix4) This order is no longer used. The step now goes by when each thing happened.

1. A request that has not gone out, with no hand-over waiting to be told: who organises now.
2. The last person who told the venue.
3. The person the agent sent the request for.
4. Else who asked.
5. Not on record: everyone who had to do with the booking or is in the plan.

This is the brief's list with two changes. "The person the agent wrote for" comes before "who asked still organises", and "who organises now" comes first. (fix4) The two orders differ in more cases than the two named here first (handed on and back, and failed after somebody told the venue), and a fixed order is right in neither: it depends on what came first. SQL cases `back again` and `sent in the morning` hold it.

(fix4) "Not on record" was used for two kinds, a request that failed on the way and changed hands, and a booking whose asker was deleted before the step. For most of both the record does tell: by who was told that they organise now, by whose tap was used, and by what the desk did.

## What changed

- **Step `20261224091000`, in place:** `private.name_older_bookings` (runs once inside the step), the column `name_could_be`, one more line in the night. `delete_account` is written out whole. Gone: `booking_people`, `older_names_of`, `older_name_stays` and three indexes. Clearing the names is now two statements, no loop.
- **API:** `bookings/agent/handover.ts`, `plans/organiser-gone.ts`, `bookings/handoff.ts`: a few lines each.
- **Docs:** `supabase/README.md`.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests, a copy each | `Files=85 ok=6241 not_ok=0 err=0` |
| of these `pxl2_older_names_test.sql` | `1..65`, 65 ok |
| API: booking, plan, privacy, guest and worker files, a database each | `files 94 tests passed 1761`, 0 failed |
| of these `pxl2-deleted-accounts.test.ts` | `Tests  23 passed (23)` |
| WhatsApp service | `Test Files  30 passed (30)`, `Tests  917 passed (917)` |
| Console, database files (the right to read a booking changed) | `Test Files  14 passed (14)`, `Tests  346 passed (346)` |
| Phone, the plan and booking pages | `Test Files  27 passed (27)`, `Tests  662 passed, 2 skipped (664)` |
| Web, `site-pages.test.tsx` | `Tests  24 passed (24)` |
| Website, `app-privacy.test.ts` | `tests 30  pass 30  fail 0` |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` |
| Types and lint of the API | no errors |

No page changed in this round. No GitHub Actions run was started.

**Many accounts in every order:** 408 accounts in 136 plans, half with bookings from before the step, 7 rounds. The step is put in by its own file after round 2, twice. A backup from before it is put back after round 4, and the step is put in again. The test keeps for itself whose name each booking really holds.

`accounts 408, deleted 277, asked 75 and from before the step 81, sent 135, other time taken 22, told the venue 69, typed another name 23, changed their first name 218, left 166, left after telling the venue 40, plans called off 36, never sent and over 10, worked out by the step 122, kept their account 11, deleted again after the restore 107`

In this test no word of a deleted account was left but in an approval still open, and nobody who stays lost anything. Every account whose time had come was gone. (fix4) The test had no request settled by the desk, none that failed, none handed on twice and none tapped by somebody else than who asked, so it said nothing about those. That no name was left as "it can be somebody else's" was for that reason only.

**Red without the change:**

| Without | Red |
| --- | --- |
| The new step (the deletion as round 3 saw it) | 29 of the first 39 checks of `pxl2_older_names_test.sql`, which stops there; 5 of `pxl2_names_on_bookings_test.sql`; 8 single API cases and the many accounts |
| The line's own rule (minor 4), each of its two parts | 1 API case each |
| Writing the deletion out (minor 5) | 2 SQL checks |

One new API case, three with one first name, is green without the new step: the API's own hand-over covers it there. The same case in SQL is red.

**Older checks changed:** five in `pxl2_names_on_bookings_test.sql` expected a name to go because of a first name, although somebody who stays had typed it. They now expect it to stay. The older-names file is written anew around the record.

**Time, on a database of main with 100,000 older bookings and 300,000 accounts:** the step 7.5 seconds, the second time 0.2. No other value of a booking changed. The night with 300 accounts due: 16.8 seconds, all 300 gone; the next night 1.3. The API's look-up before it: 0.03 seconds.

## Done when

1. Major 1, a person who stays: done.
2. Major 2, a name with no owner: done.
3. Major 3, a request never sent, and an old name in the next approval: done.
4. Minor 4, the line: done.
5. Minor 5, the step over its earlier version: done.
6. The counts are here, the branch is pushed, no test runs any more: done.

## Known limits

- Where nothing on record tells whose name it is, a deleted person's name can stay as long as somebody else of that plan does. It is counted. This is the rule of the brief. (fix4) It was said of more bookings than it is true for.
- A request never sent and over loses its name also when that person stays. This is the rule of the brief too. (fix4) A request the desk settled was taken for one of these. It is not one: the venue can have the name.
- The account of who had a name can be gone since before the step. That name goes with the first night, not with the step.

## What is left

- Round 4 of the review.
- `pnpm --filter @tonightly/whatsapp-gateway build` fails with a folder setting (TS6059). Nothing in this branch touches it.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
