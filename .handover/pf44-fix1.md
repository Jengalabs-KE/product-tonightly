Status: finished
Model and effort I ran as: Sonnet 5.6 (claude-sonnet-5-6), medium
What I did: fixed both round 1 majors. The page now has a row each for the live web and phone Explore, and the sentence
under the table is true. p1's hand-over has a self-check and known limits. The readable copy matches.
Files changed: docs/quality/HOURS-AND-RATINGS-2026-12-22.md, .handover/pf44-p1.md, .handover/pf44-fix1.md
Wiring files touched: none

## Where each cell comes from (read from code, not walked)

- Web, no hours and no rating: `apps/web/app/(consumer)/explore/places-explore.tsx:145` draws `PlaceTile`;
  `apps/web/src/consumer/components/cards.tsx:14-41` has no hours or rating line. With filter chips,
  `apps/web/app/(consumer)/explore/chips.ts:95-107` (`fromRanked`) drops the flags.
- Phone, no hours: `apps/mobile/src/features/explore/hub/words.ts:112` words the `hours_unknown` flag, which the
  server sets (`supabase/migrations/20261201120100_b25_02_search.sql:401`). Cards show it
  (`components/ItemCard.tsx:196` and `:268`).
- Phone, Trending now places: `hub/trending.ts:43` builds them with `fromContractPlace` (`hub/cards.ts:307-310`),
  whose flags come from the place status only. So they show nothing about hours.
- Phone, no rating: `components/ItemCard.tsx:259` draws a rating only when there is one.

Differences from the brief and the review:
- The phone does not show "Hours not checked yet" everywhere: Trending now places show nothing. The page says so.
- The web files are under `apps/web/app/(consumer)/explore/`, not `apps/web/src/consumer/explore/`.

## Tests run and result

No code test is due (text only). The three checks:

`grep -n -E "Explore|Where there are no hours" docs/quality/HOURS-AND-RATINGS-2026-12-22.md`: pass

```
92:| Explore, web (list, map, search by name, filter chips) | Nothing about hours | Nothing about ratings |
93:| Explore, phone (home rows, See all, search) | "Hours not checked yet". Under Trending now, places show nothing | Nothing about ratings |
98:Where there are no hours, none of these guesses, but not all of them say "not known" either: the web Explore, the
```

The sentence runs on to lines 99-100: "phone's Trending now places and, for most places, the top of the phone place
page say nothing about hours."

`grep -n -E "^## (Self-check against the brief|Known limits)" .handover/pf44-p1.md`: pass

```
63:## Self-check against the brief
83:## Known limits
```

`git diff --name-only origin/oracle/pf44...HEAD`: pass (this file is added by the commit that follows)

```
.handover/pf44-p1.md
docs/quality/HOURS-AND-RATINGS-2026-12-22.md
```

## Self-check against the brief

- One row for web and one for phone, both columns filled: lines 92-93; code lines above.
- No row presents the made-up-data v3 Explore: `grep -n "new Explore"` on the page prints nothing.
- The sentence is true for every row: it names the screens that say nothing about hours.
- The readable copy matches: I updated the same private Doc (https://claude.ai/artifact/9iWdBJpqxfaKQENkj6sCtY) with
  the two rows and the sentence. Saved directly, not as a suggestion. No second copy.
- p1's hand-over has the self-check and known limits: second grep.
- Only listed files changed: third check.
- Finished and pushed: committed. This is a server session, so nothing is pushed; the kit pushes.

## Known limits

- Screens were read from code, not walked in a browser or on a phone.
- I ran no code test and re-counted no figure.
- The other rows of the table (search results, place pages) were not re-checked by me.

## What is left or risky

- Review findings 3 to 9 (minors and lows) are not changed. They go to open items.
- p1's self-check records one shortfall: for venue websites the page gives an upper limit, not how many publish hours.

## Founder said
nothing
