# pui13 targeted check 3 (after fixm)

Check: 3
Fixed: 1
Still open: 0
1. [fixed] major apps/mobile/src/features/tonight/picks/PicksWhy.tsx:7 The old-kit import is gone (at 7183997f line 8 read `import { sourceText, safeHref } from "@tonightly/ui-native";`; now no file under `features/tonight/picks/` imports the v1 root). `sourceText` and `safeHref` come from `@tonightly/ui-native/v2`, which re-exports the same functions from `explore/model`. The screens test's v1 scan passes and was not changed or given an exception.
Tests: pass

## Test runs (this session, f1c749de, each under `timeout 900`)

Set-up: `pnpm install --frozen-lockfile` (packages all placed; pnpm then exited 1 only because it skipped the build scripts of esbuild and sharp, which these tests do not need), then `pnpm --filter` build of analytics, fixtures, geo, huddle-engine and ranking (all done). `@tonightly/contracts` has no build step; it is used from source.

- `pnpm --filter @tonightly/mobile exec vitest run src/ui/__tests__/screens.test.tsx src/features/tonight/__tests__/tillyPicks.test.tsx`: pass, Test Files 2 passed (2), Tests 80 passed (80). This includes "imports no old kit component (v1) for drawing".
- `pnpm --filter @tonightly/ui-native exec vitest run test/v2.test.tsx`: pass, Test Files 1 passed (1), Tests 297 passed (297).
- `pnpm --filter @tonightly/ui-native typecheck`: pass (no errors).
- `pnpm --filter @tonightly/mobile typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, 0 errors. fixm's 35 errors came from its container's missing dependencies, not from the fix. With the workspace installed they are gone, so a re-run at 7183997f was not needed.

Not run (out of scope by the brief): the full suite, lint, database tests.

Reviewer: fresh review session, Opus 5.5, effort high. Base checked: f1c749de (oracle/pui13). Fix diff: 7183997f..f1c749de.

## What I checked (code, before tests)

- Fix diff is two files only, as expected: `PicksWhy.tsx` (imports only; the body is unchanged) and `packages/ui-native/src/v2/index.ts` (one line).
- The scan in `apps/mobile/src/ui/__tests__/screens.test.tsx:294-299` is unchanged between 7183997f and f1c749de (no diff under any test folder). The `bridge` list still holds only `ui/index.tsx`. No exception was added for `PicksWhy.tsx`.
- Rule held by main: the scan forbids `from "@tonightly/ui-native"` (the v1 package root) in screen `.tsx` files. Importing from `@tonightly/ui-native/v2` is what main's screens already do (for example `TillyPicksView.tsx`, `AskBar.tsx`, `features/me/kit.tsx`), and `apps/mobile/src/ui/index.tsx` itself re-exports all of v2 with `export *`. So the fix meets the rule as the test and main hold it, not only the wording of the test.
- Same functions: the v2 line re-exports `safeHref` and `sourceText` from `../explore/model`, the same module the v1 root (`packages/ui-native/src/index.ts:38`) re-exports them from. They are the same function objects, not copies. `explore/model.ts` is not in the diff.
- Nothing else in v2's exports changed: the only change to `v2/index.ts` adds those two names to the existing `explore/model` line.
- No name clash: no other module behind `export *` in v2 or in `apps/mobile/src/ui/index.tsx` exports `sourceText` or `safeHref`, so the `export * from v2` in `ui/index.tsx` does not become ambiguous.
- Rules: no secrets, no personal data, no `main` change, no workflow change, no vendor name in the fix commit or files.
