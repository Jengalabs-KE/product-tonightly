# pxwalk15-fix1: repair of round 1

Status: finished

Effort: medium, as the brief set. Model: the one the brief set; it is not named here, as this repository is public and no AI tool may be named.
Base: the pxwalk15 build branch (63f87822c) with main (e3e7d0d6f) merged in. The check is copied to `.review/pxwalk15-r1.md`.

## What changed

| Point | Now | Test |
|---|---|---|
| Major 1 | "Not saved yet" compares listings, not records. | walk15-pages, "major 1" |
| Major 2 | An appeal shows the reason of the decision its report links to. With no link, the older rule, and only when one decision fits; with more than one, the page says the reason is not certain. | walk15-reads N28 (with a link, without, two that fit); walk15-pages "major 2" |
| Major 3 | One search rule for places, events and the takedown search: %, _ and \ are themselves; a bracket, comma or * stands for any one sign, unless only such signs were typed. | walk15-reads "major 3"; test/db/search |
| Minor 1 | "Nothing found" counts the search's own results only. | walk15-pages "minor 1" |
| Minor 2 | Run outcomes are words. The page says a run that broke leaves no row; that part has a row in OPEN-ITEMS. | words.test; row |
| Minor 3 | A booking row in the log names the venue and area, with states and causes in words. | walk15-reads "minor 3" |
| Minor 4 | The runs table on Cost says its services in words. | words.test "Cost" |
| Minor 5 | "stopped" | walk15-pages "minor 5" |
| Minor 6 | "Mark for the founder", and "tell them today". | walk15-pages "minor 6" |
| Minor 7 | "Tilly stops for everybody" | walk15-pages "minor 7" |
| Minor 8 | "as it shows in the full list" | walk15-reads N21 (one line added) |
| Minor 9 | An appeal against an automatic hold says why it was held. | walk15-pages "minor 9" |
| Minor 10 | The venue list says when it stops at 50. | walk15-pages "minor 10" |
| Words test | `test/unit/words.test.tsx` reads the lists from the migrations, the API, the agents and discovery. A new state, outcome or service without words is red. It found three booking states with no words. | itself |

Major 3 differs from the check's fix in one case: the check's `_` alone would let "((" match everything, so a search of only such signs is kept as typed. Every test name was also searched through the real local data service: each was found by its whole name, and no doubled sign matched everything.

The two API files of pxwalk15 did not need a change.

Older tests: one test of pxwalk15 (N28) held "the newest first" for two fitting decisions; the brief replaces that rule, so it now holds the three cases of major 2. One browser spec expected the queue's decision codes and now expects the words. No other assertion was changed.

## Changed words, for the owner

Appeals:
- New: "The reason is not certain: more than one decision on record fits this one."
- New: "Hidden automatically: it seems to include a phone number." and "Hidden automatically: it holds listed abusive or sexual words."
- Report reasons of the automatic checks: "automatic check: phone number", "automatic check: listed words".
- Decisions: "dismissed", "warned", "hidden", "removed", "restored", "suspended", "upheld on appeal", "overturned on appeal".
- Take and account states: "hidden while checked", "being deleted".

Agents:
- "Every agent stops for everybody" is now "Tilly stops for everybody".
- New: "A run that broke part-way leaves no row here, so it is in none of these counts."
- New: "These are the first 50; type more of the name if the venue is not among them."
- Agents: "Ask", "plan ideas", "booking", "booking agent", "plan manager", "Take helper", "fact reading", "moderation".
- Run outcomes: "suggested N places", "wrote a draft", "no draft, the person's own words were kept: the model gave no draft / the person's limit for the month was reached / the service's spending cap for the day stopped it"; for an Ask "gave options", "found nothing that fits", "asked a question back", "not something Tilly does", "refused", "turned away: too many asks", then "read by the model", "read by the fixed rules", "read as the same words were before" or "not read", and ", answer saved from before".

Takedowns:
- Button "Send to the founder" is now "Mark for the founder".
- New: "No message goes out. Mark it, and tell them today."
- A listing's state beside its name: "not published yet" for a candidate.

Cost:
- "stopped at the cap" is now "stopped". The runs table: the agent names above, and "discovery runs: <source>".

Activity:
- "Give a first name as it shows below" is now "... as it shows in the full list".
- New in a row's detail: "venue: NAME", "by: <who or what>". Detail names "listings changed", "staff role", "first day", "last day". "service_role" is now "the app".

Booking states: "the organiser books it themselves", "table held", "held table let go".

Places, events, queue, sources:
- "closed for now", "closed for good", "opening soon", "not verified", "sold out", "not published yet".
- On a place, "Status" and "How to book" are now lists of words ("No change (now: ...)", "WhatsApp", "by phone", "walk in", "through a partner", "tickets"), not boxes for typing codes.
- Queue: "venue change", "published", "published with changes", "rejected", "merged", "held".
- Claim audit: "approved", "rejected". Source decisions: "switched on", "switched off", "market switch changed", "review text switch changed", "deleted data allowed back".

## Tests run

On the finished code:
- Console whole, unit and database (`apps/admin`, `vitest run`): `Test Files  40 passed (40)` / `Tests  584 passed (584)`
- Venue claims (`test/claims`, its own config): `Test Files  2 passed (2)` / `Tests  58 passed (58)`
- Console production build: exit 0.
- API `test/admin` and `test/weekly` on a fresh database: `Built tonightly_api_test from 170 migrations.` then `Test Files  8 passed (8)` / `Tests  170 passed (170)`
- Types and lint in `apps/admin` and `apps/api`: no errors.
- Browser specs, on the local console: main set `11 passed (1.5m)`, claims `4 passed (14.5s)`, collections `5 passed (31.9s)`.
  Left out of the main set: the four "sees only their screens" tests. The first failed because its list lacks three screens the console already had; the other three did not run. They have a row.
  The browser was the one installed on the machine, passed in by a temporary config that is not committed.
- Red without the change (new and changed test files on the old `app` and `src`): `Test Files  4 failed (4)` / `Tests  47 failed | 39 passed (86)`.
  The 39 that pass are the older cases in those files and the word lists that already had words. The database search test is red there because the search rule does not exist.

## Done when

- Majors 1 to 3 closed with tests: yes.
- Minors 1 to 10 closed with tests or have their row: yes (minor 2's broken run has its row).
- Every changed word and the counts are here: yes.
- Pushed: yes, to the assigned branch only. No pull request.
- No test runs any more: yes. The local console, database stack and Docker are stopped.

## Known limits

- The look of the pages was not judged by eye, at 390 px or in the dark theme.
- Stored action names still show in the log and the agents' steps; a new one has no words test, as it is not a state, outcome or service.
- The takedown search stops at 15 of each kind without saying so.

## What is left

The four new rows in `docs/OPEN-ITEMS.md`. In the merge, two summary rows that the newer rows already replace were dropped from that file.
