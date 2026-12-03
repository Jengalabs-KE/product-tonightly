# Review: pex40, round 1 (check of the Explore kit parts)

Reviewed: `git diff 608f8257 f31c33a5` on `origin/oracle/pex40-build-mac`. The tip is still f31c33a5.
Reviewer: a fresh session that did not write this code. Model fable, effort high. Report only; nothing fixed.

Short answer: the five parts are there, in both kits, with the same names and props, and all tests pass. Two things need a fix part before the screens use them. The reason filter lets personal reasons through unless the caller marks each one. And on the web the kind chips are 36 high, not 44.

Round: 1
Findings: 15
Blockers: 0
Majors: 2
1. [major] packages/ui-native/src/explore/model.ts:54 (same line in ui-web) The reason filter fails open. It trusts only the `personal` and `sensitive` flags and never reads the code. The spec's reply (part 3) sends a reason as a code and a sentence, with no flag. So `friends.going` or `taste.matches`, passed straight from the reply, is drawn on a shared screen and with personalisation off. `shared` left out counts as "not shared"; `personalised` left out counts as "on". Fix: also work out "personal" from the code (`taste.*`, `friends.*`, `distance.minutes`); treat a reason with no code or an unknown code as personal; make `shared` fail closed (a required prop, or default true); add a test for each.
2. [major] packages/ui-web/src/explore/ExploreParts.tsx:74 On the web every kind chip is 36 high to tap, not 44. Measured in a headless browser at 390 wide: 36 in this row, 44 in a plain `tn-chips` row. `tn-chips-scroll` scrolls sideways, so the row clips the chip's 4px tap padding above and below. The plan row's done line (taps at least the kit's minimum) is not met for 11 controls in every chip state, and the build's test passes it. Fix: one line in `kit.css` (`.tn-chips-scroll { padding: 0.25rem 0; margin: -0.25rem 0; }`), so the fix part needs `kit.css`; or give the chips row its own padding in KindChips. Add a browser check of real tap height.
3. [minor] packages/ui-web/src/explore/ExploreParts.tsx:20 and :182 The small links are 44 high only by a negative margin, so stacked source lines overlap. Measured in the why sheet: with two sources the first "Open source" link is 38 high. With three short lines of the same length each link but the last is 25 high, and a tap on the lowest 4px of one link's words opens the next source. Native uses the same idea (18 high plus 13 of hitSlop each side, rows 8 apart), so check it on a device. Fix: give each source row real height (44), or make the whole row the link.
4. [minor] packages/ui-web/src/explore/ExploreParts.tsx:131 and packages/ui-native/src/explore/ExploreParts.tsx:133 The source link is used as given, with no check that it is http or https. On the web React 19 itself blocks `javascript:` (the kit does not), and `data:` and other schemes pass. On native `Linking.openURL` opens any scheme, including `tel:` and app deep links, and its failure is not caught. Fix: one `safeHref()` in `model.ts` that keeps only `http:` and `https:`; no link otherwise; catch the openURL error. A test with `javascript:`, `data:` and `tel:`.
5. [minor] packages/ui-native/src/explore/model.ts:17 (same in ui-web) The ten kind labels match the spec word for word, but the ids are the builder's own (`sights-culture`, `games-fun`). The spec's only example of such an id is `sights_and_culture` (Ask 5, line 601). KindChips hands these ids to the screen, which sends them as `categories`. Fix: use the spec's form for the six two-word kinds, or have the spec list the ten ids and test against it.
6. [minor] packages/ui-native/src/explore/model.ts:7 (same in ui-web) Each window's meaning is fixed words in the kit ("17:00 to 05:00", "Friday 17:00 to Sunday midnight") and is read out as the button's label. The spec keeps these times in settings per city, moves the weekend for a holiday and lets a city set its weekend days. A screen-reader user is then told times the screen does not use. Fix: let the screen pass the meaning (from the reply's window label), or keep times out of the label.
7. [minor] packages/ui-native/src/explore/model.ts:45 and :60 (same in ui-web) The check time is ready-made words (`checked?: string`). The kit cannot tell a future or broken time, and a raw date string is drawn as given. The stories say "2h ago"; the spec's ages are "2 hours ago", "yesterday", "on 4 Nov" (part 4). Each screen will write its own age words. Fix: take a time, and add one `ageText()` in `model.ts` with the spec's words; leave a future time out.
8. [minor] packages/ui-web/src/explore/ExploreParts.tsx:39 The web time switch is a radio group with no arrow keys: every option is its own Tab stop. The kit's other radio group (Huddle) and its segmented control move with the arrow keys and have one Tab stop. Fix: reuse the kit's arrow-key helper.
9. [minor] packages/ui-native/test/explore.test.tsx:183 and packages/ui-web/test/explore.test.tsx:188 The 44 tests read words, not sizes. Native: a text scan for `slopFor(` or `minHeight: TAP_MIN`; a 30-point control with `hitSlop={slopFor(44)}` passes, and so does one whose parent clips the slop. Web: reads the inline `min-height` or a kit class name; it passed the 36-high chips (finding 2) and the 25-high links (finding 3), and it does not look at `[role=button]`, `[role=link]` or the small chip and button sizes. Fix: measure real tap height in a browser for the web kit; for native, check that the number given to `slopFor` is the control's own height.
10. [low] packages/ui-native/test/explore.test.tsx:17 and packages/ui-web/test/explore.test.tsx:17 and :36 The coverage test does not name four states: three reasons (the "only two shown" rule), the shared screen, the sheet with personalisation off, the source line with no link. Deleting those stories would not fail it. On the web the "light and dark differ" test passes on the `data-theme-name` attribute alone. Fix: name every story id; compare a colour, not the whole markup.
11. [low] packages/ui-web/src/explore/ExploreParts.tsx:21 and :49 Text sizes are written in the parts, not taken from the kit. "Why this?" and "Open source" are 13px bold beside 12px kit caption text (native uses the kit caption for both). The time switch is weight 700; chips beside it are 600. Fix: use `var(--type-caption)` and the chip's font, in `kit.css` classes once the fix part may touch it.
12. [low] packages/ui-native/src/explore/ExploreParts.tsx:189 and packages/ui-web/src/explore/ExploreParts.tsx:185 The personalisation switch is always drawn, also with no `onPersonalisedChange` (a switch that does nothing) and on a shared screen. Fix: hide or disable it then.
13. [low] packages/ui-native/src/index.ts:37 and packages/ui-web/src/index.ts:34 `ExploreSourceLine` is a second source line with the same props as the kit's `SourceLine`. Only the words differ ("Found on X, checked Y" against "Found on X · checked Y"). One app will show both. Fix: one component with one wording; say which in the spec.
14. [low] packages/ui-web/src/explore/ExploreParts.tsx:39 and packages/ui-native/src/explore/ExploreParts.tsx:32 The six options are 591 wide on a 390 screen and the chosen one is not scrolled into view. With "This weekend" or "Pick a day" chosen, the chosen option starts off screen. Fix: scroll the chosen option into view on first draw.
15. [low] .handover/pex40-build.md:4 and :23 The hand-over says 17 stories. There are 21 in each kit (6 windows, 5 chip, 5 why line, 2 sheet, 3 source line), which is what gives its 42 snapshots.
Tests: pass
Verdict: fix needed

## Was round 1 earned?

Yes, all three.
- A definition of done with a test per case: the plan row's done line, and the hand-over's self-check, which sets a test beside each line of its brief. The build brief itself is not in the repo, so I judged from the hand-over.
- The builder ran test, typecheck and lint for both kits and pasted the count lines.
- The self-check and six known limits are there.

## The build hand-over's claims, one by one

| Claim | True? | Shown by |
| --- | --- | --- |
| Five parts, same names and props in both kits | True | `index.ts` of both kits; the "same props" test (compares prop names and which are optional, not their types) |
| `model.ts` is byte-identical in both kits | True | `cmp` of the two files prints nothing. The test (native `explore.test.tsx:219`, web `:226`) really reads both files and compares them, so a drift fails in both kits |
| Windows match the spec | True for ids and labels | Request field `window` (spec line 197) and line 5. D5 (a) lists five; the spec adds Tomorrow; the build follows the spec. The fixed "means" words: finding 6 |
| Ten kinds match the spec | Labels true, ids not | Finding 5 |
| 17 stories per kit | Not true: 21 | Finding 15. Every state the claim lists has a story |
| Each story snapshotted light and dark, 42 new snapshots, no old one updated | True | 42 entries in each new snapshot file; my test run left the checkout clean. Native snapshots carry real light and dark colours. Web snapshots differ by the theme class, which is how the web kit themes |
| Every tap at least 44, native | Not proven | The test reads words (finding 9). Needs a device (see Not checked) |
| Every tap at least 44, web | Not true | Findings 2 and 3, measured |
| Why line shows at most 2 reasons; sheet shows all | True | Tests at `explore.test.tsx:94` and `:128` (same lines in both kits). The first two that pass the filter are kept, in the order given, which is the spec's order if the server sends it |
| Source line shows source, link and check time when present | True | Tests at `:161` and `:166` |
| Sensitive facts never drawn; personal reasons drop out when shared or off | True only if the caller sets the flags | Finding 1 |
| Counts 735 and 682; typecheck and lint pass | True | Below |

## The disclosed limits, judged

- Exported as `ExploreSourceLine`: the name is fine. Two source lines with different words is finding 13.
- Stories not in the Gallery page or screenshot list, no screenshots: fine for this part's file list. But nobody has seen these parts drawn, and findings 2 and 3 show in a browser at once. Do it before the screens.
- Placeholder switch words passed by props: fine. D7 allows building before the words are approved.
- Not run on a device or simulator: fine for a kit part. Listed under Not checked.
- No "Today's daytime is over" notice and no day picker: fine; they belong to the screen. Note that the kit has no day picker yet.
- Inline styles on the web because `kit.css` was outside the files: this is the root of findings 2, 3 and 11. The fix part should have `kit.css`.

## Other checks

- Nothing extra: the diff touches only the two `explore/` folders, the two `index.ts` export blocks, the two test files, the two new snapshot files and the hand-over.
- Roles and labels: every control has one. Chosen window: `aria-checked`. Chosen chip: `aria-pressed` on the web, `aria-selected` on native (the kit's own chip).
- Colours: all from kit tokens and CSS variables. Dusk (primary) only; no Jacaranda. The chosen state is a filled pill against an outlined one, so it does not rest on colour alone.
- Rules: no personal data (made-up sources, `example.com`), no vendor name, no secret, no hard-coded path. Words on screen are plain English.

## Tests I ran (in `../pex40-under-review` at f31c33a5, each under `timeout 900`)

- `pnpm --filter @tonightly/ui-native test`: pass. "Test Files  9 passed (9) / Tests  735 passed (735)". Hand-over: 735.
- `pnpm --filter @tonightly/ui-web test`: pass. "Test Files  8 passed (8) / Tests  682 passed (682)". Hand-over: 682.
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-native lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/ui-web lint`: pass (`eslint .`, no output).
- Extra, mine: the committed web snapshots drawn with the kit's own `tokens.css` and `kit.css` in headless Chromium at 390 wide, and each control's real tap height measured. 108 controls. Time switch 44, "Why this?" 44, sheet close 48, switch row 62, "Not for me" 52. Kind chips 36. Source links 38, or 25 when stacked (findings 2 and 3). The kit font was not loaded, so widths are close, not exact.
- `pnpm install --frozen-lockfile` ended with "Ignored build scripts: esbuild, sharp". All packages were installed and every check above ran.
- Not run: the repo-wide checks, database tests, any GitHub Action.

## Ready for pui03, pex41 and pex42?

Not yet. They can import the parts today: the five parts, their props types, the windows, the kinds, `shownReasons` and `sourceText` are exported from both kits under the same names. But a screen that passes the reply's reasons straight in will show personal reasons on a Plan (finding 1), and the web chips are too small to tap (finding 2).

A fix part should do, in this order:
1. Make the reason filter fail closed, by code as well as by flag (finding 1).
2. Fix the web tap sizes, with `kit.css` in its file list, and add a real-size check (findings 2, 3, 9).
3. Keep only http and https links (finding 4).
4. Settle the kind ids with the spec before pex41 sends them (finding 5).
5. Decide `ExploreSourceLine` against `SourceLine` before pui03 draws the card (finding 13), and take a check time, not words (finding 7).
6. Add the 21 stories to each kit's Gallery list and take the screenshots.

pex41 also needs things this part does not have: a day picker, and the "Today's daytime is over" notice.

## Not checked

For the Mac lane, on a simulator, an emulator and in a browser:
- Native tap sizes. React Native's docs say a hitSlop never reaches past the parent's bounds. "Why this?" (20 high) and "Open source" (18 high) sit in rows of their own height, and the chips (36 high) sit in a 36-high scroller. On Android they may be 18 to 36 high, not 44. Check with the touch inspector.
- Native stacked source lines in the why sheet: does a tap near the bottom of one "Open source" open the next one (finding 3)?
- The why sheet as a real Modal: the Android back button, the scrim tap, VoiceOver and TalkBack focus.
- VoiceOver and TalkBack: is "selected" spoken for the chosen window and the chosen chips?
- Large text sizes: the time switch and chips with the text size turned up; a very long source name on a narrow phone.
- Dark and light by eye, and screenshots of all 21 stories in both kits.
- The web parts with the kit font loaded, and in Safari and Firefox (the hidden scrollbar on the time switch).
