# PXMAINRED hand-over

Status: finished

Model and effort I ran as: sonnet, medium

## What changed

1. `approvals-standing.test.ts`, "a table time outside the window asks the organiser". Cause: the window was
   counted from the clock, the slot is "tomorrow evening". Run between about 04:30 and 06:30 UTC, the slot
   fell inside the window. The window is now counted from the slot (slot + 10 h to + 12 h). Test only.
2. `level1.test.ts`, "with every free host at its limit". Cause: the rules now read a plain "pizza in
   Kileleshwa" by themselves, so no model host was called. The test's Ask now has words the rules do not all
   know, so it reaches the hosts again. Every assertion is the same. Test only.
3. `visible-name.test.ts`: six lines renamed from the old name to `plansy.` (test unchanged):
   phone plan slots, age "Not now" on phone and web, browser plan list, browser link plans, and the
   tester-code database lock name. The tests that spell those keys were updated with them.
4. Tests package type check. Cause: Expo's global types reach this package through mobile code, and they turn
   environment variables into `any`. Fixed by typing two callbacks in `live/config.ts` and `model/config.ts`
   and letting `chainNames` take a plain name/value set. `@tonightly/geo` added to the tests package's dev
   dependencies (and lockfile), because its build was not ordered before this type check.

## Tests run (targeted only, as the session rules say)

- api: approvals-standing, auth/tester-codes, admin/testers: `Test Files  3 passed (3)` `Tests  57 passed (57)`
- api ask config: level1: `Test Files  1 passed (1)` `Tests  14 passed (14)`
- tests: unit/visible-name: `Test Files  1 passed (1)` `Tests  5 passed (5)`
- mobile: pf27, pf27fix, ageAsk: `Test Files  3 passed (3)` `Tests  29 passed (29)`
- agents: chain-config-trim, fallback-chain, go-live, live: `Test Files  4 passed (4)` `Tests  106 passed (106)`
- web: age-declared, pf27, pf27fix, age-ask: first run `Tests  1 failed | 84 passed (85)`, then seven runs
  `Tests  85 passed (85)`. The failing test's name was not captured.
- `pnpm turbo run lint typecheck --continue`: `Tasks:    48 successful, 50 total`

## Still failing

- `@tonightly/ingest#lint` and `@tonightly/warehouse#lint`: the Docker image does not build here
  (`pip install -r requirements-dev.txt` exits 1), so their lint never ran. Neither package is touched.
- Full `test` across the repo: NOT run. The session rules forbid the full suite even where the task line
  asks for `pnpm turbo run lint typecheck test`. The merge session needs to run it.

## Done when

- approvals-standing: fixed, passes.
- level1: fixed, passes.
- visible-name: six lines changed, passes.
- tests type check: passes.
- Full lint, typecheck, test once: lint and typecheck done (two lint failures above); full test not run.

## Known limits and what is left

- Renamed storage keys are not copied over. Anything saved under the old keys (plans made without an account
  on a phone or browser, an age "Not now") is no longer read. Fine if no outside person has used these yet.
- The level1 test lives outside the API package's default test run (it needs
  `--config src/modules/ask/vitest.config.ts`), so `turbo run test` does not run it.
- `scripts/db-start.sh` fails on a machine that has never had the Docker network: its "missing" check does
  not match. I created the network by hand. Not fixed here.
- This branch's name does not follow the `cloud/tonightly-<task>` rule in CLAUDE.md; it is the one the
  session was assigned.
