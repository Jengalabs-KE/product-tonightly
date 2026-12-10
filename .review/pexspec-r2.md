Round: 2
Findings: 6
Blockers: 0
Majors: 1

Reviewed: only the fix diff, `git diff 7c233978 cdcbd0e2 -- docs tests` (the spec `docs/product/20-explore-and-things-to-do.md` and the new `tests/unit/explore-spec-bars.test.ts`), with `.review/pexspec-r1.md` and `.handover/pexspec-fix2.md`. Goal: bars and clubs kind, about 71 rows with about 40 at night, open map points, free only where the page says so (Nilay, 4 Dec).

## The three round 1 majors

1. **Round 1 not earned: fixed.** `.handover/pexspec-fix2.md` now has a definition of done with one row per edge case and the spec line that answers it (the line numbers match the spec at `cdcbd0e2`), a failing-first run (4 failed) and the passing run, plus tsc, eslint and grep output. Gaps are in finding 5 (minor).
2. **"One bar, one card": not fixed.** The double card is gone for a bar with a live `Bars and clubs` thing to do. But the new `categories` line and the new Ask 7 request make the app lose every bar that is only a place (finding 1), and the rule does not cover a rooftop bar of kind `Views and sundowners` (finding 2).
3. **Tonight order: fixed.** Line 167 now ranks places and things to do together by score, and Ask 3 (line 684) puts bowling ahead of "Mama Grill". "By score" is defined: the weighted sum in "Ranking inside a window" (lines 193 to 213, one weight set per window), then the mix rule. No other line, table or Ask in the spec still gives "then places, then things to do" (grep of the spec and all `.md` files outside `.review` and `.handover`). The ranking rules (line 213) put only events first, which matches.

## Findings

1. [major] docs/product/20-explore-and-things-to-do.md:56 and :736 Bars that are only places drop out of bar searches. Line 56 says the place categories `drinks-bars`, `drinks-rooftops` and `nightlife-clubs` "never match the place". Read as written, a bar with no live thing to do (most Nairobi bars: the vendor and open-map import, against about 40 hand-made night rows) is never returned by a bar category, which contradicts line 54 ("A bar with no live thing to do shows as a place, as before"). So `kinds: [place]`, `categories: [drinks-bars]` returns nothing, and the reply does not say why: `empty` offers only another day, area or window (line 269). Line 55 tells the person to ask for `kinds: [activity]`, but that also misses those bars. Ask 7 now sends `kinds: [activity]`, `categories: [rooftop_bar]`, so "rooftop bars tonight" shows only rooftop bars that have a thing to do, never the other rooftop bars in the app. A second reading of line 56 is also wrong: if the categories match the `Bars and clubs` kind itself, `rooftop_bar` returns every bar and club, not just rooftops, because the kind has no rooftop split. Suggested fix: say a bar category matches a bar once, as its thing to do when one is live, else as the place; the thing to do carries its place's category so `rooftop_bar` (or `drinks-rooftops`) narrows to rooftops; Ask 7 sends `kinds: [activity, place]` (or all kinds); line 55 says `kinds: [place]` leaves out only bars that have a live thing to do.
2. [minor] docs/product/20-explore-and-things-to-do.md:54 and :111 The rule covers only a live `Bars and clubs` thing to do. Line 111 still lets a rooftop bar be `Views and sundowners` instead, and line 59 lets one place offer several things to do. Such a rooftop bar shows as a place and as a thing to do (round 1's double card), and `rooftop_bar` matches neither. The fix also made round 1 finding 7 worse. Line 54 now says "Sky Deck" is one card, but "Sky Deck" is a `Bars and clubs` card in Ask 2 (line 672) and a sundowner thing to do in Ask 6 (line 726). With both live, Ask 6 (all kinds, tonight) shows "Sky Deck" twice. Suggested fix: apply "one card" to any live thing to do of a bar place, of either kind, and show it once, or keep one kind per venue. Make "Sky Deck" the same kind in Ask 2 and Ask 6.
3. [minor] docs/product/20-explore-and-things-to-do.md:54 Swapping the place card for the thing-to-do card changes the item id, and the spec does not say what follows it. A bar hidden with "Not for me" as a place (`item_hides` stores kind and item, line 579) comes back as the thing to do once that row goes live, although line 513 says "Hides always remove the item". The place's save does not show on the new card. `taste.been_before` counts visits and plan wins on the place, so "You've been here 3 times" is lost for bars. When the thing to do stops being live, the card turns back into the place, and a save of the thing to do points at a hidden row. Suggested fix: say hides, saves, visits and plan wins of a bar place and its linked thing to do count for both, keyed on the place id.
4. [minor] docs/product/20-explore-and-things-to-do.md:54 The fix chose how bars are shown ("One bar, one card", and dropping bars from `kinds: [place]`). It sits right after Nilay's quoted answer on line 52 and reads as decided. It is not marked as a proposal and is not in "Open points for the founder". Suggested fix: mark it "proposed by the review fix, 4 Dec 2026; the founder to confirm" and add it to the open points.
5. [minor] .handover/pexspec-fix2.md:19 The definition of done lists round 1's edge cases but none that the fix itself added: `kinds: [place]`, a bar category with no live thing to do, all kinds, a thing to do that stops being live, and a sundowner rooftop bar. The "Rooftop bar that sells the sunset" row points at the sunset reason and Ask 6, which do not say which kind such a bar gets. The four new tests only look for fixed strings, so they passed while finding 1's conflict stood. The pasted vitest output is cut down to the summary lines. Suggested fix: add these cases, each with the spec line that answers it, and paste the full vitest output.
6. [low] docs/product/20-explore-and-things-to-do.md:684 Ask 3's spoken reply now says "then the rest by score". That shows the ranking method in the product reply, where line 289 keeps scores out of the reply. Suggested fix: "Events first, then the best of the rest", or drop the clause.

Tests run by this review (only these; not the full suite, no GitHub Actions). Dependencies installed first with `pnpm install --frozen-lockfile --filter @tonightly/tests... --filter .` (exit 0).

`cd tests && timeout 900 pnpm exec vitest run unit/explore-spec-bars.test.ts`:

```
 RUN  v5.1.2 /home/user/product-tonightly/tests


 Test Files  1 passed (1)
      Tests  4 passed (4)
   Start at  10:12:42
   Duration  210ms (transform 62%, import 20%, tests 9%, worker 8%)
```

`pnpm exec tsc --noEmit` in `tests/`: no output, exit 0.
`pnpm exec eslint unit/explore-spec-bars.test.ts` in `tests/`: no output, exit 0.

The tests pass, but they check fixed strings only, so they do not catch finding 1 (see finding 5).

Tests: pass
Verdict: fix needed
