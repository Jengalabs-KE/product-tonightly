Status: blocked (findings 1 and 2 fixed; finding 3 needs one file outside this part's list)
Model: sonnet, effort: medium

## What I did per finding

1. [major] No `key`: shared chain. Fixed in `apps/mobile/src/shell/optimistic.ts` and `apps/web/src/consumer/lib/optimistic.ts`.
   With no `key`, each write now gets its own chain, so writes to different things never touch each other.
   Evidence: two new tests per twin (older fails late; newest fails and must not revert an earlier write on something else).
   Before the fix the first one failed (web run: `3 failed | 12 passed`).
2. [major] Same key: newest fails while an older write is pending. Fixed in both twins.
   A failure no longer reverts at once while an older write is still pending. When the last write on the value settles,
   the screen shows the value of the newest write that worked (or the start if none did), and the toast offers Try again
   for the newest write. Undo also re-checks the chain. Two new tests per twin (newest fails, older then succeeds: screen
   shows the older value; newest fails, older fails too: back to the start).
   Test counts after the fix:
   - web `src/consumer/test/optimistic.test.ts`: `Test Files 1 passed (1)`, `Tests 15 passed (15)`
   - mobile `src/shell/__tests__/optimistic.test.tsx`: `Test Files 1 passed (1)`, `Tests 18 passed (18)`
   - `pnpm --filter @tonightly/mobile typecheck` and `pnpm --filter @tonightly/web typecheck`: no errors (after building
     the workspace packages first).
   Not run: eslint, the other mobile shell tests, and the shots; I changed only the helper and its two test files.
3. [major] Cold open white flash on web: NOT fixed. It cannot be fixed inside this part's file list.
   Cause: `web.output` is `"single"`, so Expo ignores `+html.tsx`. The fix is a new file outside my list:
   `apps/mobile/public/index.html` (Expo's single-page template; no part owns it). Exact change:
   - Create `apps/mobile/public/index.html` with the standard Expo web template (`<!DOCTYPE html>`, `lang="en"`,
     `charset`, `viewport` with `viewport-fit=cover`, `%LANG_ISO_CODE%`, `%WEB_TITLE%`, `<div id="root">`), plus in
     `<head>`:
     `<style>html,body{background-color:<themeColors.light.bg>}@media (prefers-color-scheme:dark){html,body{background-color:<themeColors.dark.bg>}}</style>`
     and the two `theme-color` metas that `+html.tsx` already holds (light and dark values from `themeColors`).
   - Then reshoot `cold-open-*` (light and dark, 393 and 320) with `shots-pdes03.mjs`, and delete `app/+html.tsx`, which
     does nothing with `"single"`.
   The other fix the review offers (switch `web.output` to `"static"`, agreed with pdes02) is in my list through
   `app.json`, but I did not take it: it changes how the whole web app is built and could break screens that are not
   safe to render on the server. That is Nilay's or pdes02's call.

## What is left
- Finding 3 (above), by whoever may add `apps/mobile/public/index.html`.
- Findings 4 to 16 are minor or low and were not in this fix brief.

## Founder said
(nothing yet)
