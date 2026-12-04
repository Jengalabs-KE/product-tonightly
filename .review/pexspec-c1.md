Check: 1
Fixed: 4
Still open: 2
Tests: pass

1. [major] docs/product/20-explore-and-things-to-do.md:731 Worked Ask 7 ("rooftop bars tonight") still sends `kinds: [place]`, `categories: [rooftop_bar]`, and its cards "Sky Deck", "Level 9" and "Cloud Lounge" are rooftop bars and a lounge. Under the new rule (line 52) these are things to do of kind `Bars and clubs`, and Ask 2 (line 667) already shows "Sky Deck" as a thing to do. A builder who turns Ask 7 into a test would query the wrong kind and the wrong category. Fix: change the request to `kinds: [activity]`, `categories: [bars_and_clubs]` (or `[activity, place]` if the bar's place row stays visible, see 2), and name the cards as things to do.
2. [major] docs/product/20-explore-and-things-to-do.md:52 The spec makes a bar "the venue as a standing night out", linked to its place row (line 74; the plan's `pex22` matches 90% of list rows to a place). The bar is also in `places` from the bulk data fill. Nothing says whether the place card is then hidden, merged or shown as well. With `kinds` left at all three (Ask 2, Ask 3, Tonight), the same bar can come back twice, once as a place and once as a thing to do, and the mix rule (line 207) counts it under two categories. Fix: add one rule, for example "a place that has a `Bars and clubs` thing to do is shown only as that thing to do in Explore; its place page stays", and say which id saves and `been_before` use.
3. [minor] docs/product/20-explore-and-things-to-do.md:162 Tonight puts "events first, then places, then things to do". Bars and clubs are now things to do, so at night every restaurant (a place) ranks above every bar. That may not be meant. Fix: say whether `Bars and clubs` ranks with places at night, or confirm the order on purpose.
4. [minor] docs/product/20-explore-and-things-to-do.md:233 `filters.free` ("Free only"), the budget cap (line 232, a hard limit at line 206) and the reason `price.free` (line 320, "The item costs nothing") do not say what happens to a thing to do whose price is "not stated", the new third state from line 79. Fix: say that "not stated" never passes `filters.free`, how it meets a budget cap (kept with no price reason, or left out and counted in `leftOut`), and add "Price not stated" to the card `price` examples (line 275).
5. [minor] docs/product/20-explore-and-things-to-do.md:115 The OpenStreetMap tag list for the long list (`pex21`) has `nightclub` but no bar, pub or lounge tags, so open map data will not feed the new kind beyond clubs. Fix: add `bar` and `pub` (amenity tags), or say the long list leaves bars out on purpose.
6. [low] docs/product/20-explore-and-things-to-do.md:108 "These map onto the Family, Culture and Wellness groups planned for V1 (`03`)": `Bars and clubs` maps onto none of them; it belongs to the MVP Nightlife group (`03-feature-catalogue.md:322`). Fix: add Nightlife to the sentence.

## Verdict on points 1 to 4

- Point 1 (bars and clubs, eleventh kind): stated. Line 52 (bar, rooftop bar, lounge or club is a thing to do of kind `Bars and clubs`; the venue as a standing night out with its regular hours; a dated club night stays an event). Line 51 (somewhere you go only to eat, such as a restaurant, stays a place). Lines 73, 90 and 104 (eleven kinds, the new row). Line 106 (a rooftop bar whose page sells the view and sunset may be `Views and sundowners`; a restaurant is never a thing to do). Line 60 (side-by-side example). Fixed. Findings 1 and 2 are contradictions left elsewhere.
- Point 2 (about 71 rows, about 40 at night, real source page, no day trips, `pex05` kept): stated at line 9 (D6) and line 114 (the source table row, still `pex05`). Fixed. The D6 line credits "Nilay, 4 Dec 2026" for the whole sentence; the build plan's `pex05` row (plan line 775) gives the same terms under his "Accept ~71 rows", so this is not a false claim.
- Point 3 (map point from the cited page or free open map data, no paid geocoder): stated at line 75. Fixed.
- Point 4 ("Free" only where the page says so, else "not stated", the default until Nilay decides): stated at line 79, "This is the default until Nilay decides what proves free". It does not say Nilay set it. Fixed. Finding 4 covers the filters that still need to handle "not stated".

## Nothing else changed

```
$ git diff --stat 0d35a481 62644ef0
 .handover/pexspec-fix1.md                   | 20 ++++++++++++++++++++
 docs/product/20-explore-and-things-to-do.md | 22 +++++++++++++---------
 2 files changed, 33 insertions(+), 9 deletions(-)
```

Only the spec and the fix1 hand-over changed. Every spec hunk serves points 1 to 4: D6 (point 2), the place / thing-to-do test (point 1), the side-by-side example (point 1), the kind, point and price field rows (points 1, 3, 4), the kinds heading, the new kind row and the rooftop sentence (point 1), the source row (point 2), and worked Ask 2 (point 1, the rooftop bar).

## Searches run

```
$ grep -nE "120|ten kinds|10 kinds|71" docs/product/20-explore-and-things-to-do.md
9:   D6 ... about 71 by hand, about 40 of them at night ...
114: Our own list of about 71 Nairobi things to do ...
532, 534, 541-550: migration file names and timestamps only (20261206120000 and so on)
```

No `120` about the list, no "ten kinds" or "10 kinds". Line 73 and 90 say "eleven".

```
$ grep -niE "free|bar\b|bars|club|drink|rooftop|day trip|geocod|lounge|nightlife|pub\b" docs/product/20-explore-and-things-to-do.md
```

Hits read one by one: 8, 9, 19, 46, 52, 60, 75, 79, 102, 103, 104, 106, 114, 115, 149, 207, 233, 245, 275, 320, 341, 364, 424, 667, 721, 729, 730, 731, 733, 737, 738, 751, 759. Results:
- 731 to 737 (Ask 7) treats rooftop bars and a lounge as places: finding 1.
- 115: finding 5. 233, 275, 320: finding 4.
- 149 (nightclub day parts on places) and 207 ("never all bars") still read sensibly once finding 2 says how a bar's place row and its thing to do relate.
- 721 (Ask 6, sundowner at "Sky Deck", thing to do, best at sunset) fits line 106.
- 751, 759 (club nights as events) fit the dated-night rule.
- No "drink", "day trip" or "geocod" hit outside the fixed lines.

```
$ grep -nE "pex20|pex21|pex22|pex23|pex24|pex05|dedup|duplicate|twice|rooftop_bar|bars_and|sundowners|kinds:|place_id|same venue" docs/product/20-explore-and-things-to-do.md
```

The `pex20` and `pex24` rows (lines 541, 542, 558 to 567, 613 to 640) list no kinds, so they hold nothing against the eleventh kind. `rooftop_bar` appears only at 731 (finding 1). No dedupe or "same venue" rule anywhere (finding 2). Other `kinds:` requests (652, 706, 767) are day Asks with no bars.

Not checked here, as the brief says: the plan rows for `pex05` and the Explore plan, `pex20` and `pex22` accepting the new kind, and what proves free.
