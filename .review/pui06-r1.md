Round: 1
Findings: 7
Blockers: 0
Majors: 0

Reviewed: `git diff 2de7710a...2eea2056` (oracle/pui06 against main), against the pui06-panel brief and the UI plan row pui06.

Was round 1 earned (decision 144 (6))? Yes. The builder's hand-over has a definition of done with a named test for each edge case, the lint, typecheck and test run with count lines (765 passed, 3 tasks successful) and the build, and a line-by-line self-check. Its known limits are honest, and they match what I found in the code.

Does it do what the goal says? Yes. At 1440 the panel is a 400-wide `aside` in one flex row with the page. It is sticky, with no scrim and no fixed position, so it pushes the page. At 390 the same body sits in the kit `Sheet` (a modal dialog named "Tilly", medium height). It has the context chip, a tray of at most 3 prompts, the answers log and the composer. Mic and photo show only when the page passes a handler. "/" opens the panel, but not in fields, editable elements, or with Ctrl, Alt or Meta held. Esc closes it, Tab is trapped inside, and focus goes back to the opener. Nothing is sent without a tap. No personal data, no hard-coded paths, no workflow change. I found nothing extra beyond the shared close-button tap pad (finding 7).

1. [minor] packages/ui-web/src/v2/tilly.tsx:151 and :160 — At desktop width the panel's Esc and Tab handlers listen on the whole document, but the page stays in use beside the panel. So Esc pressed anywhere on the page closes Tilly too. That includes Esc in a page search field, and Esc that closes a page's own kit `Sheet` (the kit `Sheet` does not call `preventDefault`, so the `defaultPrevented` check does not help). If the page opens a modal over itself while Tilly is open, Tab inside that modal is pulled into the Tilly panel behind it, which breaks the modal's own `aria-modal` promise. The "/" shortcut also opens Tilly while another modal is open. No page uses the panel yet, but `pui12` will put it beside real pages. Suggested fix: in panel mode, skip Esc, Tab and "/" when the event target is inside another open `[aria-modal="true"]` dialog. Also consider closing on Esc only when focus is inside the panel or on the page body, not in a page field. Add one test for each case.
2. [minor] packages/ui-web/src/v2/tilly.tsx:240, :265, :258 — A focused control that disappears or becomes disabled sends focus to `document.body`. This happens in three cases: the chip's × after `onClearContext` removes the chip; send, when a keyboard user presses it and the page clears the text (the brief says the page does this), so send becomes disabled; and the field, send, mic or a prompt when the state turns "offline" while the control has focus. A screen-reader user loses their place. The trap only brings focus back on the next Tab. Suggested fix: after the × is used, move focus to the field. When the focused control becomes disabled (state or value change), move focus to the field, or to the close button when offline. Add a test for each case.
3. [minor] packages/ui-web/src/v2/tilly.tsx:272 (kit `Sheet`, packages/ui-web/src/v2/structure.tsx:154-157) — At 390 the close button is on the right, and Tilly's mark is in the context row, not in the header. The brief and KIT.md ask for "grabber, close on the left, 'Tilly' centred" with the mark. The builder names this in the hand-over (known limits 3 and 4). `structure.tsx` was outside this row's files, so this is a doc mismatch, not a builder error. Suggested fix: a later row moves the `Sheet` close button to the left and lets the header take a mark. Until then, KIT.md or the README should say the web sheet differs.
4. [minor] packages/ui-web/src/v2/tilly.tsx:255 — The `role="status"` note is mounted together with its text ("You're offline", "Listening…"). Screen readers often do not announce a live region that appears with its content already in it. So going offline, or starting to listen, while the panel is open may be silent. Suggested fix: always render the status element (empty when there is nothing to say) and change only its text. Add a test that the element exists in the idle state.
5. [low] packages/ui-web/src/v2/v2.css:446 — Send uses `--primary` / `--on-primary`. In dark mode that is the lighter Cobalt, not the `--primary-fill` that KIT.md names for the one filled button. The builder names this (known limit 5), and the token is not in the web tokens yet. Suggested fix: add `--primary-fill` / `--on-primary-fill` to the v2 web tokens in a later row and switch `.p2 .tl-send` to them.
6. [low] packages/ui-web/src/v2/tilly.tsx:240 — The chip's × is drawn even when the page passes no `onClearContext`. It is then a focusable button that does nothing, and it is still in the Tab order. Suggested fix: render the × only when `onClearContext` is given, or make the prop required whenever `context` is set.
7. [low] packages/ui-web/src/v2/v2.css:450-451 — The invisible 4px tap pad on `.p2 .sheet .sheet-h .gb.sm` changes every v2 sheet, not only Tilly's. It is harmless and needed for the 44 rule, and the builder names it in "What is left or risky". But it sits inside the "Tilly panel (pui06)" block, where the next person will not look for a kit-wide rule. Suggested fix: move those two selectors next to the `.p2 .gb.sm` rule (line 81), or add a comment there.

Tests run (each wrapped in `timeout 900`, through the heavy-test gate):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (esbuild and sharp builds awaiting approval, as known).
- `pnpm --filter @tonightly/ui-web exec vitest run test/tilly.test.tsx test/v2.test.tsx`:
  ```
   Test Files  2 passed (2)
        Tests  420 passed (420)
  ```
  `v2.test.tsx` is included because its snapshot file is in the diff. The snapshot diff has 0 removed lines; it only adds the 32 Tilly stories.
- `pnpm --filter @tonightly/ui-web typecheck` (`tsc --noEmit`): pass, no errors.
- `eslint` on `src/v2/tilly.tsx`, `src/v2/stories.tsx`, `src/v2/index.ts`, `test/tilly.test.tsx`: pass, no output.
- Not run: a real-browser check of focus, Tab and Esc (this review used jsdom tests and code reading; the builder reports 34 of 34 Chromium checks). Not run: the whole ui-web suite and the build. Not run: CI (rule 11).

Tests: pass
Verdict: minors only
