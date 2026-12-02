# Review g3disc, round 1

Branch `oracle/g3disc` (d40d712) against `main` (3b27c12, carries G0 kit 95f26ff). Reviewer: fresh session, Opus 5.5, effort high.
Only the group's files changed: `screens-discover.js`, `styles-discover.css`, `.handover/g3disc-design.md`.

Round earned (decision 144 (6)): yes. The hand-over has a self-check that mirrors a done list item by item, the check results (shoot.py, check-kit counts before and after, board frame count), scores and known limits. The design brief itself is not in the repo, so its "Done when" was read from that mirror (finding 20).

Every blocker and major in `02-discover.md` is fixed: the menu allergen blocker and all 26 majors (checked on the shots, light and dark, and in the code). What is left is new: content stuck under the dock, two screens that stop short of 9, and cross-screen facts that disagree.

Round: 1
Findings: 21
Blockers: 0
Majors: 5
1. [major] allergies (screens-discover.js:75) Scores 8.5: at full scroll the last severity row ("Shellfish · Hide dishes with it, still show the place") stays under the dock fade (content ends at y 754, dock starts at 726), so the last line of the safety settings can never be read clearly. Same cause makes persona and diet overlap by about 10px. Fix: end every docked screen with a spacer at least as tall as its dock (button + note + 24), for example a local `dz-dockpad`; KIT REQUEST: a `.main.has-dock` padding sized to the dock. Re-shoot at maximum scroll.
2. [major] taste (screens-discover.js:109) Scores 8.5: at full scroll the last tile row (Dancing, Comedy, Bars) never clears the dock, so three choices are half-hidden behind the fade. The Nyama and Street food stand-ins are both grilled meat on a tray and read as the same tile. Fix: the dock spacer from finding 1; swap one of them for another stand-in already in `photos.js` (no new photos).
3. [major] event (screens-discover.js:335) Scores 8.5: at full scroll the source footnote and its "Report a problem" link stay under the two-button dock, so the report link can never be read or tapped (a safety and takedown path). In the collapsed nav the title "Afro House Sundowne…" runs under the share button. The glass buttons still turn orange-brown on the sunset poster. Fix: dock spacer (finding 1); give the collapsed title room for two right buttons or drop it; strengthen `dz-topscrim` until the buttons read neutral.
4. [major] collection (screens-discover.js:191-206) Scores 8.5: the hero stand-in is a murky dusk awning with no rooftop or view, the weakest image in the group under the page's biggest title. The page says 24 places and ends after 3 with no "See all 24" or more rows. The card quotes ("Best sunset seat in Westlands…") have no author, so they read as filler. Kanzi shows saved in search but unsaved here. Fix: use a brighter rooftop stand-in for the hero (each photo once per screen); add an end row "See all 24 rooftops"; credit the quote ("Plansy team" or "from 32 Takes"); read saved state from one source.
5. [major] menu (screens-discover.js:285-294) Scores 8.5: a 42-dish menu shows one section, "From the grill · 12 dishes", with 5 dishes and then stops. There is no category bar and no way to the other 37. The section holds Kachumbari (a salad) and naan. Lamb chops show a skewer photo. A top-tier menu (Uber Eats, Deliveroo) has a sticky category bar and every section. Fix: add a category chip bar under the filters (Grill, Curries, Breads, Sides, Drinks) and at least two more sections, or show 3 dishes per section with "See all 12"; move Kachumbari to Sides and naan to Breads.
6. [minor] search, filters, saves, weekend, event, perm-location: facts disagree across screens. Lantern House is 6 min in search and right-now but 9 min on event and the location map. The search price chip says "Under KSh 2,500"; the filters sheet has "1k – 2.5k" on. Search shows "Filters 2"; the sheet has 5 or more filters on (open now, price, distance, safe for my crew, rating, room for 6). Room for 6 while the crew is 5. Nightjar is saved in saves, unsaved in search. "Kamau, Zara +2 going" (weekend) vs "+3 going" (event). Fix: one data object per place and event at the top of the file and read from it.
7. [minor] collection-empty (screens-discover.js:207) "No halal rooftops open now. Lantern House opens at 5pm" at 6:42pm, while every other screen shows Lantern House open till 12am. Fix: name a place that opens later ("opens at 8pm") or change the reason.
8. [minor] right-now-error (screens-discover.js:263) "Location is off" while the header still says "Westlands · 6:42pm · 38 open" with the location arrow. Fix: header "Pick an area" with no count when location is off.
9. [minor] weekend-empty (screens-discover.js:232) the body says "Friends going is on", but that chip is off screen at the end of the row and no visible chip is selected. Fix: scroll the chip row so "Friends going" shows on, or add "Turn off Friends going" as the action.
10. [minor] weekend (screens-discover.js:231) footnote promises each event "says when we last checked", but the rows no longer show a checked time. Fix: say it on the event page only ("Each event page says when we last checked").
11. [minor] event-error (screens-discover.js:362-365) the only "error" is a cancellation; there is no network error state for event. "Mookh refunds tickets within 5 working days" states a real vendor's policy as fact. Fix: add an offline or could-not-load state; write "Refunds are handled by Mookh."
12. [minor] search-error (screens-discover.js:159) two retry controls on one screen ("Try again" and the offline bar's "Retry"). "Saved places still open from Me › Saved" is not a link. Fix: keep one retry; make "Me › Saved" go to `saves`.
13. [minor] reviews: the count on a reacted chip ("Helpful 9") is nearly invisible in both themes. Kit cause: `.chip.on b` mixes `--bg` for ink chips and also hits `react` chips. KIT REQUEST: `.chip.react.on b{color:var(--primary-text)}` (do not restyle it locally).
14. [minor] screens-discover.js:66-178, 158, 208, 234, 262 and styles-discover.css: kit drift that check-kit does not catch. There are 15 `.replace()` hacks on kit output, including regexes on skeleton inline sizes. Scoped rules restyle kit classes: `.dz-sev .seg`, `.dz-segrow .seg`, `.dz-in .chips`, `.dz-sortrow .chips`, `.dz-in>.sld`, and `.dz-dish .sub{color}`. An inline `border-radius:44px` sits at :166. Fix: list them under KIT REQUEST (chips wrap, skeleton thumb size, seg in a row) and drop the hacks once the kit has the options.
15. [minor] persona, taste: Tune Tilly has no way in from Me or Today (G1/G2 files), so the flow is reachable only from the board. Taste's "Save and see tonight" sends a user who came from Me to Today. Fix: hand the entry links to G1/G2; end the flow where it started ("Done" back to Me).
16. [minor] collection (collapsed nav, light) the share and save buttons keep the on-photo grey glass on the white bar: white glyphs on mid grey. Fix: switch to the plain `gb` when the nav collapses (KIT REQUEST if wireScroll owns it).
17. [low] allergies: "Peanuts · Severe" in red next to a segment already on Severe says the same thing twice. Drop the red word, or show it only on the summary.
18. [low] diet (screens-discover.js:102) "Tilly shows them and picks your drinks for you" is unclear. Write "Tilly shows them and points out the alcohol-free drinks."
19. [low] menu, reviews: dish stand-ins do not match dishes (paneer tikka uses the fine-dining plate; lamb chops use skewers). Stand-ins are allowed; pick the closest from `photos.js`.
20. [low] .handover/g3disc-design.md: the design brief with its "Done when" is not in the repo, and checks are pasted as summaries, not raw output. The builder ran as Opus medium. Paste the raw `check-kit.sh` and shoot output next round.
21. [low] shoot.py: on the first run, `search-error-light` rendered with no icons (icon font not loaded within the virtual-time budget). Two re-shoots were correct. Tooling, not this group.
Tests: pass   (shoot.py rendered all 14 screens and the 24 state screens, light and dark; the board rendered 228 frames with no script error or failed resource in Playwright; check-kit `--list | grep -c discover` = 0)
Verdict: fix needed

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| persona | 9 | One selected look per kind, price chips match filters, calm; about 10px under the dock at full scroll |
| allergies | 8.5 | Drawn icons and "No allergies" apart are right; last severity row never clears the dock |
| diet | 9 | One follow-up pattern, Tilly fact on top, honest privacy line |
| taste | 8.5 | Strong photo tiles; last row stuck under the dock; two tiles look the same |
| perm-location | 9 | Clear promises, one filled button, DPA in the note; map no longer covers text |
| search | 9 | 4-line rows, one tag, 44pt saves, calm header; filter count disagrees with the sheet |
| filters | 9 | One header style, kit slider and stepper, grouped surfaces; values disagree with search |
| collection | 8.5 | Clean cards, but murky hero, list stops at 3 of 24, quotes with no author |
| weekend | 9 | Day sections, rows read in one glance, no date tile |
| right-now | 9 | Best list in the group; live signals, ETA right, unconfirmed set apart with a call button |
| menu | 8.5 | Allergy safety copy now right; only 5 of 42 dishes, no category bar |
| reviews | 9 | Sources apart, one scope control, 44pt reactions; reacted count unreadable (kit) |
| event | 8.5 | Strong poster and info list; report link stuck under the dock, nav title cut |
| saves | 9 | List tiles and compact rows; all four tiles are dark nightlife shots |

States (24): all render in both themes with an icon, a title, one line and one action; no dead links (every `data-go` resolves). Issues are in findings 7 to 12.
