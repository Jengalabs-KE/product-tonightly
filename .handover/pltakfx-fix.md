Status: finished
Model and effort I ran as: sonnet, medium
What I did: `git mv didYouGo.ts didYouGoClient.ts` in apps/mobile/src/features/takes (no more case clash with DidYouGo.tsx).
Updated the only two imports of it: DidYouGo.tsx and __tests__/didYouGo.test.tsx. index.tsx and PlanTake.tsx import ./DidYouGo (the .tsx) and were already right. Repo-wide grep found no other imports.
Files changed: apps/mobile/src/features/takes/didYouGo.ts -> didYouGoClient.ts (rename); DidYouGo.tsx (1 line); __tests__/didYouGo.test.tsx (1 line); .handover/pltakfx-fix.md
Tests run and result (Mac, no bin/heavy on this machine; run directly in apps/mobile after `pnpm install --frozen-lockfile` and `turbo build` of the app's dependencies):
- pnpm typecheck (tsc --noEmit && tsc -p tsconfig.node.json): pass, no errors.
- pnpm vitest run src/features/takes: Test Files 1 passed (1); Tests 17 passed (17)
- pnpm lint (eslint .): pass, no output.
- pnpm test (full mobile): Test Files 1 failed | 36 passed (37); Tests 1 failed | 583 passed (584). The failure was a timing flake under load, in plan/screens.test.tsx (a first run failed seen/seen.test.tsx instead). `vitest run src/features/plan src/features/seen` alone: Test Files 4 passed (4); Tests 65 passed (65). Neither is in takes.
Self-check against the brief:
- No two files differ only by case: ls of takes shows DidYouGo.tsx and didYouGoClient.ts only.
- Takes tests and typecheck green: counts above.
- No file outside the list changed: git diff --stat shows only the three takes paths and this hand-over.
- Fix test: the typecheck that failed with TS1149 before now passes, and the takes test imports the renamed module.
Known limits: full-suite run had a load flake in two unrelated files (pass alone). Did not run through bin/heavy (not on the Mac). Raw output is trimmed to the count lines.
What is left or risky: nothing

## Founder said
nothing
