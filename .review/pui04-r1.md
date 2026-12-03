# Review: pui04, round 1

Reviewed: `oracle/pui04` at db9943b against `main` (task start 761daea). Report only; nothing was fixed.

Round: 1
Findings: 10
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/v2.css:417 The brief asks for a 3:1 control edge on the stepper buttons. The stepper pill is the 6% `--fill` on the sheet: its edge is 1.13:1 in light and 1.19:1 in dark, and the buttons have no edge of their own (same in packages/ui-native/src/v2/goodFor.tsx:98 and :116). The tests check the glyph on the fill instead (packages/ui-web/test/goodFor.test.tsx:346, packages/ui-native/test/goodFor.test.tsx:283): 15.7:1 and 12.4:1, and 4.8:1 and 5.3:1 when off. The hand-over says so, and KIT.md's stepper has no ring. Fix: Nilay or the kit owner decides: accept the glyph as the 3:1 mark and change the brief's words, or give the stepper pill a 3:1 ring in both kits.
2. [minor] packages/ui-web/src/v2/buzz.tsx:37 The on-photo pill (`onPhoto`; packages/ui-native/src/v2/buzz.tsx:47) is white text on the kit's 45% glass tag. Over a white photo that is 2.9:1, under the 4.5:1 the brief asks. The test checks one dark colour only (packages/ui-web/test/buzzV2.test.tsx:350, packages/ui-native/test/buzzV2.test.tsx:346). The hand-over says "keep the pill on the scrim", but the kit puts photo tags top left (packages/ui-web/src/v2/cards.tsx:39, v2.css:96) and the scrim covers only the bottom 62% (v2.css:93). I set this minor, not major: it is the kit's existing glass tag, every glass tag has it, no screen uses the pill yet, and the fix is outside this part's files. Fix: a kit task before a screen uses it: a darker glass for all glass tags (about 60% passes on pure white, by my sum) or a top scrim under photo tags; then test the worst case here.
3. [minor] packages/ui-web/src/v2/buzz.tsx:107 The buzz sheet always opens at the medium height (55% of the screen; packages/ui-native/src/v2/buzz.tsx:122). For hot and rising, "Done" and part of the footer ("Venues cannot pay for this") sit below the fold on a phone (see `.shots/pui04/web-buzz-light-390.png`). The close button stays in view and the sheet scrolls, so nothing is lost. Fix: add a `detent` prop that passes through to `Sheet`, or use `large` when there are source rows.
4. [minor] packages/ui-web/src/v2/goodFor.tsx:29 A `groupSize` outside 2 to 20, or not a whole number, is clamped and rounded for display only (packages/ui-native/src/v2/goodFor.tsx:32). I tried it: 50 shows "Groups of 20", 1 and 0 show "Groups of 2", 6.5 shows "Groups of 7". `onGroupSize` is not called, so the chip can show a number the screen does not hold. NaN, Infinity and a string show plain "Groups", which is right. Only a wrong input from the screen gets here. Fix: say in the prop note that the screen must pass a whole number from 2 to 20, or show plain "Groups" for any other value.
5. [minor] packages/ui-web/src/v2/buzz.tsx:20 The link check lets a control character from U+0080 to U+009F through (packages/ui-native/src/v2/buzz.tsx:26); the note above it says a control character inside is no link. `"https://\u0085x.example"` draws an "Open source" link that cannot open (the browser cannot read the address; on a phone the open fails quietly). It is still an `https` address: in about 50 tries (mixed case, leading spaces, tabs, new lines, NUL, zero-width and BOM characters, `//host`, `/\host`, relative paths, `javascript:`, `data:`, `blob:`, `file:`, objects, arrays) no link with another scheme was drawn, for credit links or `ticketHref`. Fix: read the address with `new URL()` and keep it only when the protocol is `http:` or `https:` and it has a host; or widen the control test to U+0080 to U+009F.
6. [minor] packages/ui-native/src/v2/goodFor.tsx:117 On the phone the stepper buttons get their 44 by 44 from a negative margin, so 4 points of each button lie outside the 36-high pill that holds them. The 44 was measured in a desktop browser through react-native-web (`.shots/pui04/native-measures.json:49`), not on a phone. Whether a phone takes taps outside the parent's box depends on the platform and the React Native version. I think it works on 0.88, but it is not proven. Fix: check it on a device or simulator, or put the buttons in a 44-high row and draw the 36 pill behind them (the way the chips hold their 34 pill).
7. [minor] packages/ui-web/test/goodFor.test.tsx:220 No test for a `groupSize` that is not a whole number or not a number, or for `value` and `groupSize` changing while the sheet is open (I tried these by hand: Done then sends the newest list with `groups` added once, and the number the person chose). No link test with a leading control character, U+0080 to U+009F, or upper-case `HTTPS://` (packages/ui-web/test/buzzV2.test.tsx:263; the same lists in packages/ui-native/test/goodFor.test.tsx:223 and buzzV2.test.tsx:256). Fix: add these cases to both kits' tests.
8. [low] packages/ui-web/src/v2/goodFor.tsx:65 A tap on the Groups chip while the sheet is already open sets the count back to the start (same at packages/ui-native/src/v2/goodFor.tsx:65). On the web only the keyboard reaches the chip behind the sheet; in `inline` mode a tap does. Fix: do nothing when the sheet is open.
9. [low] packages/ui-web/src/v2/buzz.tsx:82 Two links from the same source have the same spoken name ("Open source: City guide"; packages/ui-native/src/v2/buzz.tsx:93). Fix: add the time to the name ("Open source: City guide, 3 hours ago").
10. [low] .handover/pui04-build.md:1 The merge commit db9943b on `oracle/pui04` names the build branch, and that branch name starts with the AI vendor's name (repo rule 8, decision 146). This is the collect step, not the builder. Fix: the pipeline uses a neutral branch prefix, or the merge message leaves the branch name out before this reaches `main`.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes. Every line maps to a named `describe` in both kits.
- Builder ran the tests and lint and pasted the result: yes, as result lines for each command (lint ran inside the turbo task). The install and `pnpm turbo` forms that failed in the container are named with the form that passed.
- Self-check against the brief, with known limits: yes.

## Checks I ran

- `timeout 900 pnpm --filter @tonightly/ui-web exec vitest run test/goodFor.test.tsx test/buzzV2.test.tsx`: pass. `Test Files 2 passed (2)`, `Tests 107 passed (107)`.
- `timeout 900 pnpm --filter @tonightly/ui-native exec vitest run test/goodFor.test.tsx test/buzzV2.test.tsx`: pass. `Test Files 2 passed (2)`, `Tests 107 passed (107)`.
- Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` passed. `pnpm ... exec` started as written.
- No existing snapshot changed: the diff only adds four new snapshot files, and `git status` was clean after both runs.
- `git diff --stat 761daea db9943b -- packages/ui-native/src/buzz packages/ui-web/src/buzz packages/ui-native/gallery packages/ui-web/gallery apps services`: prints nothing.
- My own search for hex colours, `rgb(`, raw palette tokens, px font sizes and px radii in the four part files: no hit. The new CSS block uses token variables for every colour and radius.
- A throwaway probe test in the web kit (links, group sizes, changes while the sheet is open, contrast sums). I deleted it; it is not committed. Its results are in findings 1, 2, 4, 5, 7 and 8.
- Not run, as the brief says: the full suite, lint, typecheck, the old buzz tests, CI.

## Each "Done when" line of the build

| Line | Judged |
| --- | --- |
| Stories for each buzz state of the three parts, and chip states; light and dark | Met. 26 stories, same ids in both kits, each drawn in both themes. |
| Null or undefined render nothing | Met. Also an empty label and a closed sheet. |
| Pill is `primary-soft` / `primary-text`; no accent, error or warning | Met. The `onPhoto` look is the kit's glass tag instead (finding 2). |
| Pill name is `text.spoken`; line is a button with the spoken sentence plus "Where this buzz comes from"; tap calls `onOpen` once | Met. |
| Sheet content; "Get tickets" only with a ticket line and `ticketHref`; only `http:` and `https:`; no network call | Met. No other scheme could be drawn (finding 5 is a dead `https` link). |
| Row labelled "Good for", a named group, 8 occasions in order | Met. |
| Tap adds, second tap removes, several on, `onChange` gets the ids | Met. |
| One selected look with a tick, marked chosen; KIT.md wins; hand-over names the difference | Met. KIT.md "Selected" says ink fill, light text, a tick for multi-select. The hand-over names the UI plan's other words. The two documents still differ; that is for their owner, not this part. |
| Groups: sheet, steps, limits, start, Done, cancel, "Groups of 6", off with no sheet | Met. Close without Done (close button, dimmed area, Esc) calls neither; reopening after a cancel starts again at `groupSize` or 4. |
| Everything at least 44 by 44; web scroller does not clip chips | Met on the web (browser measures; the row is 44 high and the ring fits). On the phone met by layout, but the stepper is not proven on a device (finding 6). |
| Web: real buttons, visible focus; Esc closes and focus returns to the Groups chip | Met. |
| Text 4.5:1; control edges 3:1 | Text met, but for the on-photo pill on light photos (finding 2). Chosen chip edge met (16:1). Stepper edge not met as written (finding 1). |
| Both `v2/index.ts` export the same names; same prop names but `onPress` / `onClick` | Met. |
| Old `src/buzz/` unchanged and its tests pass | Unchanged: yes (diff is empty). Its tests: the builder reports a pass; I did not rerun them. |
| No hex, raw palette token, px font size or px radius in the part files or the block | Met. |
| Screenshots in `.shots/pui04/` | Met. 12 pictures and 2 measure files. I looked at the two web 390 light pictures; they match the code. |

## Scope

- Only the allowed wiring changed in old files: three export lines in each `v2/index.ts`, one `ticket` icon in each `base.tsx`, one `.gf-` / `.bz-` block at the end of `v2.css`.
- Extras beyond the brief's list, all named in the hand-over: the `initialSheetOpen` prop, the `GoodForId` and `GoodForOption` types, the two `scripts/shots-pui04.mjs` files (they keep to ports 5180 to 5189 and to 127.0.0.1).
- No secret, no personal data (fixtures are made-up sources), no hard-coded machine path, no change to `main`, no app screen uses the parts.

## The hand-over's known limits, judged

- On-photo pill on light photos: minor (finding 2), with a kit task advised before a screen uses it. Nilay may want to rank it higher; the numbers are in the finding.
- "Done" below the fold: minor (finding 3).
- KIT.md versus the UI plan on the selected look: no finding against the build. The brief says KIT.md wins and the build followed it.
- Stepper control edge: minor (finding 1). It needs a decision, not a code fix by the builder alone.
