Status: finished
Model and effort I ran as: sonnet, medium
What I did: Ran lint and typecheck for ui-web, ui-native and mobile (after building the mobile dependencies). All passed.
Pasted both outputs into `.handover/plmin6-fix1.md` under "Tests run and result", and replaced the "fails on other files only" line with the real result.
Ran the four targeted test commands. No code changed.
Files changed: .handover/plmin6-fix1.md, .handover/plmin6-fix1a.md
Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native --filter @tonightly/mobile lint`: pass ("packages/ui-web lint: Done", "packages/ui-native lint: Done", "apps/mobile lint: Done").
- `pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native --filter @tonightly/mobile typecheck`: pass ("packages/ui-native typecheck: Done", "packages/ui-web typecheck: Done", "apps/mobile typecheck: Done").
- apps/mobile `npx vitest run test/store-shots.test.ts`: pass, "Test Files 1 passed (1)", "Tests 30 passed (30)".
- packages/ui-native `npx vitest run test/goodFor.test.tsx`: pass, "Test Files 1 passed (1)", "Tests 40 passed (40)".
- packages/ui-web `npx vitest run test/goodFor.test.tsx test/buzzV2.test.tsx test/tilly.test.tsx`: pass, "Test Files 3 passed (3)", "Tests 236 passed (236)".
- packages/ui-web `npx vitest run --config src/buzz/vitest.config.ts`: pass, "Test Files 1 passed (1)", "Tests 11 passed (11)".
- The store-shots browser run was not run (needs a web build and Chromium).

Self-check against the brief:
- Fix1 hand-over holds lint output for all three packages, passing: yes, the diff against origin/oracle/plmin6 shows it.
- It holds typecheck output for all three, passing, and no longer says the mobile typecheck fails: yes, same diff.
- Targeted tests pass with count lines pasted: yes, above.
- Findings 2 to 7: one line each below.
- This file says Status: finished and is pushed.

Findings left as they are (review round 1 numbering):
- 2 (minor): the buzz link tests sit in `packages/ui-web/src/buzz/`, which the package's own `vitest run` never finds. Left; fix is to move them into `test/buzzV2.test.tsx`.
- 3 (minor): the store-shots world test drops all of `credits`, so `attribution` is never checked. Left; fix is to strip only `source` and `licence`.
- 4 (minor): the two run.mjs browser fixes (input placeholder/value read, scroll throw) have no test. Left; fix is to move them into a module without Playwright and test them in jsdom.
- 5 (low): the native stepper pill is 108 wide, the web one is 96. Left; fix is `marginHorizontal: -6` on the number's box.
- 6 (low): the stale-picture clean-up is silent and differs by flag. Left; fix is to log the names removed and document it in the script header.
- 7 (low): Tilly pulls focus to the close button when the person clicked a blank part of the page. Left; fix is to clear `lastFocus` on focusout outside the panel, with a test.
- Open note from the review: the privacy page wording (`apps/site/src/pages/privacy/app.astro`, lines 74-75) is a public statement that is not true today and should be done next.

Known limits: No code was changed, so nothing new was tested beyond the listed commands. `pnpm install` and the dependency build changed no tracked file.
What is left or risky: findings 2 to 7 above, the privacy page wording, and the native copy of the buzz link check.

## Founder said
nothing
