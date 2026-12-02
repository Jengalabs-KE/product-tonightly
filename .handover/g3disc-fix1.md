Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 5 majors in .review/g3disc-r1.md (dock overlap on docked screens, taste duplicate tile, event nav/scrim/report link, collection hero/end row/quotes/saved, menu sections and category bar).
Also changed on lines I was already editing: finding 7 (collection-empty names Skyline opens 8pm), 11 (refund wording), 18 (diet copy), saved state from one `SAVED` object (finding 6 part).
Files changed: design/prototype-v2/screens-discover.js, design/prototype-v2/styles-discover.css, .handover/g3disc-fix1.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 allergies, persona, diet (dock) | `dpad()` spacer (`.dz-dockpad`, dock height) ends every docked screen | Shot scrolled to the bottom (allergies): Shellfish row fully above the dock |
| 2 taste | spacer; Street food now `crew3` (table from above), not the second grill tray | Bottom shot: Dancing, Comedy, Bars fully visible; two tiles differ |
| 3 event | `dpad(true)` for the two-button dock; nav title dropped (no clash with two buttons); `.dz-topscrim` doubled, 60% tall | Bottom shot: "Report a problem" readable above dock; top shot: glass buttons dark neutral |
| 4 collection | hero `kanzi` (bright rooftop), Kanzi card uses `cocktail` (each photo once); end row "See all 24 rooftops"; quotes credited "Plansy team"; saves read from `SAVED` (Kanzi saved, same as search) | Shots top and bottom |
| 5 menu | category chip bar (Grill, Curries, Breads, Sides, Drinks); three sections: grill (3 dishes, "See all 12"), Breads (naan), Sides (Kachumbari) | Bottom shot shows all three sections |
Tests run and result:
- python3 design/prototype-v2/shoot.py persona allergies diet taste perm-location search filters collection weekend right-now menu reviews event saves: pass (all 14 screens, light and dark, rendered; looked at event, collection, taste, and bottom-scroll of allergies, taste, event, collection, menu)
- bash design/prototype-v2/check-kit.sh --list | grep -c discover: 0 (before 0, after 0)
- board frame count: `class="fr ` = 228 (no script error)
- node --check screens-discover.js: pass
Self-check against the brief:
- Each blocker and major fixed with a shot or quote: table above.
- No file outside the list changed: git diff --stat shows only the three files.
- Hand-over says finished and is pushed.
Known limits: category bar is a scrolling chip row, not sticky (KIT REQUEST: sticky category bar). Dock spacer is local (KIT REQUEST: `.main.has-dock` padding sized to the dock). Findings 6 (Lantern 6 vs 9 min, filter counts), 8, 9, 10, 12 to 17, 19 to 21 left alone (minor/low, lines not touched). Other docked screens (filters sheet) not changed.
What is left or risky: the Lantern House travel time still says 9 min on event and the map; search filter count still disagrees with the sheet.

## Founder said
nothing
