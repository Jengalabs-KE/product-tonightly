# pxlook2

Status: finished
Run as: the model the brief names, effort medium.

## Causes
1. Chips. The app's own `Chip` (apps/mobile/src/ui/index.tsx, used by the suggestion, answer and follow-up chips in features/ask) had a fixed height of 36, so a second line was cut. The kit's Tilly sheet chips (tilly.tsx: suggestions and context) had the same fixed height and a one-line limit.
2. Bottom bar. It is glass on purpose (design v3), but the shared `glass` colour is only 78% solid in light and 80% in dark, and the phone draws no blur behind it. So the page text under the bar mixed with the bar's words. Not the order of layers and not the room under Android's buttons (by reading the code).
   Why Me looks worse (by reading the code): Today and Explore stop their page above the bar (`OWN_SCROLL_TABS`), so nothing is behind it there. Me runs under it and is one long list of dark text rows right to the edge.

## What changed
- tilly.tsx: suggestion and context chips have a lowest height of 36 (no fixed height), a little padding, and no line limit.
- ui/index.tsx: `Chip` likewise; its words may shrink to wrap. This also covers the other places that use this chip.
- theme.tsx: new role `bar-glass`, the theme's glass colour at 97%. Used by the bottom bar only (structure.tsx). Shape, hairline, scrolling and the shared glass colour are unchanged.
- docs/OPEN-ITEMS.md: four new rows; the sheets-over-the-keyboard row reworded.
- Stored pictures: 30 in packages/ui-native/test/__snapshots__/v2.test.tsx.snap (tab bar, Today with the bar, Tilly sheet). The only differences are the bar colour and the chip styles.

## Tests
New: packages/ui-native/test/pxlook2.test.tsx and apps/mobile/src/ui/__tests__/chip.test.tsx. All 6 failed before the change and pass now.

packages/ui-native (pxlook2, tilly, v2, snapshots, controls, behaviour, kit3, contrast, tokens, systemRules, touch, a11y):

     Test Files  12 passed (12)
          Tests  862 passed (862)

apps/mobile (src/ui, src/shell/__tests__, features ask, me, onboarding):

     Test Files  73 passed (73)
          Tests  1278 passed (1278)

One earlier run of the same phone set had 1 failure ("Spending and travel shows what the account holds…", features/me). It passed alone (64 of 64) and in the final run.
Types (`tsc --noEmit`) in both packages and lint (the changed folders and the new test): exit 0, no output.
The full suite was not run.

## Done when
- Chips: test failed before, passes now (no fixed height, no line limit): done.
- Bar: test failed before (0.78 and 0.8), passes now: at least 97% solid in both themes, text behind under 1.15:1: done.
- Tests of changed files and those beside them, types, lint: green, counts above.
- What only a phone can show: listed below, not claimed.

## Only a phone can show
- Chips at 1.5 and 2 times text: all words visible, pill shape still looks right; the Tilly sheet with three tall chips scrolls well.
- The bar over Me, Plans and Activity in light and dark: nothing behind it can be read.
- The last row of each list scrolls above the bar (the room under it was not changed).
- Normal text looks as before.

## Known limits
- The bar stays 3% see-through; a very bright or dark shape behind may still be faintly seen.
- The top bar that appears on scroll uses the shared glass colour too, so the same show-through is likely there. Not in this task; not changed.
- The kit's day and kind chips (controls.tsx, fixed 30 and 34, used by the poster card) are not suggestion chips and were not changed; at 2 times text they are likely to clip.
- The Tilly sheet's text field has a fixed height of 40; not a chip, not changed.

## Left
The phone checks above, and the two limits about the top bar and the poster chips.
