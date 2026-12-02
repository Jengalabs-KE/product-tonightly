# Review g3disc, round 3

Branch `oracle/g3disc` (a33b266) against `main` (3b27c12). Reviewer: fresh session, opus, effort high. I did not write this code.
Scope: the fix diff since round 2 was collected (c2a519d..a33b266, one commit 00bd0ca). It changes `screens-discover.js` (2 rows) and adds `tests/prototype-discover.test.mjs`.

## Was round 3 earned (decision 144 (6))

- Definition of done: yes. The brief's "Done when" is quoted in the review brief, with one test for each item.
- Full tests and lint, output pasted: **no**. Fix2 ran its own 2 `node:test` cases, `node --check`, shoot.py and check-kit. It pasted one-line summaries, as round 2 finding 20 had already flagged. It added a file to the `@tonightly/tests` workspace package but did not run that package's lint, typecheck or test. It looked only at `filters-light.png` and says "Menu shots not individually viewed". The bug in finding 1 is on the menu. This is finding 2.
- Self-check with known limits: yes.

## Earlier blockers and majors

- Round 1 majors 1 to 5: still fixed. Fix2 touched only two rows, both away from those screens. Round 2 checked these in the shots.
- Round 2 major 1, filters half: **fixed**. "Hide places that can't confirm" is on and locked. Its sub-line says "On because Peanuts is set to Severe · change in Tune Tilly", and the row links to `allergies`. I saw this in light and dark. The test checks the row string.
- Round 2 major 1, menu half: **only partly fixed**. The kebab is hidden and counted. But the screen's numbers still say that 5 unconfirmed dishes are shown to a user with a Severe allergy (finding 1).
- `02-discover.md` menu blocker (contradictory allergy copy): the contradiction is gone. But the menu now shows no unconfirmed dish at all, so the fixed look is no longer on any screen (finding 3).

Round: 3
Findings: 7
Blockers: 0
Majors: 2
1. [major] design/prototype-v2/screens-discover.js:297-298 (menu): the venue banner says "36 of 42 dishes confirmed. The other 6 say 'not confirmed'". The hidden line says "8 dishes hidden: 7 with peanuts or shellfish, 1 not confirmed (Peanuts is set to Severe)". Peanuts is Severe ("even traces"), so every unconfirmed dish should be hidden. Read together, the two lines tell the user that 5 unconfirmed dishes are still shown to them. That is the same Severe-allergy rule round 2 finding 1 asked to enforce, now got round on the main menu. A developer building from this screen would hide 1 unconfirmed dish in 6. The fix2 test only checks that the string exists. Fix: hide all 6, as in "13 dishes hidden: 7 with peanuts or shellfish, 6 not confirmed (Peanuts is set to Severe)" (fix the overlap if some are both). Or change the banner so the numbers agree. Assert the two counts agree in the test.
2. [major] .handover/g3disc-fix2.md: round 3 was not fully earned (decision 144 (6)). There is no lint run and no raw test output, only summaries. That was the second time after round 2 finding 20. Fix2 added `tests/prototype-discover.test.mjs` to a workspace package and did not run that package's lint, typecheck or test. Only 1 of the 76 shots was looked at, and the menu, where finding 1 sits, was not looked at. Fix: the next fix part runs `pnpm turbo run lint typecheck test --filter='...[origin/main]'` (or the `@tonightly/tests` lint, typecheck and test), pastes the raw output, and looks at every changed screen in light and dark.
3. [minor] design/prototype-v2/screens-discover.js:279-284, 296 (menu): the only unconfirmed dish is gone, so no screen shows how an unconfirmed dish looks. The audit blocker's fix was no allergen chips, only "Allergens not confirmed · Ask the venue". The `confirmed: false` branch of `dish()` is now dead code. The screen name still says "unconfirmed dishes show no allergen chips". Fix: show the kebab, marked "not confirmed", in a "Show them" state or a crew-only view (for example a `menu-shown` variant). Or rename the screen and keep one example elsewhere.
4. [minor] tests/prototype-discover.test.mjs: no runner runs it. `tests/vitest.config.ts` includes only `unit/**/*.test.ts`, so `pnpm test` skips it, and it runs only by hand with `node --test`. It also greps the source for strings, so it would still pass if the row stopped rendering. It is a file outside the group's list in GROUPS.md (`screens-discover.js`, `styles-discover.css`), and the Done-when says no file outside the list changes. Fix: move the check next to the prototype (for example `design/prototype-v2/`) or have Nilay approve it in `tests/`. Wire it into a runner, and render the screen to check the switch is `.sw.on.dis`.
5. [low] design/prototype-v2/screens-discover.js:183 (filters): the locked row is a link to allergies but has no chevron. The switch has no lock cue. In dark mode the dimmed switch (opacity 0.4, grey thumb) reads as half on. Fix: add `chev: true` or a lock glyph. KIT REQUEST: a locked-switch look that still reads as on.
6. [low] .handover/g3disc-fix2.md: the fix part ran Sonnet medium again. GROUPS.md says fix rounds use an Opus designer (repeat of round 2 finding 20). Fix: launch fix parts on the model GROUPS.md names.
7. [low] merge commits on oracle/g3disc ("Merge claude/g3disc-…") and the part branch names name the AI vendor. CLAUDE.md rule 8 and decision 146 forbid this. The orchestrator sets them, not this group. Fix: the orchestrator uses neutral part branch names and merge messages.
Tests: pass   (`node --test tests/prototype-discover.test.mjs`: 2 pass, 0 fail. The `@tonightly/tests` package: `eslint .` exit 0, `tsc --noEmit` exit 0, `vitest run` 23 of 23 pass (the new file is not among them). `node --check screens-discover.js` ok. `check-kit.sh --list | grep -c discover` = 0. Playwright opened all 38 discover ids in light and dark: 0 page errors, 0 console errors, 0 failed local files. Every data-go target in the file is a known screen (allergies, collection, diet, event, explore, filters, menu, new-plan, perm-location, place, right-now, search, take, taste, tonight, weekend). I looked at filters (middle and end) and menu (top and end) in both themes. The full turbo run across the repo was not run, because the branch changes only the prototype and the tests package. The board render was not re-run.)
Verdict: fix needed

## Scores of the changed screens

| Screen | Score | Why |
| --- | --- | --- |
| filters | 9 | The Severe setting now drives the switch, says why and links back; the locked look needs a cue (finding 5) |
| menu | 8.5 | Safe-for-you rows are clear, but the hidden count leaves 5 unconfirmed dishes showing for a Severe user (finding 1), and the unconfirmed-dish look is gone (finding 3) |

Round 2 findings 2 to 19 (minors and lows) were left on purpose by fix2 (majors only). They stand as open items.

## What happens next

This is round 3 of a large build, and it still finds 2 majors. Under decision 144, Nilay is told. Each major gets one fix and one targeted check (`.review/g3disc-c1.md`). Finding 1 is a two-line copy fix plus a test assert. Finding 2 asks the fix part to paste raw lint and test output.
