Status: finished
Result: RED

Code tested: 7c9fcac38. Compared with origin/main at d2153b12a. Both were at these commits when fetched.
`pnpm install --frozen-lockfile`: exit 0. Node 22.24.0, pnpm 12.23.0.

## Runs (one after the other)

| Command | Exit | Counts |
|---|---|---|
| turbo build of mobile's dependencies | 0 | Tasks: 4 successful, 4 total |
| ui-native typecheck | 0 | no count line |
| ui-native lint | 0 | no count line |
| ui-native test | 0 | Test Files 28 passed (28); Tests 1373 passed (1373); 0 failed |
| mobile typecheck | 0 | no count line |
| mobile lint | 0 | no count line |
| mobile test | 1 | Test Files 1 failed, 171 passed (172); Tests 2 failed, 2621 passed, 2 skipped (2625); Snapshots 2 failed, 2 obsolete |

## Red tests

File: `apps/mobile/src/features/plus/__tests__/plus.test.tsx`
Under `each B2 screen renders in light and dark`:

1. `plan-people-limit: a snapshot in each theme, and the two differ`
2. `tilly-limit: a snapshot in each theme, and the two differ`

First error of test 1:

    Error: Snapshot `each B2 screen renders in light and dark > plan-people-limit: a snapshot in each theme, and the two differ > light 1` mismatched

First error of test 2:

    Error: Snapshot `each B2 screen renders in light and dark > tilly-limit: a snapshot in each theme, and the two differ > light 1` mismatched

What differs in test 1: the received page has a new wrapper `id=sheet-room` around the sheet, and a new `id=sheet-scroll` around the sheet body. The lines below them are indented further. In the part of the diff that was read, text and colours are unchanged. The diff of test 2 was not read line by line.

The two obsolete snapshots are the `dark 1` entries of the same two tests. Each test stops at the light mismatch, so it never reaches the dark check. The dark pages are therefore not verified.

| Run of that file | Exit | Counts |
|---|---|---|
| Full mobile run, on 7c9fcac38 | 1 | 2 failed |
| File alone, once more, on 7c9fcac38 | 1 | Test Files 1 failed (1); Tests 2 failed, 23 passed (25); 2 obsolete |
| Same file on origin/main d2153b12a | 0 | Test Files 1 passed (1); Tests 25 passed (25) |

So it is red on this commit and green on origin/main.

## What changed

Only this file. No program, test, snapshot or setting. The work tree was clean after the runs.

## What is left

The two snapshot failures need a decision before this commit lands: either the new sheet wrappers are intended and the snapshots are updated, or the sheet change is wrong. Nothing was repaired here.
