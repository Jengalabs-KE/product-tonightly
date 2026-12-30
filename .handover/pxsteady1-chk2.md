# pxsteady1-chk2: hand-over

Status: finished

- Model: the one set in the task brief (not named in this public file). Effort: high.
- Reviewed: `e56f8afda` against `f21574e90` and `origin/main` (`73f414ba8`, and on trial `c4c1100f9`, which came during the check).
- Verdict: may it land: **no as it stands, yes with the repair in the report** (three places, tests only, tried). No further round is needed.

## What changed

Only two files: `.review/pxsteady1-r2.md` (the report) and this one. No code changed. All trials ran in scratch copies, which are gone.

## What the landing needs

1. The repair at the end of the report. Without it, the two rows in the report for `docs/OPEN-ITEMS.md`.
2. The newer main gives one conflict, in `apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx`. Keep both sides: main's line for "Moved" and the branch's block for "Me without an account".

## Tests run

Phone app, web rendering, made-up data.

```
whole phone app, once, reviewed commit:         Test Files  204 passed (204)   Tests  3404 passed | 2 skipped (3406)
16 changed files, ten times beside a load, each: Test Files  16 passed (16)    Tests  343 passed (343)
joined with the newer main, 33 files:           Test Files  33 passed (33)     Tests  591 passed (591)
the repair, 4 files, ten times beside a load, each: Test Files  4 passed (4)   Tests  81 passed (81)
the repair on the joined copy, once:            Test Files  4 passed (4)       Tests  81 passed (81)
```

Also: 64 single changes of the source, run with main's test and with the branch's (table in the report). Types and lint with the repair in: exit 0.

A first start of the whole run was stopped, because the shared packages were not built yet in the scratch copy. It is not counted.

## Done when

- The report is pushed: yes.
- No test runs any more: yes (checked in the process list).

Point by point:

1. Findings 1 and 2 by their own triggers: closed, both.
2. Every wait, taken out or delayed by 300 ms: red where main's is red, except two tests (majors 1 and 2) and one helper (minor 3).
3. The list of what a wait covers: true.
4. Main's newer tests: none lost or weaker; one conflict with the newest main, named above.
5. Ten times beside a load, and the whole phone app once: all green.
6. No file of the app outside `__tests__` changed: true.

## Known limits

- The whole phone app ran on the reviewed commit, not on the copy joined with the newest main, and not with the repair in.
- Some of the trials ran beside the whole run.
- Not run: a phone, a browser, the phone app's database tests, other packages, any workflow on GitHub.
- The branch name is the one this session was given. It does not follow decision 146, so land the commits under another name.

## What is left

- Put the repair in and land, or land with the rows.
