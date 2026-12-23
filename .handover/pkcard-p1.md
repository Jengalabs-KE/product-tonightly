# pkcard-p1: Explore card faults, web and phone

Run: pkcard-p1-a1. Model: Sonnet 5.6, effort medium.

Status: finished

## Founder said

(nothing)

## Start point

The branch had only the first hand-over commit, so I rebased it onto `origin/main` at 11a3e8cd5 before any work. No merge.

## Rows

| Row | Result | Test (`test/` in both kits unless said) |
| --- | --- | --- |
| #1 card reused for another place | Fixed. New optional prop `itemId`; left out, kind and title stand in. The old item is told with its own callback. | `exploreCardFaults` |
| #2 Undo at the edge of 5 seconds | Fixed. Once the app is told, Undo does nothing. | `exploreCardUndoEdge` |
| #3 page or app goes away | Fixed. Web sends on `pagehide`; phone sends when the app goes to the background (not on `inactive`). | `exploreCardPageLeft` |
| #4 warning with no words | Fixed. Tag reads "Check before you go". These words are new: change them if you like. | `exploreCardWarningWords` |
| #5 personal by three code families | Already right on main: `explore/model.ts` has a list of public codes and treats every other code as personal. | `explore.test`: "a reason with no code, or a code the kit does not know, counts as personal" |
| #6 faces line trusts `personal: false` | Fixed. The friends form is always personal. A line about nobody is now `{ publicText }`. | `exploreCardFaces` |
| #7 unrated shows "0.0" | Fixed. A rating shows only from 1 to 5 with a count of 1 or more. | `exploreCardUnrated` |
| #8 web focus after Not for me | Already right on main. | web `exploreCard.test`: "when the time ends with focus on Undo, focus moves to the Hidden row" |
| #9 web long press mark | Already right on main. Added a test for the `contextmenu` path; it passed at once. | web `exploreCard.test`: "a long press with no click after it does not swallow the next click"; web `exploreCardPress` |
| #10 long press with no tap action | Already right on main. | web: "a card with a menu but no onClick opens the menu..."; phone: "a long press opens the menu, with or without onPress" |
| #11 phone long press test | The opening test was on main. Added the missing check that `onPress` is not called; it passed at once. | phone `exploreCardPress` |
| #12 second photo fetch | Already right on main (the card uses the photo's `onError`; no prefetch). | phone `exploreCard.test`: "a photo that fails to load falls back to the same tile, and a new photo gets its own try" |
| #13 sold out with Get tickets | Fixed in the card, not only the story: sold out and cancelled draw no Book or Get tickets. | `exploreCardSoldOut` |
| #14 block elements in the button | Fixed (web only). The card draws its own photo box with spans and the kit's classes, instead of the kit's `Photo`. | web `exploreCardPhrasing` |
| #16 contrast test typed by hand | Fixed (web only; the phone test already reads the theme). The typed fill was wrong: the stylesheet gives about 7% light and 9% dark, not 6%. | web `exploreCardGlass`, `exploreCard.test` contrast |

#15 was not in the order. It is still open.

The shared "rules" block is the same text in both kits: the "parity" test in each `exploreCard.test` passes.

## Proof

- Card tests at the tip, run through the heavy gate with `vitest run exploreCard`: web `Test Files 11 passed (11)`, `Tests 184 passed (184)`; phone `Test Files 9 passed (9)`, `Tests 176 passed (176)`.
- `vitest run systemRules a11y`: 59 passed and 57 passed (two files per kit).
- Phone app, `vitest run tillyPicks todayRows today`: `Test Files 4 passed (4)`, `Tests 86 passed (86)`.
- `turbo run typecheck lint` for ui-web, ui-native and mobile: `Tasks: 10 successful, 10 total`.
- Web screenshots (`scripts/shots-pui03.mjs`, port 5183): 12 of 12 ok. I looked at the light event board at 1440: layout as before, sold out has no ticket button. The shots were then removed.
- Failed first: the new tests for #1, #2, #3, #4, #6, #7, #13, #14 and #16 failed before their fixes (#1 in the web kit's run; the phone run stopped at the web failure and was not repeated for #1).
- One commit per row, but the commits for #2 to #16 were not each run on their own. The #2 test as first committed fails with its own fix (it did not wait for the redraw); commit 1be4ab75e corrects it. All pass at the tip.

## Changed on purpose in old tests and snapshots

- Unknown warning used to draw no tag (#4). A friends line with `personal: false` used to show on a shared card (#6). A rating with a count of 0 used to show (#7). One card button fewer in the sold-out story (#13). The props count is 30, was 29 (#1).
- Snapshots: the event warning story (#13), and the web card bodies (#14).

## Needs a real phone or browser

- Long press on iPhone and Android: the menu opens and the card does not.
- Choose Not for me, then go to the home screen within 5 seconds, or close the app: the choice is saved.
- A photo that fails to load shows "No photo yet".
- iPhone Safari: close or reload the tab within 5 seconds (`pagehide`). Android Chrome: long press, close the menu, tap the card once.
- VoiceOver and TalkBack: the card's spoken label, and where focus goes after Not for me.

## For other parts (not changed here)

- Screens that use `onNotForMe` should pass `itemId`: `apps/mobile/src/features/tonight/picks/TillyPicksView.tsx` (`itemId={cardKey(card)}`).
- On `pagehide` or background, the screen's save must survive the page closing (for example `fetch` with `keepalive`). The card only calls `onNotForMe`.
- A feed that sends a public line as `{ people: [], text, personal: false }` must send `{ publicText }` instead. None of the app's fixtures do.
- The review also suggested treating diet, health and faith codes as sensitive without the flag. That belongs in `explore/model.ts` (both kits) and is not done.

## STATUS.md line (for the orchestrator)

- pkcard: Explore card faults in both kits fixed (Not for me follows the item and survives leaving the page or app; no friends on shared cards; no "0.0"; no tickets when sold out). Needs the real-phone checks above.

## docs/OPEN-ITEMS.md

Delete the rows "pui03 round 1, #1" to "#14" and "#16". Keep #15.
