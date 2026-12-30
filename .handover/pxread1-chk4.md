# pxread1-chk4: short check of the last repair of partner page reading

Status: finished
Model and effort: the model the brief names, effort high.
Reviewed: b45612fef, against 958b27b62 and main c4c1100f9.

## Result

May it land: **yes**. Blockers 0, majors 1 (on main too, not made by the repair), minors 3, low 1.
The report is `.review/pxread1-r4.md`, with ready rows for `docs/OPEN-ITEMS.md`.

- All findings of round 3 are closed by their own triggers, on Postgres with the console's own functions.
- 480 random orders: 0 wrong dates. The same walk without the repair: 85 wrong in 120.
- The major: saving a correction on an event's page still dates all its facts to now. The builder has it as a minor row. Mend it before a source job is switched on. The fix is one line and a database step; I tried it and it works.

## What changed

Two files: this one and the report. No code. Nothing was switched on, read from outside or sent. Only database tools and the repository's own packages were installed, on this machine.

## Tests run

| What | Count lines |
| --- | --- |
| discovery whole, Postgres 17, four parts | `662 passed`; `1070 passed`; `634 passed, 1 skipped`; `471 passed` |
| `supabase/tests`, 82 files | 6056 ok, 0 not ok |
| console, database tests | `Tests 5 failed / 276 passed (281)`; the file with the 5 again, after my stand-in was put right: `Tests 9 passed (9)` |
| console, page tests | `Tests 306 passed (306)` |
| the new tests against the old code | `27 failed, 13 passed` |
| with the fixes tried | `417 passed`; then `254 passed`, `40 passed`, `55 passed` |

One discovery test was red once by chance (a random id that looks like a phone number), then green 7 times. It is a row (low).

## Done when

- The report is pushed: **yes**, with this commit.
- No test runs any more: **yes**. The database is stopped and removed.
- At least 200 random orders of reads, joins, edits and publishing: **yes**, 480, and 240 more with corrections on the event's page.

## Known limits

- Small stand-ins took the place of the hosted sign-in, storage and live messages.
- Not run: the scrapers, `services/agents`, the API, the console in a browser, types and lint.
- "Main too" is by reading.

## What is left

- The landing, by the orchestrator, with the rows from the report.
- Before landing: the repair asks to confirm that the owner agreed to it (list 133). I could not find that list in this repository.
- The owner's choice: should a person's own check of an event have its own date?
