# pfp4: phone search, place, event, thing (group P4: M3-13, M5-06, M6-04, M9-03)

Status: finished

23 Dec 2026. Rows PF33 and PF34, group P4. Ran as: the model named in the brief, effort high. The model name is in the session's reply, not in a committed file. No helpers were started.

Started from `origin/main` 936f6ee3e, with `main` merged in up to c9c28b49e. The assigned branch's name does not follow the repo's `cloud/tonightly-<task>` rule (decision 146): rename it when landing.

## pf20

**pf20 was not on main** when this session ended, so this branch does not carry its corrected wording. It does not need to: trial merges (`git merge-tree`) of this branch with `pf20-fix3`, `pf20-fix4`, `pf20-merge-main` and `pf20m-fix1` show no conflict in any file under `features/search`, `place`, `event`, `thing` or `ui`. (Those branches have conflicts elsewhere that are not ours.) The merged `PlaceScreen.tsx` and `SearchScreen.tsx` from `pf20-fix3` and `-fix4` still hold the corrected claims (offline hides open-now, "Usual hours", "Open by the hours we hold"). Nobody ran the tests on a merged tree.

## Items

No item was on `main` already.

| Item | What a person gets | Fix | Test |
|---|---|---|---|
| M3-13 | Thing rows in search, the ratings tiles, "See safe dishes", "Report a problem" and "Claim this page" answer a press | The kit's `Pressable`, dim only (they are full-width or text links). `MenuTab`, `ReviewsTab` and `ThingScreen` had no tappable of their own: they use kit parts that already press | search `premium` "M3-13"; place `premium` "M3-13" (ratings, Report, Claim) and event Report. "See safe dishes" has no press test; `explore/screens` still taps it |
| M5-06 | Long result and Take lists stay quick | Search results and the Takes of a place or event are rows of the kit `List`, which is now the page's scroller. `ReviewsTab` became `useTakesTab` | search `premium` "M5-06" (2); place and event `premium` "M5-06". Browser: 10 or 11 of 200 Takes drawn, and number 200 reached by scrolling |
| M6-04 | The page photo can grow out of its card; the photo box is there at once; tabs fade | `SharedPhoto` on the place and event photo, in the loading and loaded page. `place/tabFade.ts`: 150 ms fade of tab content only, never the tab bar | place `premium` "M6-04" (tag, fade, bar outside the fade); event `premium` (tag) |
| M9-03 | Loading looks like the page; typing in search no longer blanks the results; the event's venue line pushes nothing | Page shapes for place, event and thing; rows for menu, Takes and events; old search results stay at half strength with "Searching…" until the new ones land; two lines are held for the venue | search `premium` "M9-03" (4); place `premium` "M9-03" (place, menu/Takes/events, event, venue line); thing `loading` |

"search `premium`" and "place `premium`" are `__tests__/premium.test.tsx` in those folders; the place file covers the event page too.

Reduce Motion: everything new is a fade (tab swap, dimming, content arriving). The press and the photo move are the kit's and the shell's, which drop movement by themselves.

## Where the list in the work list was not quite right

- **M6-04, thing page:** things to do have no photo in the data, so there is nothing to tag or draw.
- **M6-04, "from the card's data":** no card carries a photo today. The page draws the photo box at once; the picture arrives with the page's answer.
- **M6-04, the move itself:** nothing on `main` tags a card yet (that is M6-03, group P3). Until then no photo moves.

## Shared lines, outside group P4's folders

- `apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap` (group P2's): the two Event snapshots. The venue is now on its own line, above the date.

Inside P4 folders, also touched by other open rows (all merge cleanly in the trial):

- `place/PlaceScreen.tsx`: pf20 (open-now and hours). `search/SearchScreen.tsx`: pf20 and pf20m.
- `event/EventScreen.tsx`, `thing/ThingScreen.tsx`: pf20m.

`ReviewsTab` is no longer exported (now `useTakesTab`). On `main` only the place and event pages used it.

`STATUS.md` is not this group's file, so it is not changed. Suggested line: "pfp4 (phone search, place, event, thing: M3-13, M5-06, M6-04, M9-03): finished; needs a phone check."

## Tests run

Only the files changed and those that render these screens. No full suite, no database tests, no GitHub Actions.

`vitest run src/features/search src/features/place src/features/thing src/ui/__tests__ src/features/explore/__tests__/screens.test.tsx src/features/explore/__tests__/afterSaveWired.test.tsx src/shell/__tests__/afterSaveMount.test.tsx src/features/plan/__tests__/sheet.test.tsx src/features/ask/anywhere/__tests__/anywhere.test.tsx`, on b88d4c258:

```
 Test Files  20 passed (20)
      Tests  272 passed | 2 skipped (274)
```

- Type check (`pnpm --filter @tonightly/mobile run typecheck`): clean.
- Lint (`eslint` on the four feature folders): clean.
- Two tests in `search/__tests__/screen.test.tsx` changed one lookup each: the results no longer have one wrapper, so they find the first result row.
- Browser check: the web build in Chromium at 390 px, light, with the tests' made-up API. Looked at: place loading and loaded, Takes top and end, search, search while waiting, event loading and loaded. The thing page was not looked at. A scratch script did it; it is not committed.

## Done when

- **Each item listed with its fix and its test:** yes, the table above.
- **The type check is clean:** yes.
- **What needs a real phone is listed, not claimed:** yes, below.

## Needs a real phone (not checked, not claimed)

- The feel of the press on the rows, tiles and links.
- Frames while scrolling search results and a long Takes list on a mid-range Android and an iPhone.
- The photo move, once cards are tagged: iOS and Android, there and back. The tagged box is redrawn when the page's answer arrives; check nothing jumps if that lands mid-move.
- The tab fade, the dimmed results and the content fade-in.
- Reduce Motion, the phone's setting and the app's switch.
- Search with the keyboard open: it stays up, and a tap on a result lands.
- VoiceOver and TalkBack: the loading shapes, "Searching…" and the Takes rows.
- The sticky bar and the after-save tray on the place and event pages, now that a list scrolls them.
- Coming back to a page or to search: the scroll position is kept.

## Known limits

- Switching to a much shorter tab while scrolled far down can still move the page up.
- The Takes tab now keeps its choices (Everyone or People I follow, older pages) when you look at another tab and come back. Before, it reset.
- The event's venue gets two lines: a one-line venue leaves a gap, and a longer address is cut (it is whole on the venue's page).
- On the place page the tagged box holds the photo and its credit line, because the low-data photo part (group P7's folder) draws both.
- The loading place and event pages now have a Back button, where the loaded page has it.
- The menu, a place's events and the map view's "not on the map" rows are not recycled. M5-06 did not list them.

## Left

Nothing in P4. Next: M6-03 (group P3) tags the cards, then the phone check.

## Founder said

Nothing in this session.
