Round: 1
Findings: 16
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/exploreCard.tsx:147 (ui-native :149) The Undo timer calls whichever `onNotForMe` the card holds when the 5 seconds end, and the hidden state belongs to the mounted card, not to the item. If a screen draws another item in the same mounted card during the wait (rows keyed by position, a recycled row), the new item shows "Hidden. Undo", and at 5 seconds the new item's callback runs. The wrong item is hidden and the chosen one is never reported. The test "the latest callbacks are the ones called" (ui-web test :478, ui-native test :426) locks this in. Fix: keep the callbacks from the moment of the tap; add an item id prop and, when it changes, tell the app about the old item and reset; or say in the props that every card must be keyed by its item id.
2. [minor] packages/ui-web/src/v2/exploreCard.tsx:169 (ui-native :171) Undo at the edge of 5 seconds: `undo()` does not check that the timer has already fired. The timer calls `onNotForMe` and asks for a redraw; until that redraw lands, Undo is still on screen. A tap in that gap calls `onUndo` after `onNotForMe` and shows the card again, although the app was told it is hidden. The props say the app "never hears of it" on Undo, so a screen may not reverse it. Fix: remember "told" in the ref and ignore Undo after it, or say in the props that `onUndo` can follow `onNotForMe` and must reverse it.
3. [minor] packages/ui-web/src/v2/exploreCard.tsx:150 (ui-native :152) `onNotForMe` is never called when the page or app goes away inside the 5 seconds without an unmount: a closed or reloaded tab, a full-page link-out, an app killed in the background. The choice is lost and the item comes back. Fix: also tell the app on `pagehide` (web) and when the app goes to the background (phone); or tell the app at once and let `onUndo` reverse it.
4. [minor] packages/ui-web/src/v2/exploreCard.tsx:47 (ui-native :49) A warning value the build has no words for draws no warning tag. Buzz stays hidden, as promised, but the card can still show "Unconfirmed" or "New this week" and its Book or Get tickets button, so a card the service flagged looks healthy. Judged not safe enough. The tests assert the empty result (ui-web test :96, ui-native test :106). Fix: draw a general warning tag for an unknown warning (for example "Check before you go"), and never "New this week".
5. [minor] packages/ui-web/src/v2/exploreCard.tsx:58 (ui-native :60) A reason counts as personal by three code families only (`taste.`, `friends.`, `distance.`). Any other code with no `personal` flag is drawn on a shared card and in its spoken label, for example `{ code: "history.visited", text: "You went here in March" }` or `{ code: "friend.going", text: "Kamau is going" }` with `shared: true`. A sensitive fact is caught by its flag only: `{ code: "taste.diet", text: "Fits your diet" }` with no flag is drawn on the person's own card. This meets the brief's list, but it is a block-list, so it does not fail closed for a new code family. Fix: an allow-list of public code families (`time.`, `weather.`, `fit.`, `fact.`, `price.`), with every other code personal; treat the diet, health and faith codes as sensitive without the flag.
6. [minor] packages/ui-web/src/v2/exploreCard.tsx:85 (ui-native :87) The faces line trusts `personal: false`. With that flag a friends line puts names on a shared card: in the line, in the faces' spoken label and in the card's label. For reasons the flag alone is not trusted; here it is. A feed that fills a missing flag with `false` leaks friends' names. This is the one way found to get a name onto a shared card with well-typed props. Fix: on a shared card never draw `people` or their names; show a not-personal line only as text from a separate, clearly named prop.
7. [minor] packages/ui-web/src/v2/exploreCard.tsx:87 (ui-native :89) A rating of 0 with a count of 0 is drawn: an unrated place sent as `{ rating: 0, count: 0 }` shows "0.0 Plansy" and says "Rated 0.0 out of 5". The tests lock in a rating with no count (ui-web test :240, ui-native test :249). Fix: draw a rating only when the count is 1 or more and the rating is 1 to 5.
8. [minor] packages/ui-web/src/v2/exploreCard.tsx:293 Web keyboard: after Not for me, focus is on Undo. When the 5 seconds end the Undo button is removed and focus drops to the page body. A keyboard or screen-reader user loses their place in the list each time they hide a card. Fix: when Undo goes, move focus to the collapsed row (make it focusable) or keep a focusable control there.
9. [minor] packages/ui-web/src/v2/exploreCard.tsx:343 Web long press: the "fired" mark is cleared only by the click that follows, or by the next touch. Android Chrome and Windows touch send `contextmenu` and no click after a long press, so the mark stays. The next mouse click or Enter key on the card is then swallowed and `onClick` is not called. Fix: clear the mark in `onContextMenu` and whenever the menu closes.
10. [minor] packages/ui-web/src/v2/exploreCard.tsx:393 (ui-native :367) A card with a menu but no `onClick` / `onPress` does not open the menu on a long press, in either kit. "A long press also opens it" holds only for a card that can be opened. Fix: put the long press on the group as well, or say so in the props.
11. [minor] packages/ui-native/test/exploreCard.test.tsx:302 The phone kit has no test for the long press: not that it opens the menu, and not that it does not also call `onPress`. That "Done when" line is tested in the web kit only (ui-web test :341). Fix: add a phone test that long-presses the card, expects the menu and expects `onPress` not called.
12. [minor] packages/ui-native/src/v2/exploreCard.tsx:261 The phone kit finds a broken photo with `Image.prefetch`, a second fetch beside the one the photo itself makes. A prefetch that fails for a passing reason (a moment offline, a timeout) marks the photo failed for as long as the card lives, with no retry, even if the photo itself loads. It also runs for a collapsed card. Not tried on a phone (the builder says so too). Fix: give the kit `Photo` an `onError` and use it (a `base.tsx` change this part was not allowed to make), or retry once.
13. [minor] packages/ui-web/src/v2/exploreCardStories.tsx:59 (same line in ui-native) The event warning story is "Sold out" with a Get tickets button under it (see `.shots/pui03/web-event-light-1440.png`). The card draws its first action whatever the warning (`exploreCard.tsx:128`). A confusing message on the board, and an easy mistake for a screen. Fix: leave `onTickets` out of the sold-out story and say in the props that the screen drops Book or Get tickets for sold out and cancelled; or have the card drop that action itself.
14. [low] packages/ui-web/src/v2/exploreCard.tsx:388 The card's main `button` holds block elements (`div.pho`, `div.np`, and the two `Text as="div"` lines at :365 and :366). A button may hold phrasing content only. Browsers draw it, a validator flags it. No button sits inside a button. Fix: draw these as `span` with `display: block`, or accept it and note it.
15. [low] packages/ui-web/src/v2/exploreCard.tsx:245 The photo error listener is bound once per photo address. If `onClick` appears or goes on a mounted card, the body is redrawn as a new element with a new `img` and no listener, so a failed load there shows the browser's broken image. Fix: bind the listener in a ref callback on the photo, or add the main element's kind to the effect's inputs.
16. [low] packages/ui-web/test/exploreCard.test.tsx:656 The contrast test types the `--fill` (6%) and `--photo-glass` (45%) formulas by hand. They match `v2.css:8` and `v2.css:18` today, but a change there would not fail the test. Fix: read the two percentages from `v2.css` in the test.
Tests: pass
Verdict: minors only

## What was reviewed

- `git diff origin/main...origin/oracle/pui03`, tip `c3aaff2d`, base `761daea1`. 36 files, all new but the five wiring files.
- Reviewer: a fresh session that did not write this code. Report only; nothing was fixed.

## Tests that ran

Both ran on the server through the heavy-test gate, each wrapped in `timeout 900`. Nothing else ran: no full suite, no lint, no typecheck, no CI.

- `pnpm --filter @tonightly/ui-web exec vitest run test/exploreCard.test.tsx`: `Test Files 1 passed (1)`, `Tests 158 passed (158)`, 5.4 s.
- `pnpm --filter @tonightly/ui-native exec vitest run test/exploreCard.test.tsx`: `Test Files 1 passed (1)`, `Tests 157 passed (157)`, 29.9 s.
- `pnpm install --frozen-lockfile` exits 1 here too with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp); every package installs and `pnpm ... exec vitest` starts.
- No existing snapshot changed: the diff adds two new snapshot files and touches no other; `git status` was clean after both runs.

## Was round 1 earned (decision 144 (6))

- A definition of done with a test per edge case: yes (the context pack). One gap: the long press has no phone test (finding 11).
- The builder ran the tests and lint and pasted the output: yes, in `.handover/pui03-build.md` (turbo lint, typecheck and test for both kits, `Tasks: 6 successful`, the test counts). The counts match this run.
- The builder's self-check with known limits: yes.

## Each "Done when" line of the build

- Stories (18 of kind and state, plus loading and menu, light and dark): met. 20 ids in order, 40 snapshots per kit with real markup.
- Never more than one tag, and the order: met for the four known warnings. See finding 4 for an unknown warning.
- A warning card shows no buzz, in the card or its label: met, also for an unknown warning.
- Never more than two reasons: met. Hidden reasons are dropped before the cut to two, so they do not use up a place.
- Reasons fail closed: met as worded (shared or flags left out, the three code families, no code, sensitive by flag). See finding 5 for other code families.
- Social line: met as worded. See findings 6 and 7.
- Actions per kind, a missing callback draws no button, a press does not call `onPress`: met. No filled button. See finding 13.
- Menu from More, `onWhy`, web Esc and focus back to More, long press: met in the web kit (the test checks the click, not the key, as jsdom cannot). Long press on the phone is in the code but has no test (finding 11); see also findings 9 and 10.
- Not for me, Undo within 5 seconds, `onNotForMe` once at 5 seconds: met for the cases named. See findings 1, 2, 3 and 8 for the edges.
- No photo, failed load, loading skeleton, 4:3, radius 16: met. See findings 12 and 15.
- Verified is a seal, not a tag: met.
- Label, named icon buttons, 44 by 44: met. Web sizes are proven from the `.xc-` rules, phone sizes from the drawn styles. The sheet's own Close buttons are the kit's.
- No accent role, contrast 4.5:1 and 3:1: met by the tests. See finding 16.
- Parity: met. Both `explore/model.ts` files have blob id `6217e3821747e4c5e9b04cd070d031b03ab910fd` (`git hash-object`, run in this review). The rules block is the same text in both kits (`diff` run in this review).
- No hex colour, raw palette token, px font size or px radius: met by the "kit tokens only" test; the builder's grep was not re-run by hand.
- Screenshots: all 18 are in `.shots/pui03/`. Two were looked at (`web-event-light-1440.png`, `native-place-dark.png`); both show six states and one tag at most.

## Scope and rules

- Wiring edits are only the allowed ones: the export lines in both `v2/index.ts`, two `ICONS` entries (`dots-three`, `ticket`) with their import names in both `base.tsx`, and one `.xc-` block at the end of `v2.css`.
- Beyond the card: two screenshot scripts. They use ports 5187 and 5188 (inside 5180 to 5189), a temp folder, and stop only their own server.
- Extra to the goal, all declared by the builder: the `menuInline` prop, and a right click that opens the menu on the web.
- No secret, no hard-coded home path, no personal data (names and places in stories are made up), no workflow file, no change to `main`.

## What was tried against the specific risks

- Privacy. Tried to get a personal reason, a sensitive reason or a friend's name onto a shared card and into its label: flags left out, `shared` or `personalised` as `null`, `0` or a string, codes in other cases or with spaces, no code, a non-string code, `personal: false` on a `friends.` code, a faces line with no `people`. All closed. Two ways got through: a code outside the three families (finding 5) and a faces line marked `personal: false` (finding 6).
- Not for me timer. Undo before 5 seconds, unmount in the wait, a second hide after Undo and a double tap all behave as promised. The edges that do not are findings 1 (item changes under the card), 2 (Undo at the edge) and 3 (never called). `onNotForMe` twice: no way found.
- Long press also firing the card: not on the phone (the kit's `Pressable` drops the press when a long press ran) and not on the web's normal path. Finding 9 is the web edge.
- Tags: never two. The verified seal is separate.
- Web: no button inside a button; More and the actions sit beside the main button, not in it.

## Limits of this review

- Findings 1 to 3, 5 to 10, 12 and 15 come from reading the code. No extra test was written or run for them, as the brief allows only the two test files.
- Nothing was tried in a real browser or on a real phone.
- The Explore spec (`docs/product/20-explore-and-things-to-do.md`) is not on this branch or on `main`, so the full list of reason codes could not be checked. The codes used in this repo today are `time.`, `distance.`, `friends.`, `taste.`, `weather.`, `fit.` and `fact.`.
