# plmn07-fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did
All four findings were still true on main and are fixed.
1. `optimistic.ts`: the web hook now sets `beforeRevert`. It raises a `reverting` flag for `REVERT_FADE_MS` (180 ms) and returns it, so a screen can add its `.optimistic-revert` class.
2. `plan.css`: `.p2 .plw-sheet .gb.sm` is now 44 by 44. (`kit.tsx` needed no change.)
3. `plan.css`: tinted buttons on a card, the "it's on" card and in a grouped list get `--fill-2`. A grouped list inside a card gets `--fill` and an edge. The exact fix text was cut off in the brief, so I chose `--fill` and `--plw-edge` for the list.
4. `search/model.ts`: `toQuery` adds `pointFrom: "area"` when an area is picked.

## Files changed
- apps/web/src/consumer/lib/optimistic.ts
- apps/web/src/consumer/plan/plan.css
- apps/web/app/(consumer)/search/model.ts
- tests/unit/plmn07-fix1.test.ts (new)
- .handover/plmn07-fix1.md

## Tests run
- `pnpm exec vitest run unit/plmn07-fix1.test.ts` in tests: 1 file passed, 4 tests passed.
- `vitest run src/consumer/test/optimistic.test.ts` in apps/web: passed (17 tests in the files that could load).

## Self-check
Every finding has a test. No file outside the list changed.

## Known limits
- The new tests read source and CSS text. They do not render. The `reverting` hook flag is not driven in a browser, and no screen uses it yet (screens are outside this part's list).
- The existing web tests for the optimistic hook (`src/consumer/test/optimistic.test.ts`) and the 44 by 44 list (`plan/_tests/kit-only.test.ts`) are outside my list, so the new checks live in `tests/unit`.
- Not run: the web search suite (`search.test.tsx`) fails to load, because `@tonightly/geo` is not built in this session. Web `tsc --noEmit` shows 226 errors from unbuilt workspace packages, none in my files.
- Dark-mode appearance was not checked visually.

## What is left or risky
Screens that use `useOptimistic` must read `reverting` and add the fade class. That is a separate change.

## Blocked on
Nothing.

## Founder said
(nothing)
