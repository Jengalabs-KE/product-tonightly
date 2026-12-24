# pxlook2-fix1

Status: finished
Run as: the model the brief names, effort medium.
Last code commit: ed5a993fc. Main is still ec4f8a8b2, so nothing was merged.

## What changed
1. The second chip (features/me/kit.tsx) grows with its text, as the first one does.
2. Both of the app's chips are never wider than their row.
3. Chips that can have several lines have a corner of 18: both app chips, the Tilly suggestion and context chips, and the kit's small chip.
4. The bar at the top after scrolling uses `bar-glass`, in the kit's large title header and in the app's `Screen`. Today's strip behind the phone's clock is painted with it while the bar shows.
5. The kit's small chip (controls.tsx) has a lowest height and a little padding, and its words may wrap. It stands 2 points inside its touch area, so two tall chips do not touch.
6. The Spending and travel test waits until Save is no longer busy. The page's code is unchanged.
7. docs/OPEN-ITEMS.md: rows for findings 4 and 7; the walk rows and the sheets row name the pretend Android phone and say the report is kept outside this repository.
8. From the search below: four buttons and the small status word grow too. Where Yes and No stand side by side, both take the same height.

## Fixed heights around words
By reading and by arithmetic. Not seen on a screen.

| Where | What | Cut at 2 times text | Mended |
|---|---|---|---|
| features/me/kit.tsx `Chip` | second chip | yes | yes |
| ui/index.tsx `Button` | the app's button | yes, two lines | yes |
| features/me/kit.tsx `Button` | second button | yes, two lines | yes |
| kit v2 base.tsx `Button` | the kit's button | yes, two lines | yes |
| shell/standIns.tsx `TintedButton` | the question card's Yes and No | yes, two lines | yes |
| features/me/kit.tsx `Badge` | small status word | yes, a long one runs over the lines beside it | yes |
| kit v2 controls.tsx `Chip` | poster card and booking chips | yes | yes |
| kit v2 structure.tsx `Tab` | bottom bar labels (48) | yes, "Activity" is likely to break in two; it stays on the bar and can be read | no |
| kit v2 playParts.tsx `NewFromFriendsPill` | (40) | yes, likely; no app page uses it | no |
| kit v2 goodFor.tsx choice chip | one line, sideways row (34); no app page uses it | no, sticks out a few points | no |
| features/explore/v3/parts.tsx `RemovableChip` | one short word (30) | no, sticks out a few points | no |
| kit v2 base.tsx badge; playParts.tsx points tag, cheer and level buttons; kit3.tsx percent | one short word or a number | no | no |
| kit v2 controls.tsx and goodFor.tsx steppers | a number | no | no |
| kit v2 search field and collapsed title; shell/Screen.tsx bar title | held to one line | no | no |
| kit v2 tilly.tsx field; features/explore/v3/screens.tsx search field | one-line text input | no | no |
| features/tonight/today/TodayRows.tsx | empty room held while loading, no words | no (finding 7) | no |

## Stored pictures
Only those the changes force: 2 in the app, 100 in the kit.
- App, "Screen with header", light and dark: the bar's colour (finding 5).
- Kit, bar colour: the collapsed large title header (finding 5).
- Kit, small chips: lowest height, padding, corner, words may wrap, 2 points above and below (findings 3 and 6).
- Kit, buttons: lowest height, padding, corner of half the height, words may wrap.
- Kit, Tilly chips: corner 999 to 18 (finding 3).

## Tests
Failing first: apps/mobile chip and screen tests `Tests  18 failed | 7 passed (25)`; packages/ui-native pxlook2 `Tests  7 failed | 5 passed (12)`.

The whole run, on ed5a993fc, after `pnpm install --frozen-lockfile` and the build (`Tasks:    4 successful, 4 total`), both packages at the same time:

| | typecheck | lint |
|---|---|---|
| @tonightly/ui-native | exit 0 | exit 0 |
| @tonightly/mobile | exit 0 | exit 0 |

@tonightly/ui-native:

     Test Files  29 passed (29)
          Tests  1385 passed (1385)

@tonightly/mobile:

     Test Files  173 passed (173)
          Tests  2643 passed | 2 skipped (2645)

## Done when
- 1, the second chip grows: test failed before, passes now.
- 2, never wider than its row: the same.
- 3, corner of 18: the same.
- 4, the top bar and Today's strip: the same.
- 5, the poster card's chips: the same.
- The whole run on the last code commit: done, above.

## Known limits
- No screen or phone was looked at. The tests read styles; they do not measure wrapping or overlap.
- With normal text only the top bar should look different. A label already too long for one line now makes its box taller instead of spilling out of it.
- The bottom bar's tab labels at 2 times text are left as they are (table above).

## Left
Look on a phone at 1.5 and 2 times text: chips, buttons, the bar at the top, the bottom bar's labels.
