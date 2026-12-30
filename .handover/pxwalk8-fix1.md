pxwalk8-fix1: phone sign-up, small findings, repair of check round 1

Status: finished

Model and effort: as set in the brief. No helpers or sub-sessions.

Start: the pxwalk8 branch at `f51947dcb` with `origin/main` (`d9959bbac`) merged in. The check report is copied to `.review/pxwalk8-r1.md`. Nothing is pushed: on this server the orchestrator pushes.

## What changed

1. **"You're set", opened again (major 1).** When the page holds nothing in memory it looks at what is still on the phone (`onboarding/leftOnPhone.ts`).
   - Something there: "Your account is ready." and the page's own line about what is still on this phone.
   - Nothing there: the sentence of before.
   - While it looks, or when the look fails: only "Your account is ready."
   - The two readers give an empty list when the phone's store fails, so the look notes a failed read and does not take it for empty.
   - The look waits for the saves that are tried again at that same opening (`shell/Gate.tsx`), so it does not count a save that is about to move.
2. **A used-up code (check finding 2, the task's minor 1).** The time in which a code counts as just sent is now kept apart from the wait. It is cleared at the fifth refusal and when a check is refused for too many tries; a newly sent code sets it again. No limit on codes or tries changed: the phone sends the same calls, and the server's answers decide as before.
3. **Rows (check findings 3 and 4).** Both ready rows are in `docs/OPEN-ITEMS.md`. Findings 1 and 2 are mended and have no row.

One line was added to the list of things held in memory (`shell/__tests__/onePersonStores.test.ts`), for the note of when the retry of the saves ends. It holds nothing about anyone.

## Words

No new sentence was written. What changed is when the page's sentences show, on a page with nothing in memory:

| On the phone | Before | After |
| --- | --- | --- |
| A plan | Your account is ready. Saves and plans now go with you to any phone. | Your account is ready. / 1 plan didn't move. It is still on this phone. |
| A plan sent but never answered | the same | Your account is ready. / We couldn't check that 1 plan moved. It is still on this phone. |
| A save | the same | Your account is ready. / 1 save didn't move. It is still on this phone. |
| Both | the same | Your account is ready. / 1 plan and 1 save didn't move. They are still on this phone. |
| Nothing | the same | the same, after the look; "Your account is ready." during it |
| The look fails | the same | Your account is ready. |

With a used-up code, asking again inside the wait now stays on the number page with the "Too many tries" line, as on `main`.

## Tests

New: 10, in `onboarding/__tests__/walkSmall.test.tsx` (7 for the page opened again, 3 for the used-up code).

Red without the change (the five source files as they were before it): `17 tests | 8 failed` in that file. The two that did not fail there:
- "after four refusals is still the one just sent" guards what must not change, so it passes before and after.
- "waits for the saves being tried again" was run red on its own with the wait line removed: `Tests  1 failed | 16 skipped (17)`. It first passed without the line, because it held back the wrong call; that was mended.

One older test line changed: the stored picture of the "Moved" page now waits for the full sentence before it is taken. The stored picture itself is unchanged.

Whole phone app, first run, red:

    Test Files  1 failed | 194 passed (195)
         Tests  1 failed | 3101 passed | 3 skipped (3105)

Cause: the new in-memory note was not on the list that `onePersonStores.test.ts` keeps. The line was added.

Whole phone app, second run, nothing of this session beside it, 2 workers:

    Test Files  195 passed (195)
         Tests  3102 passed | 3 skipped (3105)

The 3 skipped: two "shots" tests in `plan/__tests__/sheet.test.tsx` (they run only when `SHOTS_HTML` is set), and one in `test/store-graphics.test.ts` (it runs only where Chromium is found; none was found in this run). Neither file was changed.

Types (`pnpm --filter @tonightly/mobile typecheck`): exit 0. Lint (`pnpm --filter @tonightly/mobile lint`): exit 0. Both ran before the one test-list line was added.

Other sessions' tests shared the server during the runs. One earlier start of the whole app was cut off by the 10-minute limit of a single command and counts for nothing.

## Done when

- 1 closed with tests: done.
- 2 closed with tests: done.
- 3 has its rows: done.
- Every changed word and the counts are here: done.
- Pushed: not by this session (server rule: commit only, the orchestrator pushes).
- No test still runs: done.

## Known limits

- A stored entry that can be read but not understood counts as not there, as it does elsewhere in the app.
- While the retry of the saves waits on a slow connection, the page says only "Your account is ready."
- Not tried on a real phone, and the web build was not walked.

## What is left

Check round 2 and landing: the orchestrator's work.

## Founder said

Nothing.
