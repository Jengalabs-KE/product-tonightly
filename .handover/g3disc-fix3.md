Status: finished
Model and effort I ran as: sonnet, medium (as the brief set it)
What I did: Fixed major 1 (menu counts now agree: all 6 unconfirmed dishes hidden). Moved the check into the `@tonightly/tests` vitest run so `pnpm test` runs it. Ran lint, typecheck and test for that package; looked at menu in light and dark.
Files changed: design/prototype-v2/screens-discover.js, tests/unit/prototype-discover.test.ts (new), tests/prototype-discover.test.mjs (removed, replaced), .handover/g3disc-fix3.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major (menu counts) | Banner: "36 of 42 dishes confirmed. The other 6 are hidden for you." Hidden line: "13 dishes hidden: 7 with peanuts or shellfish, 6 not confirmed (Peanuts is set to Severe)." | `tests/unit/prototype-discover.test.ts` asserts 42-36 = 6 = unconfirmed hidden, and 13 = 7 + 6. Failed before the fix (1 failed, 1 passed), passes after. |
| 2 major (raw lint/test output) | Ran the package's lint, typecheck and test; output below. | below |
| 4 minor (test not run by a runner), on a line I changed anyway | Test is now `tests/unit/*.test.ts`, which `vitest run` includes (25 pass, was 23). | `pnpm run test` |

Tests run and result (cd tests):
- `pnpm run lint` (eslint .): pass, no output after "$ eslint ."
- `pnpm run typecheck` (tsc --noEmit): pass, no output after "$ tsc --noEmit"
- `pnpm run test` (vitest run): pass
```
 Test Files  3 passed (3)
      Tests  25 passed (25)
```
- shoot.py (14 screens, light and dark): ran, exit clean; I looked at menu light and dark (banner and hidden line agree, Safe-for-you rows clear). Shots reverted, not committed.
- check-kit.sh --list | grep -c discover: 0 before, 0 after.
- Board render: the chromium CLI command printed 0 here (headless dump-dom gave no DOM). With Playwright instead: `.fr` count 228 (2 x 114 screens), 0 page errors.

Self-check against the brief:
- Each blocker and major has a fix and a test: there are 0 blockers; major 1 has the test above; major 2 is process, met by the raw output above and by looking at menu in both themes.
- No file outside the list changed: tests/** and screens-discover.js and the hand-over only (git diff --stat). The old test file was in tests/, which the brief allows.
- Hand-over says finished and is pushed.

Known limits: Minors 3 and 5 (unconfirmed-dish look gone; locked switch has no chevron) left on purpose, not on a line I changed; a minor on the screens-discover filters row is open. Finding 6 and 7 are for the orchestrator (model choice, branch and merge names). The new test still reads the source text, so it does not render the screen. Whether any of the 13 hidden dishes overlap is a prototype copy choice (7 + 6 = 13 assumes none).
What is left or risky: nothing blocking. Screen name "unconfirmed dishes show no allergen chips" is now only partly true (the dish() branch is unused), minor 3.

## Founder said
nothing
