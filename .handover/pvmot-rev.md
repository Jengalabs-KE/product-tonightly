# pvmot-rev: first review of PVMOT (animation and motion)

Status: finished

Ran as: the model set in the brief, effort high. (Model names stay out of committed files.) No helpers were started.

Result: 0 blockers, 0 majors, 2 minors. Tests: pass. The branch can land. Report: `.review/pvmot-r1.md`.

## What changed

Only `.review/pvmot-r1.md` and this file. No product code. The merge was made in a separate local copy and not pushed.

Reviewed `d99dfa60d` merged with main at `c9c28b49e65db65be3dad990d7d316f97d0535c3`.

## Tests run

```
packages/tokens     Test Files  3 passed (3)      Tests  22 passed (22)
packages/ui-web     Test Files  19 passed (19)    Tests  1368 passed (1368)
packages/ui-native  Test Files  19 passed (19)    Tests  1342 passed (1342)
apps/web            Test Files  152 passed (152)  Tests  2386 passed (2386)
apps/admin (unit)   Test Files  16 passed (16)    Tests  125 passed (125)
guest browser tests 32 passed (phone), 32 passed (desktop), on the merge with main f8f6376d2
first-screen: 63 pages, 0 over 300.0 KB. Budget kept.
```

Type checks: clean for `tokens`, `ui-web`, `ui-native`, `web`, `admin`, `mobile`. Lint: clean for the first four.

One `apps/web` test (`pf27fix.test.tsx`, sign-out) failed once in the first run, with a build running beside it, and passed every time after. Details are in the report.

## Done when, line by line

- Motion respects Reduce Motion: yes, read back in Chromium.
- Nothing blocks or delays a tap: yes.
- Low-data and older phones are not worse off: yes, apart from minor 1 (a theme change with Reduce Motion on).
- All tests of each changed package, type checks, first-screen check: run, pass.
- Plan page under 300 KB: yes, `/plans/[id]` 296.5 KB, `/p/[code]` 276.6 KB.
- Sha of main named: yes, above.
- Report only, in `.review/pvmot-r1.md`, with counts and "Tests" at the top: yes.

## Known limits

- No real phone, no real Safari, no screen reader. The signed-in browser tests need a database and were not run.
- The task runner (turbo) could not start in this container, so each package's own scripts were run instead.

## What is left

- Land the branch. Run the first-screen check again at that moment: `/me` has 0.9 KB left.
- Minor 1 can be fixed later; a small fix is in the report.
