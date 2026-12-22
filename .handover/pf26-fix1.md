# pf26-fix1: fix round 1 of PF26 (first screens under 300 KB)

Status: finished

Model: sonnet. Effort: medium (as set by the brief).

Built from the PF26 branch at `cdc91e0a`, with `origin/main` merged in (again after it moved to `5e35bd56`).

## Founder said
Nothing typed in this session.

## What changed
- **Major 1.** The check now deletes `.next-budget/cache/fetch-cache` before it builds, so it no longer draws pages
  from API answers stored by an earlier run. The compile cache stays. The build step moved to
  `apps/web/scripts/build-lib.mjs` so it can be tested. Test: `apps/web/test/first-screen-build.test.ts`.
- **Minor 7.** `**/.next-budget` added to `infra/staging/web.Dockerfile.dockerignore`.
- **Minor 3.** The line in `.handover/pf26.md` about total data is corrected, with the review's figures. The code
  change the review suggests for later is not done.
- The review is copied to `.review/pf26-r1.md`.

## Tests run
The new test without the fix:
`Test Files  1 failed (1)`, `Tests  1 failed | 2 passed (3)` (the stored answer was still there).
With the fix, with the budget tests: `Test Files  2 passed (2)`, `Tests  8 passed (8)`.
Changed files and those beside them: `Test Files  4 passed (4)`, `Tests  13 passed (13)`.

The real check, with the place reply in `first-screen-replies.json` made very long and then restored:
- before the fix, second run: `57 measured, 0 over 300.0 KB`, exit 0 (the bug)
- after the fix, same files: `OVER /places/.../acacia-coffee-room: 2678.3 KB of 300.0 KB`, exit 1
- reply restored: `57 measured, 0 over 300.0 KB`, exit 0

Whole packages, on the final merged tree:
- web: `Test Files  96 passed (96)`, `Tests  1704 passed (1704)`
- first-screen check: `First screens: 57 measured, 0 over 300.0 KB; biggest /plans/[id]/booking at 299.3 KB.`
- api (local database): `Test Files  120 passed (120)`, `Tests  1367 passed | 10 expected fail (1377)`

Before the second merge of main (which changed nothing in these packages):
- contracts: `Test Files  19 passed (19)`, `Tests  278 passed (278)`
- notify: `Test Files  15 passed (15)`, `Tests  268 passed (268)`
- mobile: `Test Files  104 passed (104)`, `Tests  1702 passed | 2 skipped (1704)`
- lint and typecheck clean: contracts, web, api, notify, mobile

Not run: browser flows, database (SQL) tests, the Python tests that came in with main. Turbo cannot start in this
container ("Exec format error"), so each package was run with pnpm.

## Done when
- The major has a failing-then-passing test: **met**.
- The branch contains `origin/main` and merges cleanly: **met** (0 commits behind at the last fetch).

## Known limits
- **Booking page has 0.7 KB left.** `/plans/[id]/booking` is 299.3 KB of 300 with main merged in (297.6 KB in
  the review). The next addition there is likely to fail the check.
- One earlier merge commit message holds the session's branch name, which carries a vendor name (decision 146).
  It was already pushed, and history is not rewritten. Rename or reword when landing.

## What is left
Minors not fixed, for STATUS.md (not edited here):
- **PF26 minor 2:** a page left open across a deploy says it cannot reach Plansy until it is reloaded; signing
  out then does not end the session on the server (`apps/web/src/consumer/lib/lazy-client.ts`).
- **PF26 minor 3 (code part):** move `allGoneText`, `TABLE_STATUS_TEXT` and `FREED_ALERTS_MAX` into schema-free
  modules, so signed-in pages do not fetch part of the schemas twice.
- **PF26 minor 4:** a page that breaks while streaming is reported "ok" (`apps/web/scripts/measure-lib.mjs`).
- **PF26 minor 5:** no test for the lazy client's failed download, retry or shared download.
- **PF26 minor 6:** `pnpm --filter @tonightly/web test <file>` runs every unit test and then the build check.
