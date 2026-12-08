Status: finished
Model and effort I ran as: sonnet, medium
What I did: Took main's `PicksWhy.tsx` (from e85520bc) in place of the file with conflict markers.
Re-checked the diff against main: no other follow-up fix belongs in this file.
Built the five workspace packages, ran the two test files, typecheck and lint.
Files changed: apps/mobile/src/features/tonight/picks/PicksWhy.tsx, .handover/pui13-resolve.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run src/ui/__tests__/screens.test.tsx src/features/tonight/__tests__/tillyPicks.test.tsx`: pass.
  ```
  Test Files  2 passed (2)
        Tests  80 passed (80)
  ```
- `pnpm --filter @tonightly/mobile typecheck`: pass (no errors).
- `pnpm --filter @tonightly/mobile lint`: pass (no errors).
Self-check against the brief:
- No conflict markers: `git grep -nE "^(<<<<<<<|=======|>>>>>>>)" -- apps packages` printed nothing.
- Equals main's file: `git diff e85520bc -- apps/mobile/src/features/tonight/picks/PicksWhy.tsx` is empty.
- No v1 kit import and the Why sheet behaves as before: screens.test.tsx (including the v1 scan) and tillyPicks.test.tsx pass, 80 of 80.
- Typechecks and lints: both commands exit clean.
- Hand-over says `Status: finished` and is pushed.
Known limits: `pnpm install --frozen-lockfile` exited 1 on skipped esbuild and sharp build scripts (as the brief said); every package was placed.
`turbo run build` failed with "Exec format error" in this container, so I built analytics, fixtures, geo, huddle-engine and ranking one by one with `pnpm --filter <pkg> build`. That worked.
What is left or risky: The `safeHref` and `sourceText` re-export in `packages/ui-native/src/v2/index.ts` (added by `fixm`) may now have no user. I left it as the brief said.

## Founder said
nothing
