# pwfix-takeundo-fix1

Status: finished

Model and effort: sonnet, medium (as set by the week plan).

## What changed
Started from `origin/main` at `232fbb6a3` (stack d is already in it).

1. Merged `origin/claude/pwfix-takeundo-q5hnuo` (merges cleanly).
2. Merged `origin/claude/pwfix-squarephone-549wy9`, settled as the check's "Merging" section says:
   - `apps/mobile/src/features/night/screens/SquareUp.tsx`: main's whole file.
   - `apps/mobile/src/features/night/__tests__/screens.test.tsx`: main's file, so main's one test of the two.
   - The server part (`squareup/routes.ts`, `pxleftshare.test.ts`, `contracts/src/night.ts`) is taken as it was.
3. The major from `.review/pwfix-chk-g.md`:
   - `apps/api/src/modules/takes/takes.ts`, createTake: a deleted Take still counts while a report on it from a user or a venue is open or "reviewing". Reports the system files do not count.
   - Its own message: "Our team is still checking your last Take here." A Take that was hidden when deleted keeps the "was hidden" message.
   - `apps/api/src/modules/takes/README.md`: rule updated.
   - `apps/api/src/modules/takes/test/takes.test.ts`: two new tests (an open and a "reviewing" report block, and a dismissed one no longer does; a system safety report does not block).

No database migration. No app change for the major.

## Tests run
Local database stack in the session, stopped afterwards. Made-up data only.

Before the fix (`takes.test.ts`):

    Tests  1 failed | 36 passed (37)
    FAIL  limits > does not let delete-and-post get round a report that is still open
    Error: expected 409 conflict, but the call succeeded

After the fix:

    Takes module, moderation included:            Test Files  11 passed (11)   Tests  147 passed (147)
    API square-up files and neighbours, plus
    contract/fix1-read-links:                     Test Files  8 passed (8)     Tests  102 passed (102)
    Phone, src/features/night:                    Test Files  9 passed (9)     Tests  224 passed (224)
    Web, night folder, guest square-up, leave-bill: Test Files  9 passed (9)   Tests  144 passed (144)
    packages/contracts, night:                    Test Files  1 passed (1)     Tests  5 passed (5)
    Type checks: apps/api, apps/mobile, apps/web, packages/contracts: no errors
    eslint src/modules/takes src/modules/squareup: no errors

The first phone and type-check runs failed only because the workspace packages were not built yet; the figures above are after building them.

Not run: the full suite (per the brief). The separate takes and shared-bill SQL test files the check ran (no SQL changed). Lint of the phone's night folder (its files are main's).

## Done when
The brief has no separate list, so line by line from the task:
- Start from current origin/main: yes.
- Both branches merged: yes.
- Square up settled as "Merging" says (main's whole SquareUp.tsx, one of the two tests): yes.
- The one major fixed as written, with its own plain message: yes.
- A test that failed first: yes (the open-report test).
- Tests of the takes, moderation and square-up files and neighbours, type checks: yes.

## Known limits
- The check's two minors are not fixed (the brief asks for the major). The takes one: the nightly clean-up erases deleted Takes after 14 days, so "its 30 days still run" holds for 14 days only. The same clean-up ends this new block at day 14 if the report is still open then.
- After a moderator closes a report on a deleted Take as "item gone", the person can post again.
- Not walked in the app or on a phone.
- `STATUS.md` is not changed; the merge session records the landing.
- The assigned branch name names the AI vendor, which `CLAUDE.md` says to avoid. It was used because pushes are limited to it.

## What is left
Land the branch. Decide on the 14 days or 30 days minor.
