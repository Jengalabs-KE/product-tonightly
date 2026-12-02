# Review g3disc, round 2

Branch `oracle/g3disc` (cc74b25) against `main` (3b27c12, carries G0 kit 95f26ff). Reviewer: fresh session, Opus 5.5, effort high. Did not write this code.
Only the group's files changed: `screens-discover.js`, `styles-discover.css`, plus the group's `.handover/` and `.review/` files.

Round earned (decision 144 (6)): yes. The fix hand-over (`.handover/g3disc-fix1.md`) has one test per round 1 major (a table: change, then the shot that proves it), the checks it ran with their results (shoot.py, check-kit count before and after, board frame count, `node --check`), a self-check against the brief, and known limits. The checks are pasted as one-line summaries, not raw output (finding 20).

The 5 round 1 majors are fixed. I checked each one in the shots, light and dark, at full scroll:
- docked screens now clear the dock;
- taste has two different tiles;
- event's report link can be read, and the nav title is gone;
- collection has a bright hero, an end row and credited quotes;
- menu has a category bar and three sections.

Every blocker and major in `02-discover.md` is still fixed. One new major: an allergy setting says one thing on allergies and the opposite on filters. The rest are minors and lows. Most of them were carried over from round 1 on lines the fix part did not touch.

Round: 2
Findings: 20
Blockers: 0
Majors: 1
1. [major] filters (screens-discover.js:183) vs allergies (screens-discover.js:87): the two screens disagree on an allergy setting. On allergies, the user sets Peanuts to Severe, which says "Hide places that can't confirm, even traces". The filters sheet then shows "Hide places that can't confirm" switched off ("Off: they show, marked 'not confirmed'"), under Allergies, right after "Amani's crew: no peanuts". So a user with a severe allergy sees their own safety setting undone by the default filter. A developer building from this prototype would ship the wrong default. Fix: when any allergy is Severe, show the switch on and locked, with the sub-line "On because Peanuts is set to Severe · change in Tune Tilly". Otherwise reword it so it is clearly a crew-only option. Do the same on the menu: with "Safe for my allergies" on and Peanuts Severe, the unconfirmed Chicken malai kebab should be hidden and counted in "dishes hidden". If it stays, add a line saying why.
2. [minor] event (screens-discover.js:364), menu (:309, :302): "Report a problem", "Report a wrong item" and "Ask the venue" are dead text with no `data-go`, though a `report` screen exists (screens-night.js:255). The report links are the takedown and safety path. Fix: `data-go="report"` on both report links. Make "Ask the venue" a `gb('phone')` or a link to `place`.
3. [minor] 44pt targets: these text links are 16 to 20px tall with no hit area: menu "Show them", "See all 12 grill dishes", "See all 5 breads", "Report a wrong item", "Ask the venue"; weekend "See 3 more on Saturday"; event "Report a problem" and the "Lantern House · Westlands" line; persona "Somewhere else? Search an area"; right-now-error "Pick an area". Fix: use the kit plain button (`btn(…, {kind:'plain', size:'sm', full:false})`, which has a 44pt hit area), or an `li` row like collection's "See all 24 rooftops".
4. [minor] menu (screens-discover.js:293-309): the category bar offers Curries and Drinks, but the page has no section for either (12 + 5 + 8 of 42 dishes). Sides has no "See all 8 sides", while Grill and Breads have a "See all" link. Fix: add Curries and Drinks sections (one dish and "See all" each) and "See all 8 sides". KIT REQUEST (from fix1) still stands: a sticky category bar.
5. [minor] links that go back to the same screen or the wrong one. Weekend "See 3 more on Saturday" goes to `weekend`. Menu's "See all" links and "Show them" go to `menu`. Saves list tiles ("Favourites", "Date night ideas") go to `search` (rooftop results), not to the list. Fix: send the saves tiles to `collection` (a list page). Mark the menu and weekend ones as in-place expands in the screen name, or point them at a state screen.
6. [minor] facts still disagree across screens (round 1 finding 6, left by fix1):
   - Lantern House is 6 min away in search and right-now, but 9 min on the event page and the location map pin (:130).
   - Afro House shows "Kamau, Zara +2 going" with 4 faces on weekend, but "+3 going" with 5 faces on event.
   - Search shows "Filters 2", while the sheet has 7 filters on.
   - The search chip says "Under KSh 2,500"; the sheet has "1k – 2.5k" on.
   - "Room for 6", while the crew is 5.

   Fix: keep one data object for venues and events (V and EV already exist) and read travel time, the going count and the filter state from it.
7. [minor] collection and event, collapsed nav in light theme: the on-photo glass buttons stay mid-grey with white glyphs on the white bar. On collection, the title "Rooftops in Nairobi" ends about 4px from the share button. Round 1 finding 16 named only collection; event now does the same. KIT REQUEST: switch on-photo `gb` buttons to plain when `wireScroll` collapses the nav. Locally, drop the collapsed title on collection as fix1 did on event, or shorten it to "Rooftops".
8. [minor] state screens carried over from round 1 (findings 8, 9, 11, 12):
   - right-now-error still shows "Westlands · 6:42pm · 38 open" with the location arrow while location is off.
   - weekend-empty has no chip on ("Friends going" is off screen).
   - search-error has two retry controls, and "Me › Saved" is not a link.
   - event has no could-not-load state, only the cancellation.

   Fix: header "Pick an area" with no count; scroll the chips so "Friends going" shows on; one retry and `data-go="saves"`; add an offline state for event.
9. [minor] screens-discover.js and styles-discover.css: kit drift that `check-kit.sh` does not catch (round 1 finding 14, unchanged). `--list | grep -c discover` = 0, but:
   - there are 15 `.replace()` hacks on kit output, including regexes on skeleton inline sizes (:167, :244, :272);
   - descendant rules restyle kit classes: `.dz-sev .seg`, `.dz-segrow .seg`, `.dz-in .chips`, `.dz-sortrow .chips`, `.dz-in>.sld`, `.dz-dish .sub{color}`;
   - an inline `border-radius:44px` sits at :175.

   Fix: list each under KIT REQUEST (chips wrap with no padding, skeleton thumb size, seg in a row, behind-sheet frame) and drop the hacks once the kit has the options.
10. [minor] reviews: the count on the reacted "Helpful 9" chip is nearly invisible in both themes (round 1 finding 13, kit cause). KIT REQUEST: `.chip.react.on b{color:var(--primary-text)}`.
11. [minor] right-now (screens-discover.js:268): Skyline Terrace's status line cuts off as "May be open · 8 min · hours 4…" in both themes. The reason it is unconfirmed is the part that gets cut. Fix: "May be open · 8 min" on line 3, and put "Hours 41 days old · 18+" on line 4 (as search does with `freshLine`).
12. [minor] collection cards and search rows: no freshness line. Audit 02 asked collection cards to keep one ("the spec requires it on listing cards"), and the feature catalogue (C10, O12) puts one on every listing. Only Skyline shows one. Fix: add a `freshLine` as the last line of each collection card (for example "Hours confirmed by the venue 3 days ago"). Or record that the founder dropped it from list rows.
13. [minor] persona, taste: Tune Tilly still has no way in from Me or Today, so the flow can only be reached from the board. Taste's "Save and see tonight" sends a user who started from Me to Today (round 1 finding 15). Fix: hand the entry links to G1 and G2 (Me › Preferences, Tilly's "Tune me" card). End the flow where it started.
14. [low] taste (screens-discover.js:122): the "Nyama" tile shows grilled octopus (`ember`). Nyama choma is grilled meat, and Kenyan users will notice. Menu lamb chops still show skewers, and paneer tikka shows a plated fine-dining dish (round 1 finding 19). Fix: use the skewers (`saffronFood`) for Nyama and another stand-in for Indian; pick the closest stand-ins on menu.
15. [low] allergies (screens-discover.js:87): the red "· Severe" next to a segment already on Severe says the same thing twice (round 1 finding 17). Drop the red word here.
16. [low] saves: "Want to go" shows 3 rows while the tile says 12 places and 2 events, and there is no "See all 14" row. Collection got one. Fix: end the section with an `li` row "See all 14".
17. [low] collection-error (screens-discover.js:219): "The cover came from your last visit" is unclear. Write "You're offline. The places in this list need a connection."
18. [low] collection-empty (screens-discover.js:217): "Skyline Terrace opens at 8pm and is halal certified", but every other screen says Skyline's hours are not confirmed (41 days old). Name a venue with confirmed hours.
19. [low] reviews: "Your network · 9" in the segment, while the Friends cell above says 4 ratings. Fix: explain the difference in the footnote ("Your network: friends and people you follow"), or make the numbers match.
20. [low] .handover/g3disc-fix1.md: checks are pasted as summaries, not raw output, as round 1 asked (round 1 finding 20). The fix part ran as Sonnet medium, while GROUPS.md says fix rounds use an Opus designer. Next round: paste the raw `check-kit.sh --list | grep discover` and shoot.py output, and run on the model GROUPS.md names.
Tests: pass   (shoot.py rendered all 14 screens and the 24 state screens, light and dark. The board rendered 228 frames with no script error. Playwright opened all 38 discover ids in both themes: no page error, no console error, no failed local resource. Only text under 12px is the kit map labels, 11px, from mapArt, not this group. `node --check` passes.)
Verdict: fix needed

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| persona | 9 | One selected look per kind, price chips match filters, Tune Tilly nav, now clears the dock |
| allergies | 9 | Drawn icon set, "No allergies" apart, kit segments; the last row clears the dock; the red word repeats |
| diet | 9 | One follow-up pattern for halal and alcohol, Tilly fact on top, clear privacy line |
| taste | 9 | Strong photo tiles, four picks match "4 picked", the last row clears the dock; the Nyama photo is octopus |
| perm-location | 9 | Clear promises, one filled button, DPA line in the dock note, the map no longer covers text |
| search | 9 | 4-line rows, one tag, 44pt saves, calm header; the filter count and price disagree with the sheet |
| filters | 8.5 | Grouped, one header style, kit slider and stepper; "Hide places that can't confirm" off contradicts the user's Severe peanut setting (finding 1) |
| collection | 9 | Bright editorial hero, clean full-width cards, end row to all 24; the collapsed nav in light is grey on white |
| weekend | 9 | Day sections, rows read in one glance, honest ticket note; "+2 going" disagrees with event |
| right-now | 9 | Best list in the group: ETA right, live signal, unconfirmed set apart with a call button; one line cuts off |
| menu | 9 | Safety copy right, category bar, three sections with "See all"; Curries and Drinks lead nowhere |
| reviews | 9 | Sources apart, one scope control, static rating cells, owner reply; reacted count unreadable (kit) |
| event | 9 | Neutral glass on the poster, one tag, info list, report link now clear of the dock; the link is not wired |
| saves | 9 | List tiles and compact rows with the saved line; no "See all" under Want to go |

States (24): all render in both themes. Each has an icon, a title, one line and one action, in the kit empty and error parts. The issues are in findings 8, 17 and 18.

## KIT REQUEST (for the Mac, from this review)

- On-photo glass buttons switch to plain when the nav collapses on a light bar (findings 7, round 1 16).
- `.chip.react.on b` count colour (finding 10).
- A sticky category bar for long menus (from fix1).
- `.main.has-dock` bottom padding sized to the dock, so the local `dz-dockpad` can go.
- Options that remove the `.replace()` hacks: chips wrap with no side padding, skeleton row thumb size 72, a seg inside a group row, and a behind-sheet frame (finding 9).
