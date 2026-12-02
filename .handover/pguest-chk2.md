# Hand-over: pguest chk2 (targeted check after round 2)

Status: finished
Model: opus, effort: high

## What I did

A targeted check of the round 2 major and its fix (fix4, merged into `oracle/pguest` at f74f34a). I read only the fix diff since round 2 was collected (50aa780..f74f34a) and its tests. The report is `.review/pguest-c2.md`.

## Result

- Check 2: Fixed 0, Still open 1.
- r2 major 1 (guest-token routes) is open. The fix wrote the five routes, and their shapes match the web page. But they need the G2 migration, which is not on `oracle/pguest` or `main`. So their test has never run, and it cannot pass on this branch. Merging this branch before `oracle/p11schema` would also turn every guest link into an error page instead of the old fallback.
- New in the fix: one major (withdrawn or replaced places are shown to guests and can be voted on) and two minors (a party link opens these routes; Maybe or Pass in Simple mode clears the pick).
- r2 minor 2 is written and kept by the handler (test not run). r2 low 3 is fixed (Playwright passes).

## Checks run

Contracts tests (11 passed), contracts typecheck, API typecheck and lint, the database-free API unit test (1 passed), web build, guest Playwright suite (22 passed, on the mock). Not run: the API database tests (no Docker here, and the G2 migration is missing on this branch). Full output summary is in the report.

## For the orchestrator

- Tell Nilay: a targeted check left one major open (decision 144).
- What closes it: get the G2 migration onto this branch first (merge p11schema to main, then merge main into oracle/pguest), fix new finding 2, run `pnpm --filter api test:db` on the server, then run the guest Playwright suite against the real API.

## Founder said

(nothing)
