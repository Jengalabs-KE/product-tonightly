# Design review: prototype v3, round 1 (pr2 rev1)

Reviewer: a fresh session that did not design, build, fix or review prototype v3 before. Model Opus, effort high. 9 Dec 2026.
Reviewed: `design/prototype-v3/` on `origin/main` at `b86e9f51407bf606acdf9848c701dcf08ddada7c` ("Land pv3"), copied to `/tmp/v3` with `git archive`. This round owns the look; journeys belong to the UX review (pr3a).

## In short

Prototype v3 looks like one calm, Apple-like product in both themes. All 113 screens draw in light and dark, none is unreadable, and the body text passes 4.5:1 almost everywhere. The Nairobi art is original, small, in one flat dusk style, and used on cards, heroes, collections and empty states. One filled button per screen holds on every screen, and no card carries more than one tag.

One major stands: the shared plan page names who said Maybe, who can't go and who hasn't joined, and a friend sees the same names. The kit's privacy rule allows names for In only.

The minors are polish Nilay will notice: icon buttons 36 points, not 44; dark empty states with a bright art tile; prices that break mid-number; the hidden List or Swipe switch; dropdown arrows still on Today and Explore; the place page's second button runs off a 320-wide phone; the Collections row is in no shot.

Round: 1
Findings: 22
Blockers: 0
Majors: 1
1. [major] `plan-join`, `plan-join-2`, `plan-join-friend` (and `plan-calloff-ask` behind its sheet), light and dark. The People group on the shared plan page reads "4 going · 1 maybe: Amani, Zawadi, Kip, Otieno · Njeri maybe", "1 can't go: Achieng left a note for Amani" and "Baraka hasn't joined" with a Nudge button. `plan-join-friend` is the friend's own view and shows the same names. KIT.md (People, "Privacy rule, spec 11 and GD-10"): on shared screens only In is shown by name; Maybe, Pass, Can't and No reply are counts only, and Maybe and Out show by name only on your own private view. The README's "Choices made" does not name a change to this rule, so a friend's Maybe or Can't go is shown to the whole group in normal use. Fix: on shared plan screens name the In people only and show the rest as counts ("1 maybe · 1 can't go · 1 not joined yet"); keep names and Nudge for the organiser's own view and label that view as the organiser's. Owner: pv3.
2. [minor] Every tabbed and navigated screen (73 screens), light and dark. Tap targets under 44 by 44: glass icon buttons (`.gb`: back, share, "…", map, layers, locate, plus) are 36 by 36; chips (34 and 30 high), small buttons (`.btn.sm`, 34) and segment parts (34) have no 44-point hit area; the Today area line "Thursday evening · Westlands" is 18 high; the toast's "Undo" is 32 by 18; the map's "List" is 21 by 18. KIT.md says glass buttons are 44 points (36 only in sheets) and small buttons and chips are drawn with a 44-point hit area; UI plan 2.0 "Touch" asks 44 by 44. The README does not name the change. Fix: `.gb` 44, or keep 36 drawn with a 44 hit area (`::after` inset −4px), and the same hit area on `.chip`, `.btn.sm`, `.seg span` and the area line. Owner: pv3.
3. [minor] Icon tiles on `me`, `activity`, `search`, `social-sources`, `move-done`, `no-account-me`, `take-new`, `decided*`, `still-coming`, `add-people`, dark especially. Each list mixes Cobalt, green, amber and Jacaranda tiles, and Jacaranda (`--accent`) marks Groups (`me`), "Voting closes at 7pm" (`activity`) and the Choma Sundays collection (`search`). KIT.md: one tile colour per list, no rainbow, Jacaranda for Tilly and Maybe only. In dark the white glyph sits on light tiles below 3:1 for an icon: amber #FFB547 1.7:1, green #2FBF68 2.3:1, Jacaranda #D585F5 2.4:1, grey #9EA2AA 2.5:1. Fix: neutral tiles (the kit's `iconNeutral`) or a dark glyph on light tiles in dark; no accent outside Tilly and Maybe. Owner: pv3.
4. [minor] `plans-empty`, `search-empty`, `takes-empty`, `explore-offline`, `today-offline`, dark. The empty and offline drawings carry their own pale tile (light blue, pink, cream, light grey) inside the SVG, so each dark screen shows a bright block; the colour does not switch. These four drawings are also generic icons (table and calendar, map and lens, speech bubble, cloud), not the Nairobi Plansy scenes F6 asks for. Fix: transparent backgrounds in the SVGs (or a dark variant), and draw them in the scene style (an empty rooftop table, a parked matatu at night). Owner: pv3.
5. [minor] `today-4`, light and dark (F6 "also for collections"). The Collections row with `cover-jacaranda` and `cover-late-night` sits below the last Today shot; `today-4` ends at Friends lately, though the README says it shows collections. The covers exist and look right when Today is scrolled to the end (checked in Chromium), but no screen or shot Nilay opens shows them. Fix: scroll `today-4` to the end, or add a `today-5` shot. Owner: pv3.
6. [minor] 320 wide (phone frame narrowed to 320 in Chromium), main screens, light and dark. On `place` and every place-page screen the "Book with Tilly" button runs off the screen (its right edge at 366); on `takes` and `profile-takes` the "Useful" reaction chip runs off; on `today` the Ask Tilly line wraps to two lines inside a 40-high pill; on `explore` "See all" wraps beside "Trending places and events". `vote-list`, `plan-join`, `new-plan` and `welcome` hold up. Fix: let the place buttons shrink or stack, wrap the reaction chips, keep the search pill to one line with an ellipsis, shorten the shelf title. Owner: pv3.
7. [minor] `plan-join`, `plan-join-2`, `plan-join-friend`, `vote-none`, `pitch-search`, `pitch-search-friend`, `pitch-search-12`, `explore-map-pin`, light and dark. Prices break mid-value: "Pitched by Amani · Kilimani · KES" ends one line and "1,200 pp" starts the next; on the pitch cards and the map card the reason runs to three lines beside the score pill. Fix: a non-breaking space inside every price ("KES 1,200"), drop the price from the "Pitched by" line, or put the score on the art as the place cards do. Owner: pv3.
8. [minor] `vote-swipe`, light and dark. The List and Swipe switch is drawn but hidden under the swipe card (the card starts at 100, over the switch), the card behind does not show, and the lower fifth of the front card is empty. `vote-list` shows the switch, so the two halves of one control look different. Fix: start the card below the switch, or drop the switch here (the nav already has the list icon) and from `vote-list` too. Owner: pv3.
9. [minor] `new-plan`, light and dark. On first view the second "How do we decide?" choice ("Join and pitch, then vote") sits under the dock, so the screen's main choice shows one of its two options (round pv3-r1 finding 21, still open). Fix: put the choice above Time and Who, or shorten the dock. Owner: pv3.
10. [minor] `account-ask`, light and dark. Behind the sheet the page is the rooftop art, 360 high, then an empty dimmed band down to the sheet; it reads as a broken page. Fix: draw the guest place page behind the sheet, as `add-to-plan` and `place-alert` do. Owner: pv3.
11. [minor] F12 "dropdown arrows": every Today screen ("Westlands ⌄" in the area line), `explore` and `explore-filtered` (the "KES–KES KES ⌄" chip), `kit` ("KES ⌄"), light and dark. The README says "no dropdowns, all rows use a chevron". Fix: the price chip opens its sheet with no arrow (as Filters does); the area becomes a plain tappable line or a "Change" link; or name the exception in the README. Owner: pv3.
12. [minor] Honest design (part 5), light and dark. The Trending numbers "Up 3× this week", "Up 2× this week", "Up 60%", "4.6 · 80 Takes" and the map card's "34 open in Westlands" are not marked as example numbers on `today`, `today-2`, `today-new`, `today-reliable` and `explore` (pv3-r1 finding 23, still open); Talked about online is marked. `today-offline` says "Votes and saves wait until you're back", while `vote-offline` and part 5 say nothing is kept to send later (pv3-r1 finding 14, still open). Fix: "Example numbers" in the Trending row's line and on the map card; one offline rule, as on `vote-offline`. Owner: pv3.
13. [minor] `taste-needs`, `taste-needs-ticked`, `taste-needs-declined`, `join-needs`, `join-needs-ticked`, `join-needs-declined`, `join`, `join-ticked`, light and dark. "Can't travel to: Karen" is on and "Most I'll spend: 2,000" is chosen before the person taps anything; on `join` these limits filter the whole group's places although the friend never set them. Food needs were fixed to start empty; travel and spend were not. Fix: nothing chosen until the person taps (or "Anywhere is fine" and "No limit" as the defaults). Owner: pv3.
14. [minor] `shots/guest-join-light.png`, `shots/guest-join-dark.png`. The committed shots are stale: they still show the organiser's note "Baraka can't do late, so we start at 8", a friend's own limit named on the guest screen, which the pv3-r1 fix removed from the code. A fresh `shoot.py` run changes these two files (the other 224 match). Nilay judges from the shots and the private page. Fix: re-shoot `guest-join` and republish the private page. Owner: pv3.
15. [low] Screen files, both themes (KIT.md rule 4, tokens only). Seven inline `color:#FFFFFF` on art titles (`screens-account.js:5` twice, `screens-explore.js:75`, `:122`, `screens-plan.js:155`, `:260`, `:322`, `screens-today.js:10`); px font sizes (`screens-account.js:5` 26px, `screens-explore.js:77` and `:124` 17px, `screens-plan.js:204` 30px); about 20 px radii, with thumbnails drawn two ways (10px in `planThumb` and the `add-to-plan` rows, 12px in `listCard` and the pitch cards); `styles.css:104` dark segment thumb `#4A4D55` instead of `--seg-thumb`. Fix: an on-photo text token in `.ov`, type through classes, radius tokens, one thumbnail helper. Owner: pv3.
16. [low] `styles.css:281`, `screens-explore.js:71`, `screens-takes.js:4`, `:42`; `plan-called-off`, `take-posted`, dark. `--rating` is used but not defined, so stars fall back to ink by chance, and the `take-new` star input is ink at 34 where KIT.md asks Cobalt at 40 for the tappable Take stars. The toast fills with `--text`, so in dark it turns near-white; the tokens have `--toast` and `--on-toast`. Fix: add `--rating` in `build-tokens.py`; use the toast tokens. Owner: pv3.
17. [low] Alignment, light and dark. Lists and chips inside an extra `.pad` get a 32-point inset instead of 16: `join-cant` (the switch group), `place-alert` and `book-tilly` (sheet lists), `tilly-entry` (chips). `time-picker`'s am and pm column does not line up with the 8 and 00 row (pv3-r1 finding 26, still open). Fix: drop the extra `.pad` around `grp()` and `chips()`; align the am/pm column with the wheel rows. Owner: pv3.
18. [low] Art and controls collide, light and dark. `event`: the art's music note sits behind the Share button. `explore-map`, `explore-map-pin`: the Benga Thu pin sits under the layers and locate buttons, and the KILIMANI label hides under a pin. `matatu-art.svg`: the lettering is cut at the top and covered by the glass tag and score on `today-2`, `today-new`, `today-weekend`, `explore` and `art` (pv3-r1 finding 24, still open). Fix: move the note and the lettering down in the SVGs; keep pins clear of the control column. Owner: pv3.
19. [low] Light only, contrast just under 4.5:1. Search placeholders on `--fill` (`add-people`, `pitch-search`, `pitch-search-friend`, `pitch-search-12`, `take-dish`: 4.35:1); muted meta on a selected option card (`simply-decide`, `second-best`, `plan-solo`, `vote-ended`: 4.41:1). Fix: placeholder in `--text-2`, and `--text-2` for meta on selected cards. Owner: pv3.
20. [low] `me` and `no-account-me` show Low data off; `me-theme` shows it on. Fix: one state. Owner: pv3.
21. [low] "Stand-in art" (README choice 1) labels the place hero and the Take cards only; the `event` hero, plan cards, swipe cards, pitch cards and the "It's on" heroes are not labelled. Fix: label every page hero where art stands in for a venue photo, or say in the README that cards are exempt. Owner: pv3.
22. [low] `README.md:29` says "85 screens, each in light and dark (170 shots)"; the prototype has 113 screens and 226 shots (its own table lists 113). The guest screens show `plansy.app`, a domain nobody has checked or holds (`brand/NAME.md:22`). Fix: correct the count; use a placeholder address until a domain is chosen. Owner: pv3.
Screens looked at: 113 of 113, light and dark
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

Yes. `.handover/pv3-build.md` (removed from `main` in `1a057e12`; read from `4fea59db`) has the builder's test output (check.py PASS, shoot.py, the changed-paths check), a self-check against the brief line by line, known limits, and its model and effort. The two fix hand-overs (`pv3-fix1.md`, `pv3-fix2.md`) and three earlier review files (`pv3-r1.md`, `pv3-r2.md`, `pv3-c2.md`) show the build went through its own rounds before this design round. One gap: the build brief's "Done when" is not in the repo, so it was judged from the self-check.

## Nilay's points and the look

| Point | Result | Note |
| --- | --- | --- |
| F5 light and dark, cleaner, Apple-like; follows the phone, switch in Me | **Met, with minors** | Every screen in both themes; no screen unreadable; dark is grey, never black. `me-theme` has System, Light, Dark (System follows the phone) and Low data. Apple-like: large titles, inset grouped lists, glass tab bar, capsule buttons, one filled button. Gaps: 36-point icon buttons (2), dark icon tiles and empty art (3, 4), prices breaking (7), small alignment slips (17). |
| F6 Nairobi art, Plansy style, also collections | **Met, with minors** | 13 original flat SVGs, 0.7 to 3 KB, one dusk palette, no faces or brands. Clearly Nairobi: the matatu with Swahili lettering, nyama choma on the grill, the jacaranda cover, the skyline with a round-topped tower. Generic: live music, DJ night, brunch, garden and the four empty drawings (4). Used on cards, heroes, swipe cards, "It's on", taste tiles and empty states; collections only off-shot (5). |
| Art direction | **One style** | Flat shapes, night blue, Cobalt, Jacaranda and lamp amber; the same light and line weight in every file. Lamp amber stays inside art (README choice 2). |
| F7 immersive Today | **Met** | Netflix-style rows that change with the hour and the day (`today-late`, `today-weekend`), big plan hero, tall picks with a rank feel, Trending with three lists. |
| F10 Explore not a boring list | **Met** | Map card on top, a clean drawn map with art pins, a pin grows and a card rises, search as you type, a full place page. The map is plain grey and white, Apple Maps-like rather than "premium"; acceptable for a drawn map. |
| F12 dropdown arrows | **Partly met** | Plan rows use chevrons; Today and Explore still have down arrows (11). |
| F22 the same ideas everywhere | **Met** | Takes, Activity and the place page use the same cards, art, chips and lists. |
| Kit consistency | **Mostly met** | One filled button on top on every screen (Chromium count, sheets included); three button styles; at most one tag per card or row (Chromium count). Unnamed changes: 36-point icon buttons (2), rainbow and Jacaranda tiles (3), the privacy rule for Maybe and Can't (1), missing `--rating` and toast tokens (16), hard-coded values (15). |

## Look for 1 to 5: what I checked and found

1. **Both themes.** 226 shots, all present. My own contrast sweep in Chromium (every visible text node, composited background, opacity included, text on art skipped and judged by eye) found only the light-mode near misses in 19 and the time wheel's faded numbers (iOS style, left as is). No colour fails to switch except the empty art (4) and the toast (16). No art or icon vanishes in dark, though the dark icon tiles are weak (3).
2. **Apple-like and clean.** Tap targets (2), prices and reasons wrapping (7), the hidden switch (8), the new-plan choice (9), `account-ask` (10), alignment (17), collisions (18). 320 wide: 6. Below the fold: Today scrolled to the end, place page to the end.
3. **Art.** See the table above.
4. **Kit.** See the table above; per-file values in 15.
5. **States and honesty.** Every row has its empty, loading, error, offline or guest states drawn (Today: empty, loading with a failed row, offline, guest; Explore: offline map, search empty, guest place page; Plan: empty plans, nobody joined, no votes, tie, called off, offline vote, guest; account: code errors; Takes: empty). Social numbers on Talked about online and the sources sheet are labelled examples; TikTok shows "No data yet" and Instagram "Not connected yet", never a number; "Few left" names the seller and when it was checked. Gaps: 12, 13, 21. No "tonightly" and no AI vendor name on any screen (check.py and my scan). Made-up people only, initials on grey. First screen: all page files and all art together are 198 KB, under 300 KB; art is lazy-loaded and each file is under 4 KB; Low data is in Me and Appearance.

## Severity notes

- 1 is major, not minor: it is a promised privacy rule (KIT.md, spec 11, GD-10) that a friend sees broken in normal use, and the README does not name a change to it.
- 2 is minor: it does not give a wrong result, but it is unnamed and on 73 screens; it is one CSS change.
- Rows 3.4 and 3.5 are entry points only (`why-won`, `vote-ended`, `decided`, `tilly-entry`, `book-tilly`); no finding is for that session.

## Tests I ran

On the copy only (`git archive origin/main design/prototype-v3 brand … | tar -x -C /tmp/v3`), each in `timeout 900`:

- `python3 /tmp/v3/design/prototype-v3/shoot.py`: "226 shots for 113 screens". 222 of the new shots match the committed ones pixel for pixel; `guest-join` light and dark differ (stale, finding 14); `explore-map-light` and `explore-map-pin-dark` differ only in a few anti-aliased pixels by the map buttons.
- `python3 /tmp/v3/design/prototype-v3/check.py`: PASS.

```
journey ok to tap: First open to Today with no account (6 screens)
journey ok to tap: Sign-up (keeps what was saved on the phone) (8 screens)
journey ok to tap: Sign-in (a returning person goes straight to Today) (4 screens)
journey ok to tap: Explore to place page to Add to plan (6 screens)
journey ok to tap: Simply decide, keep the first pick (7 screens)
journey ok to tap: Simply decide, a no, and the second best (the group answers) (4 screens)
journey ok to tap: Simply decide, the second best rejected too (5 screens)
journey ok to tap: Group of 1: Simply decide alone (4 screens)
journey ok to tap: Full vote: organiser sets up Join and pitch (9 screens)
journey ok to tap: Full vote: a friend joins, pitches and votes (10 screens)
journey ok to tap: Friend joins with a food need (health facts asked first) (8 screens)
journey ok to tap: Friend joins, food needs declined (nothing saved, joining goes on) (8 screens)
journey ok to tap: Group of 12: pitch your one spot (1 each, merged) (4 screens)
journey ok to tap: Time up with a tie: the organiser picks (4 screens)
journey ok to tap: Time up with no votes (3 screens)
journey ok to tap: Nobody has joined yet (2 screens)
journey ok to tap: Organiser calls the plan off, then undoes it (F17) (4 screens)
journey ok to tap: Guest join (no app, no account) (4 screens)
journey ok to tap: Leave a Take (6 screens)
journey ok to tap: Location asked first: Near me and Right now (7 screens)
journey ok to tap: Sign-up with a food need (health facts asked first) (9 screens)
journey ok to tap: Sign-up, food needs declined (nothing saved, sign-up goes on) (9 screens)
journey ok to tap: Health facts have their own yes (3 screens)
113 screens, 226 shots expected, 13 art files used
PASS
```

- My own checks on the copy (Playwright and Chromium, scripts kept outside the repo): for all 113 screens in both themes at 390 by 844, filled buttons on top (sheets and docks counted), tags per card, text contrast, tap targets, overflow and cut text, broken images, type under 12; the same sweep with the phone frame at 320; shots at 320 of `today`, `explore`, `place`, `takes`, `plan-join`, `vote-list`, `new-plan`, `welcome`; Today scrolled to the end; a scan of the screen files for hex colours, px sizes and undefined tokens; the page weight.
- I looked at all 226 shots (contact sheets of eight screens, light beside dark) and at full size where something looked off.
