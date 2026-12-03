Status: finished
Model and effort I ran as: sonnet, medium
What I did: Set `--gutter: var(--space-gutter)` on `.p2 .plw-sheet` in plan.css, after the card rule that zeroes it. Added a stylesheet test that failed before the fix.
The shot script now draws the open pitch sheet at 390 (light and dark) by default; I committed those two PNGs.
Files changed: apps/web/src/consumer/plan/plan.css, apps/web/src/consumer/plan/_tests/kit-only.test.ts, apps/web/src/consumer/plan/dev/shots-plwplan.mjs, .shots/plwplan/x-plan-pitch-search-390-light.png, .shots/plwplan/x-plan-pitch-search-390-dark.png, .handover/plwplan-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`: pass. "Test Files  5 passed (5)", "Tests  281 passed (281)".
- `./node_modules/.bin/turbo run lint typecheck --filter=@tonightly/web`: pass. "Tasks:    6 successful, 6 total".
- New test failed first ("1 failed | 52 passed (53)") and passes now.
- `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs`: "26 screenshots"; only the two new PNGs changed in git, the other shots are byte-identical.
- Before the shots would run I had to build `@tonightly/ui-web` and `@tonightly/payments`, and run the install once for typecheck (missing built packages in a fresh container, not caused by this change).
Self-check against the brief:
- Non-zero kit gutter inside a card: the new test in kit-only.test.ts checks the sheet's `--gutter` rule comes after the card's zeroing rule. Both rules have the same specificity, so the later one wins. The shots confirm it.
- 390 light and dark: I looked at both shots. Search field, Search button, note field, notice, result rows and the Close button all sit about 16px from the edges. Both PNGs are committed.
- 1440: I looked at the `--all` drawing (kept in the scratch folder, not committed). Close sits about 16px from the right edge, not on it. The content column is centred at 680px.
- Other sheets: in the `--all` drawing, "Call the plan off?" at 390 keeps its gutter (text and buttons about 16px in). The leave/confirm view (`x-plan-itson-confirm`) draws as a full page, so there is no sheet to check there.
- Kit variables only: kit-only.test.ts passes (no px, no hex added).
- Tests, lint, typecheck: pass, with the count lines above.
Known limits: none. At 1440 the pitch shot is looked at only, not committed, as the brief says.
What is left or risky: nothing.

## Founder said
nothing
