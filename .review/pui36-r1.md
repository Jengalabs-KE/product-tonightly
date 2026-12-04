Round: 1
Findings: 9
Blockers: 0
Majors: 1

Reviewed: `origin/oracle/pui36` at be07d6fe9f256fef5447cd7c79080165fd2a7191, against `origin/main` (merge base e5260c04).
Diff: `git diff origin/main...origin/oracle/pui36`. Part hand-over: `.handover/pui36-build.md`.
Reviewer: a fresh session that did not write this code. Model: opus, effort: high.

## Summary

The day picker and the area picker do what plan row 133.36 asks, in both kits, with the same names, props, words and
fixtures. A past day stays in the list, says "Already passed", and a tap on it gives a reason and no `onPick`. "All of
the city" is always offered. With location off, "Near me" is refused and a note says why and how to turn it on.
Neither sheet holds a choice of its own: `onPick` fires on the tap, so closing without choosing changes nothing (by
construction, and the close and reopen tests show the refusal and the search are forgotten). The web keyboard test is
real and covers Tab, the arrow keys, Home, End, Enter, Space, Esc and focus return.

I checked one claim in the hand-over against the library: on a real phone, React Native 0.88's `Pressable` blocks a
tap only on its `disabled` prop, not on `aria-disabled` (`Libraries/Components/Pressable/Pressable.js`, the press
config uses `disabled` alone). So the refused rows still take the tap that shows the reason on a phone, as intended.

The one major is the build brief, not the code: its "Done when" was missing. Everything else is minor or low.

## Was the round earned

- The build brief has "Done when" with a test per edge case: **not met.** The brief's first "Done when" line is "0.4",
  which is the plan table's size column, not the row's test line. See finding 1. The builder made up for it: the
  hand-over quotes the plan row's own test line and checks each part of it.
- The builder ran the tests its diff touches, plus typecheck and lint, and pasted the output: **met.** Lint and
  typecheck "pass (no output)" for both packages; `Tests 1267 passed (1267)` (native) and `Tests 1291 passed (1291)`
  (web). Turbo did not start on that machine, so it ran each package's scripts.
- Self-check and known limits are there: **met.** Both sections are full and honest (the `aria-disabled` print gap, no
  iOS announcement, stories kept out of the gallery, "after 17:00 opens on tomorrow" not built).

## The build's "Done when", judged

- "0.4" (read as the plan row's test line: stories for the day picker (today, a picked day, a past day refused) and
  the area picker (near me, an area, all of the city, location off); keyboard test on the web; shots of each):
  **met.** Stories `DayPicker-today`, `-picked`, `-past-refused` and `AreaPicker-near-me`, `-area`,
  `-all-of-the-city`, `-location-off` exist in both kits (`pickerStories`), plus `-empty`, `-location-ask`, `-search`,
  `-few-areas`. The web `describe("keyboard")` block has 9 tests. 44 shots are in `.shots/pui36/` (22 per kit, light
  and dark); I looked at `web-DayPicker-past-refused-light.png` and `native-AreaPicker-location-off-dark.png` and they
  show what their names say. Note: the stories are not in the gallery (finding 5).
- "Every older test in the packages you touched still passes. Lint and typecheck pass": **met** on the builder's
  evidence (full package runs pasted above). I re-ran the two new test files, typecheck of both packages and eslint on
  the changed files: all pass (see Tests). I did not re-run the full suites (not asked).
- "The hand-over says `Status: finished` and is pushed": **met.** `.handover/pui36-build.md` on `oracle/pui36` says
  `Status: finished`.

## Findings

1. [major] build brief, "Done when" (not a file in the diff) The build brief's "Done when" is "0.4", the plan table's
   size column, so the brief had no test per edge case. Under this review's rules a missing "Done when" is a major by
   itself. The code is not at fault: the builder tested to the plan row's own line. Suggested fix: the orchestrator
   regenerates the brief's "Done when" from the plan row's test column (row 133.36, the column before "0.4") and
   checks the other `pui` briefs made the same way. No code change is needed for this finding.

2. [minor] `packages/ui-web/src/v2/pickers.tsx:97` The tab stop is an index held in `useState(start)`, set once when
   the list mounts. It does not follow a change in the rows or the choice while the sheet is open. Example: the chosen
   area is Karen (tab stop on Karen); type "la" and the list becomes Westlands, Lavington, Parklands, Lang'ata; the tab
   stop is now on Lang'ata, which is neither chosen nor first. The same happens if `value` or `location` changes while
   open, and in Safari, where a click does not focus a button, so `onFocus` never moves the stop to the clicked row.
   Suggested fix: hold the stop as the row's id, and fall back to `start` when that id is no longer in the rows; add a
   test that searches with a chosen area.

3. [minor] `packages/ui-web/src/v2/pickers.tsx:214`, `packages/ui-native/src/v2/pickers.tsx:200` Area search is a plain
   lower-case substring match. "langata" does not find "Lang'ata", and iOS types a curly apostrophe (’) by default, so
   "Lang’ata" typed on an iPhone does not find it either. Suggested fix: compare with apostrophes, punctuation and
   accents removed on both sides; add a test for "langata" and "lang’ata".

4. [minor] `packages/ui-web/src/v2/pickers.tsx:17`, `packages/ui-native/src/v2/pickers.tsx:19` (the `PickerDay` type)
   Nairobi day against device time zone is left wholly to the screen: the kit takes `date`, `label`, `hint` and `past`
   as given. That is a fair kit boundary, but nothing shared works the days out, so `pex41` and `pex42` will each write
   "which day is today in Nairobi, which days are past, which is Today and Tomorrow", and the easy mistake is device
   time (a phone set to London at 01:30 Nairobi time would still call yesterday "Today"). No test anywhere covers
   midnight, month end (31 Dec to 1 Jan) or a device in another time zone. Suggested fix: a pure shared helper (for
   example `pickerDays(now, "Africa/Nairobi", count)`) with those tests, in a later row or named in the `pex41` and
   `pex42` briefs.

5. [minor] `packages/ui-web/src/v2/stories.tsx:191`, `packages/ui-native/src/v2/stories.tsx:161` `pickerStories` is not
   spread into `stories`, so the 11 new stories are not in either gallery, unlike every other kit part
   (`playStories`, `tillyStories`). The hand-over says why (the snapshot files were not on the file list), but the
   plan row asks for stories a person can look at. Suggested fix: a follow-up row with
   `packages/*/test/__snapshots__/v2.test.tsx.snap` on its list spreads `...pickerStories` into `stories` and updates
   the snapshots.

6. [minor] `packages/ui-web/src/v2/pickers.tsx:174`, `packages/ui-native/src/v2/pickers.tsx:144` The refusal notice is
   put in above the list, so every row moves down by the notice's height (about 85 points) the moment a past day is
   tapped. A quick second tap, or a double tap, lands on a different row, often "Today", which is then chosen.
   Suggested fix: show the reason in place (on the refused row or under the list), or keep the notice's space reserved
   whenever a past day is in the list; add a test that the refused row does not move.

7. [low] `packages/ui-native/src/v2/pickers.tsx:213`, `packages/ui-web/src/v2/pickers.tsx:220` A tap on "Near me" while
   location is off gives no new feedback: a warning haptic on the phone and nothing on the web. A screen reader user
   who activates it hears nothing; the note is only read if they move on to it. Suggested fix: move focus to the note
   (or its "Turn on" button), or announce its title on that tap.

8. [low] `packages/ui-native/src/v2/pickers.tsx:227` The "Areas" label is a heading on the web (`as="h3"`) but plain
   text on the phone, so a screen reader cannot jump to it there. Suggested fix: pass the kit Text's `heading` prop.

9. [low] `packages/ui-web/src/v2/pickers.tsx:97` The arrow keys move focus without checking the row. The ARIA radio
   group pattern checks the row as focus moves; this is the "manual activation" form, which is reasonable here because
   a choice may close the sheet, but screen readers announce "radio button, not checked" on every arrow step.
   Suggested fix: say so in the part's comment, or use `listbox` and `option` semantics, which expect manual
   activation.

## Rules checked

- `CLAUDE.md`: no personal data in fixtures (made-up days, public Nairobi area names; a test checks it); no secrets or
  hard-coded machine paths; the shots script uses ports 5186 and 5187 and refuses anything outside 5180 to 5189, stops
  only its own server, and makes no network call. No GitHub Actions or workflow files touched. No change to `main`.
  No vendor or AI name in the diff's code, comments or screens.
- Scope: the diff touches only the row's files plus `.shots/pui36/` (the row asks for shots) and the hand-over.
  Nothing extra was built.
- Not part of this diff, noted only: the web kit `Sheet` has no focus trap, so Tab can leave an open sheet for the page
  behind it.

## Tests

Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (exit 0). Each run below wrapped in
`timeout 900`.

- `packages/ui-web` `vitest run test/pickers.test.tsx`: `Test Files  1 passed (1)` / `Tests  66 passed (66)`
- `packages/ui-native` `vitest run test/pickers.test.tsx`: `Test Files  1 passed (1)` / `Tests  60 passed (60)`
- `packages/ui-web` `tsc --noEmit`: pass (no output)
- `packages/ui-native` `tsc --noEmit`: pass (no output)
- eslint on the eight changed source and test files, both packages: pass (no output)
- Not run: the full package suites (not asked), a real phone or simulator (none here), the shots script.

Tests: pass
Verdict: fix needed
