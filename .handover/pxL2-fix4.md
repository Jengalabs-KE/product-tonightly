# pxL2-fix4: older bookings go by when things happened

Status: finished
Model and effort: as the brief names them (effort medium); not repeated here, because this repository is public and names no tool.
Base: bb6f59f97 joined with origin/main (already in it), no clash. The extra repair after round 4 (`.review/pxL2-r4.md`, copied in).
Made-up data only, on local throwaway databases. No real database was touched, nothing was deployed, no GitHub Actions run was started.

## What now holds

| When | What happens |
| --- | --- |
| The step is put in | For each older booking it reads who had to do with it and when, and stores whose name it holds |
| The desk settled a request | It is not taken for one that was never sent. The person who stays keeps their name |
| A booking was handed on, once or more | The name is of who organised when it was last changed, also when somebody else organises today |
| Somebody else than who asked tapped Send | The name is theirs |
| An account is deleted | The names that are theirs go. "Not on record" is said only where the record is silent |

## What changed

- **Step `20261224091000`, in place:** `private.name_older_bookings`. It goes by time, not by a fixed order.
- **SQL tests:** `pxl2_older_names_test.sql`, from 65 checks to 86.
- **API tests:** `pxl2-deleted-accounts.test.ts`: six new cases, the missing kinds in the many accounts, and a clock that works at every hour. No code of the API changed.
- **Docs:** `supabase/README.md`, one row in `docs/OPEN-ITEMS.md`, and the sentences of `.handover/pxL2-fix3.md` that were not so (marked "fix4").

### The tried fix, read against what the API writes

Its three sources were right and are kept. Mended:

- A notice "you organise now" can name another request of the plan. It is now found by the plan.
- A notice counts only if a hand-over changed the name at that moment: not while the venue could have the request, not once the desk had it, not once it was over.
- "Not on record" was said of every failed request that changed hands. Now only where a hand-over can have told nobody: after the night opened, or longer ago than notices are kept (90 days).
- Who asked was deleted before the step: the day of that deletion is on record, and now tells who organised then where that is on record too.
- The desk has a request, the plan has ended, and somebody else organises: the name is still the old one.
- Nobody organises the plan any more: others can have in between, so who asked is not named without proof.

### Check 27

By hand, on the code of main: it failed, was handed on and the next one was told, was over, and was handed on again. The record does tell: it is of who was told in between. The old test gave every event the same time and its notice named no plan, which the API never writes, so nothing could tell there. **The test was changed.** Its "not on record" case is now a real one: the night was over when it was handed on, so nobody was told. For the same reason `set later`, `both tonight`, `one tonight` and `waiting` now say when things happened. What they expect is as before.

### The sighting that was not traced

Traced: it was the test, not the product. When who asked is deleted, a rule already on main puts the name of who organises in the place of theirs. Where both have the same first name the word does not change, and the test did not see that it was somebody else's now. The booking had the right account. The test knows this rule now.

### The doubt under rule 3

Worked out from the code: only a real venue can make it, and the database refuses real venues for this today. There is a row in `docs/OPEN-ITEMS.md` (minor).

## Tests run

| What | Count |
| --- | --- |
| All SQL tests, in four parts at the same time | `files 85 ok 6262 not_ok 0` |
| of these `pxl2_older_names_test.sql` | `ok=86 not_ok=0 err=0 plan=1..86` |
| API: every file with bookings, WhatsApp, privacy or deletion in it, a database each | 120 files, 2137 passed, 0 failed, 0 skipped, 2 expected to fail (as on main) |
| `pxl2-deleted-accounts.test.ts` at 09:00, 15:00, 20:00 and 02:00 | `Tests  29 passed (29)`, each of the four |
| Its single cases at each of the 24 hours | `Tests  28 passed \| 1 skipped (29)`, each of the 24 (the one is the many accounts) |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` |
| Types and lint of the API | no errors |

For the hours, the clock of the database and that of the app were both moved.
Not run, because nothing of theirs changed: the WhatsApp service, console, phone, web and website tests.

**Many accounts:** 408 accounts in 136 plans, half with bookings from before the step. Eight runs in a row with other numbers each, all green after the last change to the test. The usual one:

`accounts:408, deleted:284, approvals:237, olderApprovalsOfOthers:14, nights over with a failed request:10, tapped by another than who asked:23, settled by the desk, never sent:37, approved with words of somebody who left without a deletion:15, asked:99, used: booking_send:150, approved, not used:106, asked the desk:132, typed another name:28, asked, from before the step:79, waits for the morning:50, used: counter_accept:8, told the venue:46, failed on the way:51, the desk took it:73, changed their first name:226, asked to be deleted:291, left:129, left after telling the venue:35, names left, the known limit:9, called a request off:10, settled by the desk:23, kept their account:7, handed on twice and told, before the step:18, worked out by the step:150, not on record whose it is:12, not on record, and who it is left with no trace:2, never sent and over: the name went with the step:10, called off after the night:1, found by the search, the known limit:11, deleted again after the restore:109, gone with the last one it could be:1, plans called off:33`

- No word of a deleted account was left but in an approval still open, or by the known limit ("names left").
- At the step nobody who stays lost anything. Later nobody did either, but by the known limit ("gone while who it is stays": none here, one each in four of the other seven runs).
- The counts of the step are of two times: it is put in once more after the backup is put back.

**Red without the change:**

| With | SQL, of 86 | Single API cases, of 28 | Many accounts, 4 runs |
| --- | --- | --- | --- |
| the step as round 4 saw it | 16 red | 6 red | 4 red |
| the tried fix | 12 red | 3 red | 4 red |

Each of 19 parts of the new rule was also taken out alone: at least one SQL check went red each time. The four cases that went by the clock were red here in the evening before the change.

**Time, 100,000 older bookings and 295,000 accounts:** the step 7.7 seconds, the second time 0.2. No other value of a booking changed, and the second time changed nothing.

## Done when

1. The four majors of round 4: done.
2. Check 27, worked out by hand: done, the test was changed.
3. The untraced sighting: done, traced.
4. The doubt under rule 3: done, a row.
5. The sentences of the last hand-over: done.
6. Minor 5, every hour of the day: done.
7. The missing kinds, at least 400 accounts, each counted: done.
8. Under a minute, and the step can run twice: done.
9. Each new test red without its change: done.
10. The counts are here, the branch is pushed, no test runs any more: done.

## Known limits

- A failed request, still open after the night, and handed on then: nobody was told, so whose name it is is not on record. A deleted person's name can stay as long as somebody it can be does. It is counted.
- If the one who took it over then left the plan, nothing at all has them on record. The name can go before they do. It is a name on a request that is over, in a plan they left.
- The same holds for a failed or unsent request older than 90 days that somebody else organises now.
- Who asked was deleted before the step, and it is not on record who organised that day: the same.
- Two things in the same instant (a hand-over that waits for another change to finish) can be on record a few thousandths of a second out of order.
- The test over many accounts is not the same to the last step each time it runs, because parts of it go by the real clock.

## What is left

- The check of this repair.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
