# pxrows2-rev: check of the pxrows2 phone work, round 1

Status: finished

Model and effort: as set in the brief, effort high. The model is not named here, as the repository is public and names no such tool.

## Result

`.review/pxrows2-r1.md`: 0 blockers, 1 major, 11 minors. Verdict: not yet; finding 1 first (about ten lines in one file, the fix was tried). Main has that fault too.

## What changed

Only two files, both new: `.review/pxrows2-r1.md` and this one. No code was changed. Reviewed 5c3ea1f75 against e15619795.

## Tests run

On the private join 21b568c6f (5c3ea1f75 with baabb7d8e; not pushed). The whole phone app once, alone; the others afterwards, side by side:

    apps/mobile, vitest run                       Test Files  188 passed (188)    Tests  2932 passed | 2 skipped (2934)
    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0
    services/agents, the two cost-map test files  Test Files  2 passed (2)        Tests  61 passed (61)

The first start of the whole phone app does not count: the shared packages were not built, and 127 files could not load.

Also run, on private copies: 27 throwaway tests of my own (on this work, on main, and with small fixes tried), 22 older test files with those fixes (535 passed), and the new test file with fourteen changes taken out one at a time (all red). No database step, no GitHub Actions. No test is still running.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## By the way

baabb7d8e landed on main as 37d60549e while I worked. Main with 5c3ea1f75 gives the same code as the join I tested.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser, and nothing ran against the real API.
- Three points are by reading only; the report names them.
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned.

## What is left

The repair of finding 1, then round 2. The rows for `docs/OPEN-ITEMS.md` are ready in the report; I did not put them in.
