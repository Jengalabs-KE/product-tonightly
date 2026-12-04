Round: 1
Reviewed: origin/oracle/plmin6 at 96d15c79 (diff against origin/main, fork point 801de84d). Part hand-over: .handover/plmin6-fix1.md.
Reviewer: opus, effort high, fresh session.
Findings: 8
Blockers: 0
Majors: 1

1. [major] .handover/plmin6-fix1.md ("Tests run and result") The round was not fully earned. The brief asks the builder to run lint on what the diff touches and paste the output. The hand-over pastes tests and typecheck, but no lint. I ran it and it is clean (see Tests), so the code is fine and only the evidence is missing. Fix: paste the lint lines (`pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native lint` and `pnpm --filter @tonightly/mobile exec eslint scripts/store-shots test/store-shots.test.ts`) in the hand-over.
2. [minor] packages/ui-web/src/buzz/buzz.test.tsx:73 The new link tests for finding 10 never run in the normal test command. They sit under `src/buzz`, which only runs with `--config src/buzz/vitest.config.ts`. The package's `test` script is `vitest run`, and its config includes `test/**` only. Checked: `vitest list src/buzz/buzz.test.tsx` with the default config lists nothing. So `pnpm test` and turbo would not catch the link check breaking. Fix: move the two tests into `packages/ui-web/test/buzzV2.test.tsx` (needs that file on the list), or add `src/buzz/**` to the default include.
3. [minor] apps/mobile/scripts/store-shots/run.mjs:68-75, :97-98 (findings 1 and 3) The input placeholder and value check and the "could not scroll" throw have no test. So the build's "each code fix has a test that failed before it" is not met for these two. The builder says so. But `visibleText` and `scrollNearTop` are plain DOM functions, not browser-only. Fix: export them and add one jsdom test each: an input whose placeholder holds a forbidden word is reported, and `scrollNearTop` returns false when no parent scrolls. Then the throw stays tied to that result.
4. [minor] packages/ui-web/src/v2/tilly.tsx:244-257 The focus fix can pull focus from the page into the panel. `lastFocus` is never cleared when focus leaves the panel. Confirmed with a scratch test (not committed): panel mode, focus in the field, then focus leaves to the page body (a click on plain page text), then the state turns offline. Focus moves to Tilly's Close button, though the person was on the page. The same happens when the page clears the text after the person has left the panel. The builder's test "a click outside that leaves focus on the page" covers only a click on a focusable page control. Fix: clear `lastFocus` when focus leaves the panel for something outside it (focus-out with a `relatedTarget` outside, or null). Add that case as a test.
5. [low] apps/mobile/test/store-shots.test.ts:229 The world test removes the whole `credits` array before it looks for "made-up" and "fixture". The place page prints `attribution ?? source` (src/features/place/PlaceScreen.tsx:162, :217). Today the attribution is "Venue records", checked by running the world, so the screen is fine. But if the attribution went missing, "Sources: fixture" would show and this test would still pass. Fix: drop only the `source` and `licence` keys of each credit, and keep checking `attribution`.
6. [low] apps/mobile/scripts/store-shots/run.mjs:117-121 With `--screen` or `--device`, the run now deletes every other picture in each run device's folder. Those can be good pictures from an earlier full run. Folders of devices not in the run are left as they were and unchecked. This fails safe, but the option notes at the top of cli.mjs do not say it. Fix: one line in the cli.mjs header: "a run clears every picture it does not write in each device folder it runs".
7. [low] apps/mobile/scripts/store-shots/config.mjs:75 `/\+?254\s?000/` misses the local form of a fake number, `0000…`, which is how SquareUp prints a pay-to number (src/features/night/screens/SquareUp.tsx:518). None of the seven screens shows it today. Fix: if a pay-to screen is ever added, add `/\b0000\s?\d{3}\s?\d{3}\b/` with a test case.
8. [low] packages/ui-native/src/v2/goodFor.tsx:103 The native stepper pill is now 108 wide (row 44+28+44, pill inset 4 each side). The web kit's pill is 96 (v2.css:470: padding 2, buttons 32 visible). The icons are now 72 apart on the phone and 60 on the web. The hand-over names the six snapshot updates but not this visible change. Fix: name it in the hand-over, or narrow the web gap to match, in a kit task.

Check of each listed finding against the code:
- 1 fixed (regexes and test); the input part has no test (finding 3 above).
- 2 fixed: stale PNGs in run device folders are deleted first (`stalePngs`, tested). See finding 6 above.
- 3 fixed: throws when nothing scrolls; no test (finding 3 above).
- 4 already fixed on main: confirmed, TrendingNow.tsx:39-41 hides the strip only when both kinds are empty.
- 5 left: correct, apps/site/src/pages/privacy/app.astro is off the list. Still open.
- 6 fixed: world routes and the server's path guard are tested, and the tests pass. See finding 5 above.
- 7 fixed: buttons are whole 44 by 44 in a 44-high row, test fails on the old negative margin. Not checked on a device (named). See finding 8 above.
- 8 left: correct, needs v2.css. Still open.
- 9 left: correct, needs native buzz and the parity test. Still open.
- 10 fixed on the web (C1 range plus `new URL()`), tested, but the test does not run by default (finding 2). The native copy at packages/ui-native/src/v2/buzz.tsx:26 is still open (off the list, named).
- 11 fixed as a prop note on both kits: correct, the behaviour is unchanged and existing tests expect the clamp.
- 12 fixed: page modal, page field and "/" cases, tested.
- 13 fixed: chip ×, send after clear, offline, tested in both layouts. See finding 4 above.
- 14 left with a comment at the top of tilly.tsx: correct, KIT.md, README and structure.tsx are off the list. Still open.

The build's "Done when":
- Every numbered finding has one line in the hand-over: met (1 to 14 each have a line).
- Each code fix has a test that failed before it and passes now: partly met. Findings 1 (input part) and 3 have no test, and the finding 10 test is outside the default run (findings 2 and 3 above). The finding 11 note names its source.
- No existing test weakened, changed expectations named: met. The native contrast test now reads the pill's fill and height and also checks the 44 row; six native snapshots updated; both named. No assertion was removed.
- Only listed files changed, commands pass, `Status: finished` pushed: met. The diff touches only the listed files and the part's hand-over. The commands pass (below). Lint was not shown in the hand-over (finding 1).

Rules: no secrets, personal data or hard-coded home paths in the diff. No workflow files touched, no GitHub Actions. `main` not changed. No vendor name in the changed code or comments.

Tests run here (each with timeout 900, from a fresh `pnpm install --frozen-lockfile --config.strict-dep-builds=false`; built first: @tonightly/fixtures, analytics, geo, huddle-engine):
- apps/mobile `vitest run test/store-shots.test.ts`: "Test Files  1 passed (1)", "Tests  30 passed (30)". The two new world and server tests ran and passed (verbose run).
- packages/ui-native `vitest run test/goodFor.test.tsx`: "Test Files  1 passed (1)", "Tests  40 passed (40)".
- packages/ui-web `vitest run --config src/buzz/vitest.config.ts` (src/buzz/buzz.test.tsx): "Test Files  1 passed (1)", "Tests  11 passed (11)".
- packages/ui-web `vitest run test/tilly.test.tsx`: "Test Files  1 passed (1)", "Tests  129 passed (129)".
- Typecheck: ui-web and ui-native pass. Mobile passes once analytics, geo and huddle-engine are built (it fails before that, on those missing packages only).
- Lint: ui-web and ui-native `eslint .` pass; mobile `eslint scripts/store-shots test/store-shots.test.ts` passes with no output.
- Not run: the store-shot run itself (needs a web build and Chromium; out of scope), and no device check of the native stepper.
- Scratch probe for finding 4: a test file outside the repo, run against packages/ui-web with its own config. It fails as described: focus goes to the "Close" button. Not committed.

Tests: pass
Verdict: fix needed (one major, which is evidence only: paste the lint output. Minors 2 to 4 are worth a fix round too.)
