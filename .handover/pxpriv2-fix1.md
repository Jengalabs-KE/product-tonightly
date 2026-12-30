# pxpriv2-fix1: repair of round 1, keep times of form entries

Status: finished
Ran as: the model named in the brief, effort medium. No helpers.
Base: `ec1d5e675` with origin/main `e3e7d0d6f` merged in. Made-up data only, on local throwaway databases. No real database was touched.

## What changed

All in the same step, `supabase/migrations/20261224090600_pxpriv2_01_form_entry_keep_times.sql`. The rules stand once in words at its top. No second step was added.

| Finding | Now |
| --- | --- |
| Major: entries still waiting | Received or in review: goes only when it was sent 12 months ago, **and** its last change is 12 months old, **and** its last night is past. |
| Major: refused entries | The words go 12 months after it was sent. The contact keeps its own 12 months after the last change. The row goes when both are over. |
| Minor 2: the day a request was closed | Stored in a new column, `takedown_requests.closed_at`. The 7 years and the contact's 12 months count from it. An open request has no such day and stays. One small trigger stores it for every way to close a request, so no function outside the step changed. |
| Minor 3: yes to a poster | Holds the entry 7 years after it was sent, then the usual rules apply. |
| Minor 4: later nights | All stored nights of the listing count; the last one decides. |
| Minor 5: merged, and venue | The kept listing's own state decides. An open request that names the event's venue, or one it was merged with, holds the entry too. |
| Minor 6: waiting during a clean-up | The connection codes go in the very last step. |
| Minor 7: the waitlist's setting | Whatever the setting says, everybody goes 12 months after launch at the latest. |
| Minor 8: slow with many entries | Solved on the way, so it needs no row. Minor 5 changed this very question, and it now looks up each event once, not once for each entry. No index was needed. |

**Old closed requests** get the best day on record when the step goes in: the log of the closing; else the end of the purge that answered it, if nothing changed before that; else the last change. The last change can only be later than the real day, so nothing goes too early. Their last change is left as it was.

The step now writes that day into old closed requests. It still deletes nothing when it is put in.

## Speed (minor 8)

200,000 made-up entries, half of them about 300 events, with 200 open requests:

| | Before the last rewrite | Now |
| --- | --- | --- |
| Which entries are over | 334 seconds | 0.4 seconds, the same 87,195 entries |
| The whole clean-up | stopped by hand after 267 seconds | 5.6 seconds |

"Before" is my own first version of this repair, not round 1's code. Round 1 measured 34 and 66 seconds on other made-up data.

## Tests run

| What | Count |
| --- | --- |
| database from zero | 171 steps, last `20261224090600` |
| put in over a filled database of the step before, twice (170 steps, 400 made-up requests, 200 closed) | goes in both times; 400 kept, 200 got a closing day, no last change moved |
| all SQL tests, on four copies side by side | `files 81 tests 6051 failed 0` |
| the new SQL test in it (was 54) | 90 of 90 |
| the new SQL test on round 1's version of the step | 17 checks red, then it stops at the column that is not there |
| one rule broken at a time | red 32 of 32 |
| `supabase/scripts/concurrency-check.sh` | 14 of 14 ok, `All concurrency checks passed.` |
| takedown drill, `infra/jobs/takedown-drill.sh` | `1 failed, 161 passed`; **the same one fails on origin/main**: `1 failed, 161 passed` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| apps/api: submissions, worker, console actions, party privacy | `Test Files 8 passed (8)`, `Tests 162 passed (162)` |
| apps/api: takedowns, kept photos, privacy, album, editorial, listings, venue listing, place photos, wiring | `Test Files 9 passed (9)`, `Tests 124 passed (124)` |
| apps/api: new organiser, parts stay, sign-in limits, venue guard | `Test Files 4 passed (4)`, `Tests 127 passed (127)` |
| apps/api, WhatsApp | `Test Files 12 passed (12)`, `Tests 142 passed (142)` |
| apps/api, takes | `Test Files 11 passed (11)`, `Tests 155 passed (155)` |
| apps/admin, with the database: takedowns, actions, review fixes, history, source quality | `Test Files 5 passed (5)`, `Tests 164 passed (164)` |
| apps/admin, without a database | `Test Files 24 passed (24)`, `Tests 228 passed (228)` |

- The drill's red check: a table of an earlier step (`private.source_switched_off_places`) is not in the drill's list. Not caused here, not repaired here; it has a row.
- The drill's image was built here from a changed copy of its recipe, outside the repository, because this machine needs its own certificate for downloads.
- The API files failed to start once, because shared packages were not built yet. They were built, and the counts are from the run after that. One run of the SQL tests was also thrown away: a shared test file was missing after the database was rebuilt.
- Not run: the website's tests, the rest of the API's, types and lint, and the agents' cost map. No TypeScript changed.

### Older checks that changed

- "Refused, after" and "in review, after" follow the new rule; both sides of the time are still checked, with more cases.
- The removal request checks count from the closing day instead of the day it was sent.
- In the script for two runs at once, the made-up entries now have an old contact too, so that their rows go.
- No test of another piece was touched.

## Done when

- The major: closed, with tests one minute before and after each of its conditions; for the night, today and yesterday.
- Minors 2 to 7: closed, each with a test just before and just after. Minor 6 is tested by the order of the steps, not by timing a wait.
- Minor 8: closed too, measured above. It has no test, as a time limit in a test would be unsteady.
- Rules in words at the top of the step: yes.
- Each new test red without its change: yes, 32 of 32 broken rules.
- Counts are here, it is pushed, and no test runs any more: yes.

## Known limits

- An entry about an event that is itself removed loses its words at that moment, not at night. That is an older rule of the removal, and stays.
- A waiting entry with a night still to come keeps its row, but its contact goes 12 months after the last change, as the page says.
- "Last spoke" is still the last change to an entry. It has its row.
- A request opened again loses its closing day and gets a new one when it is closed again.
- The merge commit's own message carries this branch's name, which has a word that repo rule 8 forbids. The branch name was given by the session. Rename it, or land the work as one commit.

## Left

- The owner's choice of 12 months for entries that never became a listing (row in docs/OPEN-ITEMS.md, wording brought up to date).
- The drill's list (new row).
