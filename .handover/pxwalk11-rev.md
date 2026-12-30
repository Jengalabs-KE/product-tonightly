# pxwalk11-rev: check of pxwalk11, round 1 of 2

Status: finished

- Model: the one set in the task brief (not named in this public file). Effort: high, as the brief set.
- Reviewed: `510418bc6` against `origin/main` at `31dbdfcc9`.
- Report: `.review/pxwalk11-r1.md`.

## Result

May it land: **no, not until finding 1 is mended**. Blockers 0. Majors 1 from this work and 1 older one that `main` has too. Minors 5.

- Finding 1: on Home safe, switched on late, the choice "2 h later" can mean 30 minutes from now, because the choice that named the end time is gone. One line mends it, tried.
- Finding 2 (older): "Not yet" tapped before the first check time drops that check, and the page still promises it. It needs a row and does not hold this work.
- The table is right for all 7 findings of the walk, and no row is lost.

## What changed

Only this file and the report. No code was changed. The fixes were tried in throw-away copies outside the repository.

## Tests run

Whole phone app, once, nothing beside it:

```
 Test Files  194 passed (194)
      Tests  3089 passed | 2 skipped (3091)
```

A first start does not count: the shared packages were not built on this machine, so 133 files could not be loaded (`Tests  806 passed (806)`).

New tests with one change taken out at a time:

```
without the unreachable message    Tests  1 failed | 123 passed (124)
without the Home safe change       Tests  2 failed | 122 passed (124)
without the Activity change        Tests  1 failed | 123 passed (124)
```

Night screens with the fix for finding 1, and 3 temporary probes: `Tests  119 passed (119)`.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes, checked in the process list.

## Known limits

- No real phone, no app in a browser against a real server, no database tests, no lint or types, no GitHub Actions.
- Light, dark, 320 wide and 2 times text were looked at by drawing the test pages in a browser.

## What is left

- Mend finding 1 (3 and 4 are small and in the same lines), then round 2.
- Put the ready rows from the report into `docs/OPEN-ITEMS.md` when landing. That file has the only clash with `main`: keep both sides.
