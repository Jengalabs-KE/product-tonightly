# pui13 rev3 hand-over

Status: finished
Model: Opus 5.5, effort: high
Kind: review, round 3 (main-merge conflict resolution only)
Branch: claude/pui13-rev3-a1-07alz1, based on oracle/pui13 at 604a5f63

## Result
Report: `.review/pui13-r3.md`. Findings 3: 0 blockers, 1 major, 1 minor, 1 low. Tests: fail. Verdict: fix needed.

1. major: `features/tonight/picks/PicksWhy.tsx:8` imports `sourceText, safeHref` from "@tonightly/ui-native", which main's
   kit-only rule forbids; screens.test.tsx fails on it. Fix: re-export both from `apps/mobile/src/ui/index.tsx:274` and
   import from "@/src/ui".
2. minor: Tilly's picks is inset 20 while main's Today rows sit at the 16 gutter. Fix: `PAGE` and `TILLY_PICKS_PAGE`
   follow `space.gutter`.
3. low: the orchestrator's merge commit 604a5f63 names the AI vendor in its subject.

The resolution itself is sound: main's layout is kept whole, Tilly's picks shows once between the live plan and
Events tonight, nothing from the dropped block is lost, no unused leftovers, no conflict markers.

## Checks run
- Marker grep: prints nothing.
- Package builds (analytics, fixtures, geo, huddle-engine): done.
- Typecheck: pass. Lint: pass.
- vitest (tonight/__tests__, ui/__tests__/screens.test.tsx, explore/__tests__): 202 passed, 1 failed (finding 1).

## Note
`pnpm install --frozen-lockfile` ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts skipped); all
packages were added and every check above ran.

## Founder said

(nothing)
