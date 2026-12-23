# pxagent-rev: first review of the booking agent and a plan that moved

Status: finished

Kind: review. Model: the one the brief set. Effort: high.
Branch reviewed: `claude/pxagent-build-tasks-1nhv7r` at `e257a1ebc`, merged locally with `origin/main` at `2b0cc6331` and again at `c12aff4cd`. The merge was not pushed.

## Result

0 blockers, 1 major, 7 minors. Tests: pass. Not ready to land until the major is fixed.

The major: on a group-loop plan, opening the vote again stops the booking's hard stop. A yes that was kept then never ends, and the venue is never told.

## What changed

Only two files: `.review/pxagent-r1.md` (the report) and this one. No code.

## Tests run

On the merge with `2b0cc6331`:

```
API, three parts:   Test Files  6 passed (6)    Tests  97 passed (97)
                    Test Files  9 passed (9)    Tests  162 passed (162)
                    Test Files  11 passed (11)  Tests  175 passed (175)
admin, database:    Test Files  8 passed (8)    Tests  152 passed (152)
admin, unit:        Test Files  13 passed (13)  Tests  106 passed (106)
contracts:          Test Files  25 passed (25)  Tests  346 passed (346)
SQL, 32 files:      Files=32, Tests=3100        Result: PASS
agents:             Test Files  1 failed | 46 passed (47)  Tests  4 failed | 2190 passed (2194)
notify:             Test Files  1 failed | 14 passed (15)  Tests  1 failed | 269 passed (270)
```

The agents and notify failures are the cost-map check. It fails the same way on main without this branch.

On the merge with `c12aff4cd`:

```
API, two parts:     Test Files  4 passed (4)    Tests  79 passed (79)
                    Test Files  5 passed (5)    Tests  84 passed (84)
```

Type check: clean for API, agents, notify and admin. Lint: clean on the changed files.

## Done when

| Line | Met |
| --- | --- |
| Read the pxagent hand-over and the task it names | Yes. It names the open findings of `.review/pf25-c2.md` and `.review/pf25-r1.md`; both read. No separate task file is in the repository |
| Review the branch merged locally with main, merge not pushed | Yes |
| High-risk parts tested hardest | Yes: bookings, races, who may read the log, change of organiser |
| Diff tests with the database, and type checks | Yes, above |
| Report only, in `.review/pxagent-r1.md`, counts and tests at the top | Yes |
| No steps to abuse anything | Yes |

## Known limits

- Not run: the full API suite, the other SQL files, web and phone tests. No screen was checked by eye.
- Finding 8 is from reading the code only. It cannot happen with demo venues.

## What is left

- Fix finding 1, with a test on a group-loop plan, then a short second round.
- The cost-map failure on main (`apps/api/src/lib/limits.ts` is not in the cost map) needs its own small task.
