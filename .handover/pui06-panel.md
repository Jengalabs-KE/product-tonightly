Status: finished
Model and effort I ran as: fable, high
What I did: Added the Tilly panel to the web kit v2 (`TillyPanel`, `TillyLayout`, `TillyMark`, `TillyLine`, `useTillyShortcut`, `useTillyLayout`). At desktop width it is a 400-wide side panel in one row with the page, so it pushes the page; at phone width the same parts sit in the kit's `Sheet`. "/" opens it, Esc closes it, Tab stays inside, focus goes back to the opener. 16 stories (8 states at 1440 and 390), 118 new tests, 32 screenshots.

Files changed:
- packages/ui-web/src/v2/tilly.tsx (new)
- packages/ui-web/src/v2/v2.css (one new block at the end, between the "Tilly panel (pui06)" and "end Tilly panel" comments)
- packages/ui-web/src/v2/index.ts
- packages/ui-web/src/v2/stories.tsx
- packages/ui-web/test/tilly.test.tsx (new)
- packages/ui-web/test/__snapshots__/v2.test.tsx.snap (64 lines added: the 32 new story snapshots, nothing else)
- packages/ui-web/README.md (one table line)
- .shots/pui06/ (32 PNG files, new)
- .handover/pui06-panel.md (new)
`base.tsx` was not touched: every icon the panel needs was already there.

Wiring files touched:
- packages/ui-web/src/v2/index.ts: one export block for `./tilly`.
- packages/ui-web/src/v2/stories.tsx: one import, the Tilly story list (and `TILLY_STORY_PROMPTS`, which the tests read), one line in `stories`.

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed; ended with the known ERR_PNPM_IGNORED_BUILDS (esbuild, sharp).
- `pnpm turbo run lint typecheck test --filter=@tonightly/ui-web`: could not start in this box ("Exec format error", see Known limits 1). The same command run as `./node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/ui-web`: pass.
  ```
  @tonightly/ui-web:test:  Test Files  8 passed (8)
  @tonightly/ui-web:test:       Tests  765 passed (765)
   Tasks:    3 successful, 3 total
  ```
  (615 tests before this part; 118 new in `test/tilly.test.tsx`, 32 new story snapshots in `test/v2.test.tsx`.)
- `./node_modules/.bin/turbo run build --filter=@tonightly/ui-web`: pass.
  ```
  @tonightly/ui-web:build: Tokens are up to date.
  @tonightly/ui-web:build: Wrote dist/tokens.css, dist/styles.css and dist/v2.css
   Tasks:    1 successful, 1 total
  ```
- `pnpm test:update` in `packages/ui-web`: run for the new stories. `git diff --stat` of the snapshot file against the base: 64 insertions, 0 deletions.
- A real-browser check (Chromium already in this box, throwaway script, not in the repo) at 1440 and 390: 34 of 34 checks pass. Real Tab and Shift+Tab presses follow the order and wrap; "/" opens and is not typed into the composer; Esc closes and focus returns to the button; the page column goes from 1440 to 1040 and the panel is 400 wide, sticky, with no scrim; every control takes a tap 21px from its centre in all four directions.
- Not run: the whole repo's tests, CI (rule 11).

Self-check against the brief:
- Exported from `@tonightly/ui-web/v2`: the test file imports `TillyPanel`, `TillyLayout`, `TillyMark`, `TillyLine`, `useTillyShortcut`, `useTillyLayout`, `isTypingTarget`, the three constants and the types from `../src/v2`; typecheck passes.
- Stories for closed, context, no-context, tray, typing, listening, no-voice, offline, each at 1440 and 390: test "has every state as the panel (1440) and as the sheet (390)" checks the 16 ids; the existing snapshot test renders each in light and dark (32 snapshots written).
- "/" opens: test '"/" on the page opens it' (key press on the document calls open).
- "/" in an input, a textarea, an editable element (and a child of one), and with Ctrl, Alt or Meta: one test each; none opens.
- Esc closes and focus returns to the opener: test "Esc closes it and focus goes back to the element that opened it", for the panel and for the sheet.
- On open focus is in the composer field; Tab from the last goes to the first, Shift+Tab from the first to the last; order close, context ×, prompts, field, mic, photo, send: tests "opening moves focus to the composer field", "Tab order is ..." and "Tab from the last control goes to the first ...", for both layouts; also checked with real key presses in Chromium.
- At 1440 the panel pushes the page: test "at desktop width the page and the panel sit in one row ..." checks the row's children are `tl-page` then `tl-panel`, no scrim or modal in the tree, and in the CSS: `.tl-layout` is `display: flex`, `.tl-panel` is `width: 400px`, `position: sticky`, and the block has no `position: fixed` and no dim colour.
- At 390 it is the kit's `Sheet`, a modal dialog named "Tilly": test "at phone width it is the kit's sheet ..." (`role="dialog"`, `aria-modal="true"`, class `sheet medium`, grabber, title, close).
- Context chip reads "About <label>", × calls `onClearContext`, no context no chip: two tests per layout.
- At most 3 prompts; a tap calls `onPrompt` with the text and nothing else: test passes 5 prompts, sees 3, and checks `onSend`, `onChange` and `onClose` were not called.
- No `onMic` no mic, no `onPhoto` no photo; with them each has a label: three tests per layout.
- Send disabled on an empty field (and on spaces only); a pasted link stays as text; offline disables the field and send and says "You're offline": tests per layout. The paste test also checks no fetch, no link, image or frame in the panel, nothing sent.
- Kit tokens only: test "no hex colour, raw palette token, px font size or px radius in tilly.tsx or in the rules added to v2.css"; the only radii are `50%` and `var(--radius-pill)`; no `font` declaration in the block (text sizes come from the `t-*` classes).
- Jacaranda only on the mark, one filled button: tests "Jacaranda is on Tilly's mark only" (the only rule with an accent variable is `.tl-mark`) and "one filled button: send, and only when there is text to send" (1 filled button in the typing stories, 0 in the others; a disabled send is grey, as KIT.md asks).
- Contrast: 21 pairs plus the field's edge, each in light and dark, pass `passesAA`; each pair is tied to the CSS declaration that sets it.
- Every button at least 44 by 44 with a name: tests "every control's rule is at least 44 by 44" and "every button in every story is one of those controls and has an accessible name"; confirmed by hit-testing in Chromium.
- Screenshots: 32 files in `.shots/pui06/` (`<width>-<state>-<light|dark>.png`). See Known limits 2 for how they were made.
- No file outside the list changed: `git diff --stat 2de7710 HEAD` shows only the files listed above.
- The hand-over says `Status: finished` and is pushed.

Known limits:
1. `pnpm turbo ...` cannot start a task in this box: pnpm puts its own shim (`~/.local/share/pnpm/.tools/pnpm/12.23.0/bin/pnpm`, a file with no `#!` line because install scripts are ignored) first on the path, and turbo cannot run it. Calling the same turbo binary directly works. Nothing in the repo is wrong.
2. `pnpm gallery:shots` only shoots the v1 gallery at 1100 wide; it does not know the v2 stories. So I took the shots with a throwaway script outside the repo: the kit's own esbuild, the browser already in this box, a file URL (no server, nothing installed). 1440 shots are 1440 by 720; 390 shots are 390 by 844 at 2x, with the sheet shown fixed over the page as a real page shows it (the stories keep it in the flow). The font is this box's fallback, not the Mac's system font, so the Mac may want to retake them.
3. At 390 the close button is on the right, because the kit's `Sheet` puts it there. KIT.md says left. In the 1440 panel header, which is mine, it is on the left.
4. At 390 Tilly's mark sits at the start of the context row, not in the header: the kit `Sheet` takes its title as text only.
5. The send button uses `--primary` / `--on-primary`, like the kit's filled `.btn`. In dark mode that is the lighter Cobalt, not the same Cobalt in both themes that KIT.md describes (`--primary-fill` is not in the web tokens).
6. `state="typing"` has no look of its own. Send lights up from the text in the field, whatever the state.
7. Offline also disables the prompts, the mic and the photo button (a prompt cannot be answered offline). The brief only named the field and send. Close and the context × still work.
8. "auto" switches to the side panel from 900 wide (`TILLY_PANEL_MIN_WIDTH`), the same switch the consumer web layout uses. The brief gave only 1440 and 390.
9. At 1440 the trap is as the brief asks: while the panel is open, Tab always leads into the panel, also after a click on the page. The page still takes clicks, scrolling and typing. To tab through the page, close with Esc.
10. Loading ("Tilly is looking") and error ("Tilly couldn't answer. Try again.") are answers the page passes as children; `TillyLine` is there for them. Answer bubbles are not part of this row.
11. The page owns the composer text and clears it after a send; the kit does not.

What is left or risky:
- One change reaches past the panel: `.p2 .sheet .sheet-h .gb.sm` now has an invisible 4px pad, so every v2 sheet's close button takes a 44 tap (it was 36). Nothing looks different. Without it this panel's 390 layout fails the 44 rule.
- `.p2 .sheet .body:has(> .tl)` uses `:has()` so the composer docks at the sheet's bottom. Browsers from 2023 on support it; on an older one the composer sits right under the answers instead.
- For a later row, not touched here:
  - `packages/tokens` (brand v2) and `packages/ui-web/src/v2/tokens.css`: add `--primary-fill` and `--on-primary-fill`; then change `.p2 .tl-send` to use them.
  - `packages/ui-web/src/v2/structure.tsx`, `Sheet`: move the close button to the left of the title (KIT.md), and let the header take a mark beside the title; then the 390 layout matches the 1440 header.
- Safari on a Mac does not focus a button on click, so "focus back to the opener" finds nothing there. `returnFocusRef` is the fix: `pui02` / `pui12` should pass the "Ask Tilly" nav item's ref.
- `pui12` should pass `top` to `TillyLayout` (the height of the sticky top nav), so the panel sticks under the nav.

## Founder said
nothing
