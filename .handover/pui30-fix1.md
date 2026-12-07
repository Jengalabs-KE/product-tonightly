Status: finished
Model and effort I ran as: sonnet, medium
What I did: Made `/explore` a v2 page with a new `layout.tsx` (loads `v2.css`, wraps the route in the v2 `ThemeProvider`). Fixed the 5 failing `apps/web` Explore tests. Added a layout test.
Files changed: apps/web/app/(consumer)/explore/layout.tsx (new), apps/web/app/(consumer)/explore/layout.test.tsx (new), apps/web/app/(consumer)/explore/explore.test.tsx, .handover/pui30-fix1.md
Wiring files touched: apps/web/app/(consumer)/explore/layout.tsx (new)
Tests run and result:
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: pass. `Test Files  5 passed (5)`, `Tests  131 passed (131)`.
- `pnpm --filter @tonightly/web typecheck`: pass (0 errors; needed `@tonightly/fixtures` and `@tonightly/payments` built first, which are not in this part's list but are only build output).
- `pnpm --filter @tonightly/web lint`: pass (eslint, no output).
- `packages/ui-web/test/explore.test.tsx`: `Test Files  1 passed (1)`, `Tests  88 passed (88)` (kit not changed; v2-only scan and `windows` tests still pass).
Self-check against the brief:
- `/explore` renders inside `.p2` with `v2.css` loaded: true. `layout.test.tsx` checks the children sit inside `<div class="p2 p2-system">` and that `layout.tsx` imports `@tonightly/ui-web/v2.css`. The layout wraps both pages behind `/explore` (places search and fixtures page).
- Chosen pill and chip marked as chosen, why sheet drawn as a sheet with every reason, source links, "Not for me" and the switch: true, explore.test.tsx passes (sheet checks now split on the v2 `sheet-wrap`).
- `javascript:` and `data:` links named, never linked: test passes unchanged in meaning.
- 131 Explore tests pass (129 old + 2 new; need 129 or more).
- Kit scan and `windows` tests pass (88/88). Typecheck and lint of `apps/web` pass.
Findings:
1 (blocker): fixed. New `explore/layout.tsx` imports `@tonightly/ui-web/v2.css` and wraps in the v2 `ThemeProvider`. Old-kit parts inside use `tn-` classes, which `.p2` does not touch. I grepped the Explore files and shared components for the unprefixed names `.p2` styles (`c-muted`, `c-2`, `t-*`, `ell`, `clamp-2`, `w-400/600`, `p2-icon`): no old-kit use. What `.p2` does change for the whole page: background, text colour and font come from v2 tokens, and `box-sizing: border-box` applies to all children. I did not view it in a browser.
2 (major): fixed. Changes in `explore.test.tsx`, none weakens a check: (a) `parts()` splits on `<div class="sheet-wrap"` instead of `tn-scrim` (the v2 sheet's own wrapper); (b) kind chip regexes now expect `><span>All kinds` (v2 chip wraps its label in a span); (c) "Not for me" button regex now `<span[^>]*>Not for me</span>` (v2 button puts a `t-headline` class on the span).
Known limits: Not viewed in a browser. Dark mode: the layout uses `theme="system"` (device setting). The `/plans` layout also maps `<html data-theme>` onto v2 colours through `plan.css`; Explore does not, so a user who chose dark in the app on a light device sees light kit parts on `/explore`.
What is left or risky:
- Finding 3 (minor, not fixed): literal sizes in `ExploreParts` (web and native); header comment overstates what the scan proves.
- Finding 4 (minor, not fixed): radio group with no chosen option when `windows` leaves out the `value` pill.
- Dark-mode follow-up above: needs `plan.css`-style `html[data-theme]` mapping for `.p2` on Explore (a new css file in `explore/` plus import in `layout.tsx` would do it; or share the plan one). Not done: out of the brief's scope.

## Founder said
nothing
