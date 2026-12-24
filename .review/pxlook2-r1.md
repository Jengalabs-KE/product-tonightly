# pxlook2, round 1: chips that grow with large text, and a nearly solid bottom bar

Round: 1
Reviewed commit: 83a021844f66ae0d1a3df31302683eed75641100
Against: origin/main ec4f8a8b217f2c62dda6511df41451fef6282a85
Blockers: 0
Majors: 1 (older than this change, not made worse by it)
Minors: 8
Tests: pass (1377 in the kit; 2625 and 2 skipped in the phone app)

Reviewer: a fresh session that did not build this. No product code was changed.

**How it was looked at.** By reading, and by drawing the parts. The parts came out of the test renderer and were drawn in a browser at 360 and 412 points wide, with the words at 1, 1.5 and 2 times, on this commit and on main. A browser and a phone share out room a little differently, so the chips were also measured with the phone's own layout engine (Yoga), with estimated letter widths. No real phone was used.

## Major

1. **[major, older than this change] A second chip with the same fault was left, and the hand-over does not name it.** `apps/mobile/src/features/me/kit.tsx:138` (`height: 36`).
   The app has two chips of its own. This change repairs the one in `src/ui/index.tsx`. The one in `features/me/kit.tsx` still has a fixed height of 36. It is used by the report sheet, Takes, sign-up (areas, food needs) and Settings.
   Trigger: 2 times text, "Report" on a Take. "Shares a phone number or private details" needs three lines at 360 wide (120 high in a box of 36) and two at 412. It is drawn over the reasons above and below, and the words cannot be read. At 1.5 times the lines touch but can be read. "Would you go back with friends?" in the Take form does the same.
   One-line labels are fine: food needs such as "Nut allergy" show in full and stick out 2 points above and below.
   Smallest fix: the same three style changes as in `src/ui/index.tsx:107-109`.
   It is the same on main, so it does not hold this change back. Fix it before the friends' phone build.

## Minors

2. **[minor] A long chip with an icon is wider than its row.** `apps/mobile/src/ui/index.tsx:106`.
   Trigger: "Right now: walk in within the hour" on Explore at about 1.5 times text, 360 wide. In the phone's layout engine the chip can be up to 22 points (the icon and its gap) wider than the row. `flexShrink` on the words does not help, because the chip itself has no widest width. The words still end inside the screen; the chip's right edge can go off it. Main has this too.
   Smallest fix: `maxWidth: "100%"` on the chip's `Pressable`. Tried in the layout engine: the chip then stays inside its row in every case.
3. **[minor] Tall chips are so round that the first and last lines stick out of the colour.** `packages/ui-native/src/v2/tilly.tsx:120` and `:136`, `apps/mobile/src/ui/index.tsx:107`.
   Trigger: three lines or more. All words can be read; they stand on the page colour at the corners. Looks only.
   Smallest fix: a corner of 18 (half of 36). At one line of normal text it looks the same as now. The stored Tilly pictures change again.
4. **[minor] With 2 times text on a small phone, the "Ask Tilly" field can start below the fold.** `packages/ui-native/src/v2/tilly.tsx:109-111`.
   The three general suggestions are then 92 high each. The sheet's content is about 440 high at 360 wide, and a sheet at rest takes at most 55% of the screen (about 350 on a 640 high phone). The sheet scrolls and pulls up, so nothing is lost. It is the price of showing all words. No fix needed now; look at it on a phone.
5. **[minor] The top bar after scrolling lets words show through.** `packages/ui-native/src/v2/structure.tsx:119` (Today) and `apps/mobile/src/shell/Screen.tsx:125` (only "Save from a link" uses it).
   Words behind stand at 1.58:1 (light) and 1.89:1 (dark) against the bar. The title itself keeps at least 7.5:1, so it can be read. On Today the strip behind the phone's clock has no colour at all, so words pass there at full strength.
   With 2 times text a person loses little: "Today" fits, and "Save from a link" is likely to end in "…" but stands in full at the top of the page.
   Smallest fix: use `bar-glass` in both places, and paint Today's strip behind the clock.
6. **[minor] The poster card's chips are too low for 2 times text.** `packages/ui-native/src/v2/controls.tsx:83` (fixed 30 and 34).
   Day and kind chips: every word can be read; letters stick out 3 points above and below. The touch area stays 44. The same card's "No, just use the details" wraps at 360 wide and runs into "Yes, show it" above it. Both can still be made out, and at 412 it fits. The booking sheet's day and time chips are the same small chip with short words.
   Smallest fix: `minHeight` in place of `height`, a little padding, and `flexShrink: 1` on the words.
7. **[minor] The chips on Today push the page down 8 points when they arrive, at 2 times text.** `apps/mobile/src/features/tonight/today/TodayRows.tsx:52`.
   The room held while loading is 44. The chips are now 52 high at 2 times text (44 at normal and at 1.5). Smallest fix: leave it, or hold the room with an invisible chip.
8. **[minor] Three rows in docs/OPEN-ITEMS.md cannot be checked from the repository.** `docs/OPEN-ITEMS.md:123-130`.
   - The reworded sheets row says they were "seen on a pretend Android phone". No report of that look is on this branch or on main, and the row names none. It also drops the three things to look at (Paste a link, a sheet closed with the keyboard up, a long sheet pulled up and down) without saying each was seen.
   - "The page Today keeps its scroll place when another person signs in": by reading, each tab page starts afresh when a person leaves (`apps/mobile/src/shell/onePerson.tsx:22-31`, `TabsLayout.tsx:28`), so this should not happen. It may be right on a phone.
   - The light and dark row points to `AppTheme.tsx`. Nothing in the app sets the colour of the strip under Android's buttons, so the cause is not in that file.
   Smallest fix: name the report in the rows, or say who looked.
   The other rows agree with the code. All are in neutral words, with no names or addresses.
9. **[minor, test] "Spending and travel shows what the account holds" is a weak test.** `apps/mobile/src/features/me/__tests__/screens.test.tsx:614-633`.
   A chance fault, not caused by this change. The file ran ten times on this commit and ten times on main, four runs at a time: 20 of 20 passed, so the failure was not seen here. Main has the same test and the same page, and `.review/pwfix-needs-chk2.md` saw it fail once on older code, also on a busy machine.
   By reading: the test sees "Saved." and presses Save again at once. The page ignores a second press until the first save has ended (`features/me/data/once.ts:10`), so on a slow machine that press is lost.
   Smallest fix: wait until the Save button is no longer busy before the second press.

## The questions asked

**1. Chips.**

| | Normal text | 1.5 times | 2 times |
|---|---|---|---|
| App chip, one line, with or without an icon | 36, as on main | 42 | 52 |
| Tilly suggestion, one line | 36, as on main | 42 | 52 |
| Tilly context chip, one line | 36, as on main | 42 | 52 |
| All words show | yes | yes | yes |
| Touch area | 44 | 44 or more | 52 or more |

- Normal text is 20 high; with the new padding of 12 that is 32, under the lowest height of 36. So nothing changes for one line, in either kind and with an icon.
- A suggestion or context label too long for one line now wraps at normal text too, where main ended it in "…". That is what was asked.
- A long suggestion stays inside the sheet. So does one very long word: it breaks across lines. The exception is a long app chip with an icon (finding 2).
- Tilly chips get their 44 from 4 points of extra touch area on each side, as before. The "×" of the context chip is unchanged and keeps its 44.

**2. Other places with the app's Chip.** 18 files use it. No row, grid or list sets a height of 36 around it. The one place that holds room for it is finding 7. The menu, filter, area, day, reaction and place-report rows all grow with it. The report sheet for Takes and people uses the second chip (finding 1).

**3. The bottom bar.** `bar-glass` is used in one place, the bottom bar. It is the theme's own glass colour at 97% in light and in dark. Every other glass part still uses the shared colour.

| Contrast on the bar | Light, main | Light, now | Dark, main | Dark, now |
|---|---|---|---|---|
| Words behind, against the bar | 1.58 | 1.06 | 1.89 | 1.09 |
| Grey tab words, worst case behind | 3.20 | 5.05 | 3.25 | 5.68 |
| Chosen tab, worst case behind | 4.37 | 6.89 | 3.98 | 6.97 |

So the bar's words now pass 4.5:1 whatever is behind; on main they did not. The bar's height and the room under each page were not touched. Plans, Activity and Me use `Screen`, which leaves the bar's height, the phone's own edge and 16 more. Today and Explore stop above the bar. The last row still scrolls clear.

**4. The 30 stored pictures.** All 30 pairs were compared piece by piece: 14 tab bar, 10 Tilly sheet, 6 Today. The only differences are the bar's colour (20), the chip's lowest height and padding, and the one-line limit taken off. The words are the same in all 30. No rule or data is changed.

**5. The two places left.** Findings 5 and 6. Both minor.

## Tests

On exactly the reviewed commit, in a clean copy, after `pnpm install --frozen-lockfile` and `npx turbo run build --filter='@tonightly/mobile^...'` (`Tasks: 4 successful, 4 total`). The two packages ran at the same time.

| | Types | Lint |
|---|---|---|
| @tonightly/ui-native | exit 0 | exit 0 |
| @tonightly/mobile | exit 0 | exit 0 |

@tonightly/ui-native, all tests:

     Test Files  29 passed (29)
          Tests  1377 passed (1377)

@tonightly/mobile, all tests:

     Test Files  173 passed (173)
          Tests  2625 passed | 2 skipped (2627)

The Me screens file, ten runs on this commit and ten on main, each time:

          Tests  64 passed (64)

## Verdict

Verdict: ready to land. The change does what it says, and nothing in it makes a screen worse. The major is an older fault with the same cause, in a file this change does not touch. It needs its own small repair before the friends' phone build.

## Rows for docs/OPEN-ITEMS.md

| Where from | Where | What | Level |
|---|---|---|---|
| pxlook2 check, #1 | `.review/pxlook2-r1.md`; apps/mobile/src/features/me/kit.tsx (`Chip`) | With 2 times text, long choices in the report sheet and the Take form are drawn over each other and cannot be read. The same repair as the other chip. Before friends get a phone build. | major |
| pxlook2 check, #2 | `.review/pxlook2-r1.md`; apps/mobile/src/ui/index.tsx (`Chip`) | A long chip with an icon can be up to 22 points wider than its row with large text. | minor |
| pxlook2 check, #3 | `.review/pxlook2-r1.md`; packages/ui-native/src/v2/tilly.tsx; apps/mobile/src/ui/index.tsx | Chips of three lines or more are so round that the words stick out at the corners. Looks only. | minor |
| pxlook2 check, #4 | `.review/pxlook2-r1.md`; packages/ui-native/src/v2/tilly.tsx | With 2 times text on a small phone, the "Ask Tilly" field may need a scroll to be seen. | to look at |
| pxlook2 check, #5 | `.review/pxlook2-r1.md`; packages/ui-native/src/v2/structure.tsx (`LargeTitleHeader`); apps/mobile/src/shell/Screen.tsx (`HeaderBar`) | The bar at the top after scrolling lets page words show through, and on Today the strip behind the phone's clock has no colour. The title can be read. | minor |
| pxlook2 check, #6 | `.review/pxlook2-r1.md`; packages/ui-native/src/v2/controls.tsx (`Chip`) | With 2 times text, the poster card's day and kind words stick out of their chips, and its two yes and no choices touch on a small phone. All can be read. | minor |
| pxlook2 check, #7 | `.review/pxlook2-r1.md`; apps/mobile/src/features/tonight/today/TodayRows.tsx | With 2 times text, Today moves down 8 points when its time chips arrive. | minor |
| pxlook2 check, #8 | `.review/pxlook2-r1.md`; docs/OPEN-ITEMS.md | The rows of the phone look walk of 25 Dec 2026 name no report. Add it, and check the row about Today's scroll place: the code starts the page afresh. | minor |
| pxlook2 check, #9 | `.review/pxlook2-r1.md`; apps/mobile/src/features/me/__tests__/screens.test.tsx | "Spending and travel shows what the account holds" fails now and then on a busy machine: it presses Save again before the first save has ended. | test repair |
