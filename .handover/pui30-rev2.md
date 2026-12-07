# Hand-over: pui30, review round 2

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pui30-rev2-a1-3mnlw1
Reviewed: origin/oracle/pui30 at 02400807 (fix diff since da0cf006)
Report: .review/pui30-r2.md

## Result

- Round 1 blocker (no `v2.css` / `ThemeProvider` on `/explore`): fixed. `layout.test.tsx` and `explore.test.tsx` pass.
- Round 1 major (`apps/web` tests not run): fixed. Explore run 131 of 131, typecheck and lint pass, rerun here.
- New major (finding 1): the new layout wraps all of `/explore`, including the live place search, in `.p2`. `.p2` follows only the device's light or dark, not the app's theme choice (`<html data-theme>`), and both kits share CSS variable names. When the app's choice and the device differ, the main area flips theme under the top bar, and the warning notice and "Closed" badge drop to about 1.0:1 to 2.5:1 contrast.
- New minor (finding 2): `.p2` repaints every old-kit part on `/explore` in v2 colours and font; the comment and hand-over say they are untouched.
- Minors 3 and 4 from round 1 are carried, left on purpose.
- Counts: Findings 4, Blockers 0, Majors 1. Tests: pass. Verdict: fix needed.

## Tests run

- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: `Test Files  5 passed (5)`, `Tests  131 passed (131)`.
- `pnpm --filter @tonightly/web typecheck`: pass.
- `pnpm --filter @tonightly/web lint`: pass.
- Not run: kit package tests (not touched by the fix), full suite, database tests (none touched), browser look checks.

## Founder said

(nothing in this session)
