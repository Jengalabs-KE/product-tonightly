# pxwalk11-chk2: check of the repair, round 2 of 2

Status: finished
Ran as: model opus, effort high (as the brief set them).
Reviewed: `b3d5c8c48`, against `510418bc6` and `origin/main` at `d9959bbac`.

## Outcome

May it land: yes. No blocker, no major from this work. Two older majors on Home safe that `main` has too, and four minors, are in `.review/pxwalk11-r2.md` with ready rows. One small change to one file, tried and not in the branch, mends the two places that are weaker than on `main`.

## What changed

Only this file and `.review/pxwalk11-r2.md`. No code.

## Tests run

Whole phone app, once, nothing beside it:

```
 Test Files  194 passed (194)
      Tests  3102 passed | 2 skipped (3104)
```

Each of the ten changes taken out on its own (175 tests each): only new tests went red. The ten count lines are in the report. The fixes tried: `Tests  166 passed (166)`.

Also, in a throwaway copy: 1,280 orders of taps on Home safe on the repair, and a quarter of them on `main`.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

- No real phone, no drawing of the longer choices, no lint, no database tests.
- This branch's name does not follow the repository's branch naming rule. It is the one the session was assigned.

## What is left

- Landing, with the rows for `docs/OPEN-ITEMS.md`. The orchestrator decides whether to take the tried fixes first.
