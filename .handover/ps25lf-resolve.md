Status: finished
Model and effort I ran as: sonnet, medium
What I did: Removed the conflict in apps/web/app/(consumer)/page.tsx. Kept main's `tiles` / `homeTiles(api)` and ps25's `browseRange("tonight", now)` for the tonight read.
Why browseRange: the merge commit already removed main's `includeStarted` option and `startedLookBackMinutes` from `windows.ts` (it no longer exists on the branch) and switched `events/page.tsx` to `browseRange`. `windowRange(..., { includeStarted: true })` would not compile and goes against ps25 (an event leaves the list when it starts).
Files changed: apps/web/app/(consumer)/page.tsx, .handover/ps25lf-resolve.md
Wiring files touched: none
Tests run and result:
- `pnpm exec vitest run src/consumer/test/lib.test.ts src/consumer/test/windows.test.ts "app/(consumer)/events/events.test.tsx" test/collections.test.ts` (apps/web): pass, "Test Files 4 passed (4), Tests 64 passed (64)"
- `pnpm run typecheck` (apps/web): pass, no errors
(Both first needed the workspace packages built: ui-web, geo, fixtures, services/payments, each with its own `pnpm run build`; the build output is not tracked, git status shows only page.tsx. `turbo` itself fails on this machine with "Exec format error".)
Self-check against the brief:
- No conflict marker: `git grep -nE '^(<<<<<<<|>>>>>>>) '` is empty.
- Home page keeps main's tiles (`tiles` is still used at the tile section, `homeTiles` import in use) and ps25's tonight range; the `windowRange` import was already gone, `browseRange` import in use. Typecheck passes.
- Web tests above pass.
Known limits: I ran only the 4 test files that touch the home page or the window helpers, not the whole apps/web suite. `lookback.test.ts` (main's includeStarted test) is already deleted on this branch by the merge, not by me.
What is left or risky: Main intended Tonight to keep events already on (3 hours lookback, `includeStarted`); ps25 deliberately drops that. If Nilay wants both, that is a product decision and a change to windows.ts (outside this part's files).

## Founder said
nothing
