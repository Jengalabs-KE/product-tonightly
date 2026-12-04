Status: finished
Model and effort I ran as: sonnet, medium
What I did: The Hidden row now takes focus with `focus({ preventScroll: true })`, and only if Undo itself had focus as the 5 seconds ended (a ref set by Undo's onFocus, cleared by its onBlur).
A blur that comes from Undo being removed (button no longer connected) does not clear the ref, so the real removal path works whether or not the browser fires blur.
Added three tests (preventScroll call, other control keeps focus, focus left Undo to the body) and ran lint.
Files changed: packages/ui-web/src/v2/exploreCard.tsx, packages/ui-web/test/exploreCard.test.tsx, .handover/plmn16-fix2.md
Wiring files touched: none
Tests run and result:
- `pnpm exec vitest run test/exploreCard.test.tsx`: pass. "Test Files 1 passed (1)", "Tests 168 passed (168)"
- `pnpm exec tsc --noEmit`: pass (exit 0, no output)
- `pnpm exec eslint src/v2/exploreCard.tsx test/exploreCard.test.tsx`: pass (exit 0, no output, no warnings)
Self-check against the brief:
- Focus on Undo as time ends moves to the row with preventScroll: test "when the time ends with focus on Undo..." and new "the Hidden row takes focus without scrolling the page (preventScroll: true)" (focus called on the row with exactly `{ preventScroll: true }`).
- Focus on another control stays: new test "focus on another control stays there when the time ends". On the old code this one also passed (the body check already covered it); it is a guard.
- Focus moved from Undo to the body: new test "if focus left Undo for the page before the time ends, the row does not take it" (fails on the old code).
- Rules block (lines 13 to 166) untouched; parity test is in the 168 passing tests.
- Typecheck and lint pass (above).
Known limits: jsdom does not scroll or fire blur on removal, so the "no scroll" and "blur on removal" paths are covered by the preventScroll argument check and the isConnected guard, not by a real browser run. Safari blur behaviour is not tested.
What is left or risky: nothing. A fresh reviewer follows.

## Founder said
nothing
