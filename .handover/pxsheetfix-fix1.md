# pxsheetfix-fix1

Status: finished

Model: sonnet, effort: medium.

Started from `oracle/pxsheetfix-land` (d69e2e08). Task: `.review/pxsheetfix-r1.md`, copied in unchanged.

## What changed

No code that runs in the app. In `sheetFrame.tsx` one comment line only.

1. Finding 1: four stored lines in `apps/mobile/src/features/plus/__tests__/__snapshots__/plus.test.tsx.snap` now carry `id=sheet-below`.
2. Finding 2: a new test in `packages/ui-native/test/pxbookwordsKeys.test.tsx`: a real field has the focus and typed text, the sheet opens, the field no longer has the focus and keeps the text. The old test that counts the calls is kept under a truer name.
3. Finding 3: one sentence in the comment in `packages/ui-native/src/v2/sheetFrame.tsx`.
4. Finding 4: one minor row in `docs/OPEN-ITEMS.md`.
5. Finding 5: no change.

Also a short note in `STATUS.md`.

## Tests

While working:

- `plus.test.tsx` before the update: `Tests  2 failed | 23 passed (25)`. The two were "plan-people-limit" and "tilly-limit", and the difference shown was the added `id=sheet-below`.
- After the update: `Snapshots  4 updated`, `Tests  25 passed (25)`. `git diff` showed those four lines and no other in that file.
- `pxbookwordsKeys.test.tsx`: `Tests  6 passed (6)`. With the step on opening taken out: `Tests  2 failed | 4 passed (6)`, the new test and the one that counts calls. The line was then put back.

Whole run, once, on a clean clone of commit eca45cd8, shared packages built first, all parts at the same time:

| Part | Count lines |
| --- | --- |
| `packages/ui-native` | `Test Files  32 passed (32)`, `Tests  1413 passed (1413)` |
| Phone app 1 of 3 | `Test Files  60 passed (60)`, `Tests  816 passed (816)` |
| Phone app 2 of 3 | `Test Files  59 passed (59)`, `Tests  901 passed (901)` |
| Phone app 3 of 3 | `Test Files  59 passed (59)`, `Tests  993 passed \| 2 skipped (995)` |
| Types and lint, `packages/ui-native` | exit 0 |
| Types and lint, `apps/mobile` | exit 0 |

The commits after eca45cd8 change only this file and `STATUS.md`.

## Done when

| Line | Result |
| --- | --- |
| On the last commit, clean copy, parts at the same time | Yes, on the last commit that changes code, tests or snapshots (eca45cd8) |
| Whole run of the phone app | 0 failed, 2 skipped |
| Whole run of `packages/ui-native` | 0 failed |
| Types and lint of both | Clean |
| Shared packages built first | Yes |
| No test still running | Yes |

## Known limits

- The new test runs in a simulated browser set to act as Android. No phone or emulator was used.
- No red test in the whole run, so nothing was compared with main.
- One run does not show that the tests on record as shaky are steady.
- The copied report describes the open item of finding 4 in more detail than the new row does.

## Left

Nothing for this task. Landing is for the orchestrator. Finding 5 stays as the report left it.
