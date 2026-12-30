# pxread1-chk3: short check of the one extra repair

Status: finished
Model and effort: the model the brief names, effort high.
Reviewed: 958b27b62 against f107f5651 and `origin/main` d9959bbac.

## What changed

Two files: the report `.review/pxread1-r3.md` and this hand-over. No code. Nothing sent, no outside page read, no source job switched on.

## The answer

- May it land: **yes**. Blockers 0, majors 2, minors 2, low 2.
- The findings of round 2 are closed by their own triggers, with one narrow gap in major 1.
- The change broke nothing that I could find. On the same facts it never gave a newer date than the code before it.
- Both majors are on main too. Mend them before a source job is switched on. Each is one line, and one needs a database step.

## Tests run, with their count lines

| What | Count lines |
| --- | --- |
| discovery whole, SQLite | `430 passed, 21 skipped`; `1212 passed, 36 skipped`; `435 passed, 107 skipped`; `526 passed, 29 skipped` |
| discovery whole, Postgres | `451 passed`; `1247 passed, 1 skipped`; `489 passed`; `53 passed`; `555 passed` |
| listings, Meetup, allevents, venue crawl | `74 passed`; `81 passed, 1 skipped`; `37 passed`; `197 passed` |
| venue events | 50 tests, all passed (no count line in its short output) |
| `services/agents` whole | `Tests 2972 passed (2972)` |
| API, Ask module | `Tests 200 passed (200)` |
| types and lint, as the repair's hand-over names them | no error, clean |

Also: 12 changes taken out one at a time (new tests red each time), 240 random orders with new starts, 80 of them side by side with the old code, and probes for each finding.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The database server is stopped and the scratch copies are gone.

## Known limits

- Postgres 16 with small stand-ins for the hosted parts, not the hosted version.
- Main was read, not run.
- Listings, Meetup, allevents and the venue crawl ran twice: the first run printed no count line.
- More is under "Not checked" in the report.

## What is left

1. Landing, by the orchestrator: add the five ready rows, and take out the one row that the first of them replaces.
2. The two majors, before a source job is switched on.
