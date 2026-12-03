# Hand-over: pex40 rev2 (review round 2 of the Explore kit parts)

Status: finished

Model and effort I ran as: fable, high

Started 3 Dec 2026, 18:14 EAT. Branch `oracle/pex40-rev2-a1`. This session commits only; it does not push (the orchestrator reads the folder).

## What I did

Reviewed the fix to the Explore kit parts: `git diff f31c33a5 3b9fa2a` on `origin/oracle/pex40-fix1-mac`. The tip was 3b9fa2a at the start and at the end. Report: `.review/pex40-r2.md`. Report only; nothing fixed, nothing merged.

Result: Round 2, 6 findings, 0 blockers, 1 major, tests pass, verdict "fix needed".

- Both majors of round 1 are fixed. The reason filter fails closed (I attacked it and nothing got through). A web kind chip is 44 high to tap, measured in a browser (36 before).
- The one major is new, brought by the fix, and found first by chk2: the kit hides "9 minutes from you" (`distance.minutes`) whenever personalisation is off. The spec ties that reason to location (part 4 rules; Ask 7). Nothing leaks; a reason that should show does not.
- The fix must add a separate location setting that alone decides the distance reason, and a test with Ask 7. Or Nilay changes the spec so distance goes with personalisation. The report says this under "What the fix must do".
- All of chk2's other new findings hold: 2 minors (the chip row's padding takes 2px from chips above it; `safeHref()` throws on a link that is not text) and 3 lows. chk2's finding 6 is round 1 finding 9, so I did not count it again. I found no further faults.

## Files changed

- `.review/pex40-r2.md` (new)
- `.handover/pex40-rev2.md` (new)

`git diff --name-only origin/oracle/pex40 HEAD` shows only these two.

## Tests run and result

In `../pex40-under-review` at 3b9fa2a, each under `timeout 900`, through the heavy gate:

- `pnpm install --frozen-lockfile`: "Ignored build scripts: esbuild, sharp", exit code 1, as in round 1 and chk2. The packages were there and every check ran.
- `pnpm --filter @tonightly/ui-native exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  74 passed (74)".
- `pnpm --filter @tonightly/ui-web exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  74 passed (74)".
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no output).
- Mine: a temporary attack test file in each kit (web 10 tests, native 6, all passed, then deleted); three runs with fixes taken out, to see the kit's tests fail (they do, except for the native link's catch); the chips' real tap height in headless Chromium 159 at 390 wide.
- Left out: the two kits' full test runs and lint, the repo-wide checks, the web app's own tests, database tests, any GitHub Action.

## Known limits

- Native tap sizes cannot be checked here. They need a device or simulator (listed under "Not checked" in the report).
- The browser measure is Chromium only, without the kit font. The web app's chip rows were drawn from their markup, not from the running app.
- I did not look again at round 1's open minors and lows (3, 5 to 11, 13 to 15), beyond checking that the fix did not make them worse.

## What is left or risky

- `../pex40-under-review` (the second worktree, detached at 3b9fa2a) is still there and clean. I took fixes out of its files for the take-out runs and put them back; `git status` there shows nothing. It was there before I started, so I left it.
- This is the last full round. The major left gets a fix and one targeted check.
- A screen built on these parts today cannot show the spec's Ask 7 card. pex41 should wait for the fix or the spec decision.

## Founder said

nothing
