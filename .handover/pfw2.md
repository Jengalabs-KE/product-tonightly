# pfw2: premium feel, web Today, Ask, Explore and place pages (group W2)

Status: finished

Ran as: the model set in the brief, effort high. No helpers or sub-sessions.
Base: `origin/main` at `06399e11c`. Rows PF33 and PF34.

## The four items

| Item | What was wrong | Fix | Test (in `apps/web/app/(consumer)/explore/`) |
|---|---|---|---|
| M4-07 | Some rows and choices did not answer a press; in some only one word was the link | The whole row is the link and presses (trending, why it's trending, full-data events, venue and "About this page" rows, search result). Save-link choices and the search "Filters" line scale and dim. Map pins darken | `motion.test.tsx`, "M4-07" |
| M5-10 | Long pages laid out every card at once | Cards far below the screen are skipped until near (What's on, Explore, search). The first 12 are always drawn | `motion.test.tsx`, "M5-10" |
| M6-11 | A card did not grow into its page | The tapped card, and only that one, shares a name with the next page's heading (`CardGrow.tsx`). The move takes 300 ms. Off under Reduce Motion | `CardGrow.test.tsx`; `motion.test.tsx`, "M6-11" |
| M9-10 | Search loaded as one line of text; the map waited over an empty box; photos popped in and had no size | A results skeleton; a still drawing of streets under the map; width and height on every photo and a 180 ms fade (`Photo.tsx`) | `Photo.test.tsx`; `motion.test.tsx`, "M9-10" |

### Skipped because main already had it
- M4-07: Today, What's on, Explore, the chips on search, collections, sources, privacy, get-the-app, activity and the newer Explore screens already pressed through the shared kit rule. `cards.tsx` and `TodayRows.tsx` needed no press change.
- M6-11: `ExploreCard.tsx` is listed, but its card has no link to a page, so there is nothing to grow into.
- M9-10: the newer Explore screens (`v3/ExploreScreens.tsx`) already load as skeleton cards. Their map is covered by the shared map box.
- M6-11: scroll place on the way back was already kept.

## Checked in a browser here
Production build, made-up data, a stand-in API, a 390 px window in Chromium. No real device.
- Press: rows highlight and dim; choices and cards scale to 0.97; Reduce Motion keeps the dim and drops the scale.
- Long pages (4x slower processor, median of 5): layout and style time on What's on 289 to 133 ms, Explore 180 to 115 ms, search 102 to 90 ms. Coming back landed on the same scroll place. One later change to a height estimate on search was not measured again.
- Card grow: works on full page loads (Today, What's on, Explore) and on in-app links (search, full-data events, trending, why, place to event). No animation under Reduce Motion.
- Search: the waiting cards sit exactly where the results land (421 px from the top at 390 and 1280 px wide).
- Photos: the room is kept while waiting (340 px and 269 px), then it fades in. Under Reduce Motion it just appears.
- Map: the drawing shows in light and dark while the tiles are held back.

## Tests run (only the changed pages and those beside them)
`npx vitest run` in `apps/web` on: explore, trending, u1, search, events, places, activities, map, today, collections.

```
 Test Files  26 passed (26)
      Tests  362 passed (362)
```

- `npm run typecheck` in `apps/web`: clean.
- `npx eslint` on every changed file: clean.
- First-screen weight check: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.` The base commit gives the same line. That page has only 0.1 KB of room left.
- The full suite and the database tests were not run.

Snapshots changed on purpose: the new row links, the `c-far` and `c-grow-to` classes, the photo tags, and generated ids that moved.

## Done when
- Each item listed with its fix and its test: yes, table above.
- Type check clean: yes.
- What needs a real phone is listed and not claimed: yes, below.

## Needs a real phone (not checked)
- Press states on iPhone Safari and on an Android phone.
- The card growing into its page on iPhone Safari (needs a recent version) and on a mid-range Android: does it look right, and is it smooth.
- Scrolling long lists, and coming back to the same place.
- The still drawing giving way to real map tiles on mobile data. The map's settle time was not measured again.
- The photo fade on mobile data, and a real venue photo on the live place page (the stand-in API had none).

## Known limits
- **Going back does not shrink the page into the card.** MOTION.md asks for it. These pages are sent with `no-store`, so the browser does not keep the old one, and in-app back has no animation. It would need a small script in the shared layout (group W1).
- Card grow on the newer Explore screens (off by default) has a unit test but was not tried in a browser. Collections and activity pages use the same parts and were not tried on their own.
- The search skeleton matches the usual list view. With "Things to do" picked there is one chip row fewer, so results land about 42 px higher than the waiting cards.
- Photo sizes are not in the data. The full-data photo list is cropped to 4:3 so nothing moves.
- "Finding things to do…" on Explore and the trending placeholder are still single lines. M9-10 does not list them.
- Trending rows used a class with no style, so their parts were stacked. They now sit side by side, as the code intended.

## Shared lines
- No file outside group W2 changed, apart from this hand-over. `consumer.css`, `globals.css` and `packages/ui-web` are untouched.
- New W2 style file `explore/motion.css`. It is also imported by `ExploreMap.tsx`, `ExploreMapLoader.tsx`, `TodayRows.tsx` and `CollectionRows.tsx` (through `CardGrow`).
- M6-11 relies on two things in W1's `globals.css`: page transitions for plain links, and no animation under Reduce Motion. W1's page fade (`PageFade.tsx`) carries the in-app moves.
- `main` has moved by one commit (guest pages only). No overlap.

## What is left
- `STATUS.md` was not touched. Suggested line: "pfw2: web Today, Ask, Explore and place pages: press, long lists, card grow and loading states done; needs a phone check."
- The branch name carries a vendor's name (decision 146). Rename it when landing.
