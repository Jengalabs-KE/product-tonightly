Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved both conflict blocks in Screen.tsx: main's shell (header, gutterFor, tab inset, end padding) plus the `tilly` prop and Tilly header row. With `tilly` the body top padding is 6, else main's `top`; the Tilly row's side padding uses the page gutter when `padded`, else 16, each with the safe-area maximum.
Updated the old no-prop expectations in screen-tilly.test.tsx to main's values (top = insets.top + 8) and added a bottom-padding case (safe area + 24, or 24 above a docked bar).
Files changed: apps/mobile/src/shell/Screen.tsx; apps/mobile/src/features/ask/anywhere/__tests__/screen-tilly.test.tsx; .handover/pui10b-resolvm.md
Wiring files touched: none
Tests run and result:
- `git grep -nE "^(<<<<<<<|>>>>>>>)"` before the fix showed only Screen.tsx; after the fix it prints nothing.
- `pnpm install --frozen-lockfile`: only "Ignored build scripts" (esbuild, sharp); no missing package. Built analytics, geo, huddle-engine, fixtures with `pnpm --filter ... build`: pass.
- `vitest run src/shell src/features/ask/anywhere`: pass, 14 files, 243 tests passed (243). No snapshot changed. The flaky "opens on Today" test did not fail.
- `vitest run src/features/place src/features/event src/features/explore` (no separate Event or Place screen test file exists; these cover the folders): pass, 7 files, 127 tests passed (127).
- `pnpm --filter @tonightly/mobile typecheck`: pass.
- `pnpm --filter @tonightly/mobile lint`: pass.
Self-check against the brief:
- No marker left: the grep prints nothing.
- Without `tilly`: Screen is main's exactly (top, end, gutter, tab inset, header); shell tests pass with snapshots unchanged.
- With `tilly`: one "Ask Tilly" button, 44 by 44 or more, in a non-scrolling `screen-header` row inside the safe area; screen-tilly and anywhere tests pass.
- Bottom padding with `tilly` is main's `end`: new assertions for the no-bar case (insets.bottom + 24) and the `bottom` case (24). The tab case (`useOnTab`) is not tested, because it needs the tab frame; the code path is main's unchanged `end`.
- Event and Place screens: not edited; their folders' tests pass.
- Typecheck and lint pass.
Known limits: `header` and `tilly` together are not designed. The HeaderBar is absolute and the Tilly row is in flow, so they would overlap, and both use testID `screen-header`. grep found no screen in the app code passing `header` (only tests), so nothing hits this now. I noted it in the Screen doc comment.
What is left or risky: nothing. The tab case of the Tilly bottom padding is covered only by reading the code.

## Founder said
nothing
