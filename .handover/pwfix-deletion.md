# pwfix-deletion

Status: finished

Ran as: Sonnet, effort medium (as set by the brief).

## What changed

Major C from pwalk8 round 1 (phone app): the first open after asking to delete the account showed a broken Today.

Cause: the delete request worked on the server, but the account saved on the phone was not given the date. So at the next start `Gate.tsx` opened Today, where every call is refused while deletion is pending.

- `apps/mobile/src/features/settings/Data.tsx`: after a successful delete request, save `deleteAt` on the phone's account.
- `apps/mobile/src/features/me/__tests__/screens.test.tsx`: new test. Ask to delete, start a fresh session from what the phone kept, open the app. It must go to "Keep my account".

## Tests run

New test before the fix (failed, as expected):

    Expected: "redirect:/settings?page=delete"
    Received: "redirect:/tonight"
    Tests  1 failed | 57 skipped (58)

After the fix: `me/__tests__/screens.test.tsx`, `onboarding/__tests__/screens.test.tsx`, `shell/__tests__/session.test.ts`, `signOut.test.ts`, `rootStack.test.tsx`:

    Test Files  5 passed (5)
    Tests  152 passed (152)

`settings/__tests__`:

    Test Files  2 passed (2)
    Tests  7 passed (7)

Type check (`pnpm run typecheck` in apps/mobile): passed. ESLint on the two changed files: no findings. The full suite and database tests were not run.

## Done when

- First open after asking to delete shows "Your account will be deleted on ..." with "Keep my account": done. The test checks the start screen's redirect to that page; the page itself is covered by the existing test "someone back while deletion is pending sees the date and can keep the account".
- A test that failed first: done.
- Tests of changed files and neighbours: done.
- Type checks: done.
- Hand-over written: this file.

## Known limits

- Not walked in a browser or on a real phone.
- If the server takes the request but the answer is lost on the way, the phone is still not told, so the next open can show the broken Today once.
- The web app was not checked for the same fault; the task was the phone app.

## What is left

Majors A and B and the minors from pwalk8 round 1 are outside this task.
