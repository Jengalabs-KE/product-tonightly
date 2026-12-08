Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added `safeHref` and `sourceText` to the existing `explore/model` re-export line in `packages/ui-native/src/v2/index.ts`.
In `PicksWhy.tsx` I now import both from `@tonightly/ui-native/v2` (one import block) and deleted the old-kit import line.
No function was copied or changed.
Files changed: apps/mobile/src/features/tonight/picks/PicksWhy.tsx, packages/ui-native/src/v2/index.ts, .handover/pui13-fixm.md
Wiring files touched: packages/ui-native/src/v2/index.ts
Tests run and result:
- Before the change, `pnpm --filter @tonightly/mobile exec vitest run src/ui/__tests__/screens.test.tsx`: FAIL, "imports no old kit component (v1) for drawing": expected [] but got ["features/tonight/picks/PicksWhy.tsx"]; "Tests 1 failed | 19 passed (20)". It named only that one file.
- After: `pnpm --filter @tonightly/mobile exec vitest run src/ui/__tests__/screens.test.tsx src/features/tonight/__tests__/tillyPicks.test.tsx`: pass. "Test Files 2 passed (2) / Tests 80 passed (80)".
- `pnpm --filter @tonightly/ui-native exec vitest run test/v2.test.tsx`: pass. "Test Files 1 passed (1) / Tests 297 passed (297)".
- `pnpm --filter @tonightly/ui-native typecheck` (tsc --noEmit): pass.
- `pnpm --filter @tonightly/ui-native lint` (eslint .): pass.
- `pnpm --filter @tonightly/mobile lint` (eslint .): pass.
- `pnpm --filter @tonightly/mobile typecheck`: FAIL, 35 errors, none in PicksWhy.tsx or v2/index.ts. They are in apps/api (db.ts, seen-contract.ts, takes/contract.ts: cannot find module `postgres`, `zod`, `@tonightly/contracts`) and in features/takes, activity, me, place (implicit any, a knock-on from the same missing modules). `pnpm --filter @tonightly/contracts build` also fails here. This is the container's dependency state, not my change, so I did not fix it (out of my file list).
Self-check against the brief:
- No v1 import in PicksWhy.tsx: the screens.test.tsx v1 scan passes (it failed on this file before).
- v2 exports `sourceText` and `safeHref` from `explore/model`: ui-native typecheck passes, and the mobile typecheck output has no error in PicksWhy.tsx or the v2 index.
- Why sheet unchanged: tillyPicks.test.tsx passes; no assertion or snapshot was touched.
- The scan named no other file under features/tonight.
Known limits:
- The mobile typecheck is red here for a reason outside my change (apps/api and contracts dependencies missing in this container). It should be re-run where those are installed (the server).
- To run the tests I had to build the workspace packages analytics, fixtures, geo, huddle-engine and ranking (their `dist` is not in git). Nothing in git changed because of that. The build also ran a `pnpm install` that reported ignored esbuild build scripts.
What is left or risky: Nothing in the code. The targeted check should run the mobile typecheck on the server.

## Founder said
nothing
