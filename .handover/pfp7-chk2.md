# pfp7-chk2: check of the repair, round 2

Status: finished

Ran as: the model and the effort (high) set in the brief. The model is not named here, by the repo's rule. No helper sessions.

Reviewed: 8fcd80c0f against a1cdab5c1. It holds main 59f903ab8, and main has not moved since.

## Result

**May it land: yes.** Blockers 0, majors 0, minors 8. Both majors of round 1 are closed. The report is `.review/pfp7-r2.md`, with ready rows for `docs/OPEN-ITEMS.md`.

Worth taking along, one line: finding 1, `queue: type` in `settings/choices.ts`. Without it, several permissions turned off in a row wait for each other.

## What changed

Only `.review/pfp7-r2.md` and this file. No code. The rows for `docs/OPEN-ITEMS.md` are in the report and still have to be put in.

## Tests run

On 8fcd80c0f, node 22, four cores. The whole phone app once, in four parts, two at a time, with nothing beside it:

    Part 1   Test Files  47 passed (47)    Tests  649 passed (649)
    Part 2   Test Files  47 passed (47)    Tests  665 passed (665)
    Part 3   Test Files  46 passed (46)    Tests  821 passed (821)
    Part 4   Test Files  46 passed (46)    Tests  758 passed | 2 skipped (760)

    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0
    packages/ui-native                            Test Files  34 passed (34)   Tests  1433 passed (1433)
    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)

Also, in throwaway copies: 27 cases of my own, and 12 changes taken out one at a time against the two new test files (12 times red).

Not run: database tests, the web app, GitHub Actions.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. The copies are removed.

## Known limits

- Nothing was looked at on a phone. The list is in the report.
- The app in the background, a session that ends by itself, and the server's side were judged by reading.

## What is left

- Land it.
- Put the open rows in `docs/OPEN-ITEMS.md`.
- The phone check.
