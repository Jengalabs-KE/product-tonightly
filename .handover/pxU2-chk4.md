# pxU2-chk4: check of pxU2-fix3, and of its join with main

Status: finished
Branch: the one this session was given.
Model and effort: opus, high, as the brief sets. No helpers.
Reviewed: `0169544c8`, against `87076bafd` and `origin/main` at `14a90f3ab`.

## Founder said

Nothing beyond the brief.

## Result

May it land: no, by the rule of this check. 0 blockers, 6 majors, 4 minors. No major is new with pxU2-fix3, and the branch is much safer than main. The report is `.review/pxU2-r4.md`. The detail of the open safety faults is in the closing message of this session only.

## What changed

Two files: this one and the report. No code, no test, no status and no row: the rows are ready in the report.

## Tests run

```
apps/mobile: src/features/night, src/features/plan, src/ui, src/shell
 Test Files  82 passed (82)
      Tests  1802 passed | 49 skipped (1851)
apps/mobile: src/features/place, src/features/event
 Test Files  10 passed (10)
      Tests  100 passed (100)
packages/ui-native
 Test Files  35 passed (35)
      Tests  1443 passed (1443)
new tests without their change
 Test Files  1 failed (1)
      Tests  10 failed | 2 passed | 61 skipped (73)
```

Types of the phone app, both settings: clean. Three web builds (this branch, `87076bafd`, main) and a browser check of my own, 51 moments. Its counts are in the report. The browser check was a scratch file and is not kept.

## Done when

- 1, the major by its triggers and every part that can grow: done. Closed; five other wrong presses found.
- 2, the ways to help against main: done. 3,120 pairs, none gone, 9 lower, all in one state.
- 3, the join, seven files with both sides: done. Clean.
- 4, minors 2 to 8: done. 5 was run, but its own detail was not given to this session.
- 5, new tests red without their change: done.
- The report is pushed and no test runs any more: done.

## Known limits

- A browser, not a real phone.
- Letters were doubled in the browser.
- The repository's made-up server answered.
- Some moments could not be tried on main, as main does not have the button.

## What is left

The owner says whether it lands now or after number 1. Then the fix of 1 to 6, each with a test.
