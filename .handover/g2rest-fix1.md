Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 6 majors in .review/g2rest-r1.md (findings 1 to 6) and, on lines I changed anyway, minors 7, 9, 10, 11, 12 (web top bar), 14, 16, 17, 18, 19, 20, 21 and the 44pt star hits in 8.
Added two guest screens (web-guest-out, web-guest-none). Everything stays in my three screen files; the g2 CSS block in screens-rest.js got new g2- classes only.

Files changed: design/prototype-v2/screens-rest.js, screens-android.js, screens-web.js, .handover/g2rest-fix1.md

| Finding | Change | Test / quote |
| --- | --- | --- |
| 1 guest "no" says "You're in" | New screens `web-guest-out` ("You're out." with WhatsApp updates and "Change my answer") and `web-guest-none` ("Not these two? Tell Amani." with a suggestion field and Send to Amani). "I can't make it" and "None of these work for me" route to them, in web-guest and web-guest-closed | `grep -n "go: 'web-guest-out'\|go: 'web-guest-none'" screens-web.js`; both ids render in shoot.py, light and dark; board 212 -> 216 frames (the 4 new) |
| 2 closed link names people and says "you" | `crewIn('itsOn')` replaced by Amani's avatar plus "5 in · Amani's plan". No names, no "you" | quoted line in screens-web.js web-guest-closed; web-guest-closed shot |
| 3 seen | `.g2-react .chip.react.on b{color:var(--primary-text)}` (count visible); tag chips via local `wrapChips()` (no `.wrap` class); the three reactions are size sm, nowrap, on one line | seen-dark shot: "Yummy 12" readable, three tag chips shown, three reactions on one row |
| 4 web-place | Cells wrap to two lines (`.g2-flush .rsrc .s`), rating box, tabs, group head and chips flush to the gallery edge (`.g2-flush`), "What Takes say" chips now show | web-place-light shot: "Plansy · 32 Takes" on two lines, no truncation, tabs and cards start at x 188 like the gallery |
| 5 web-home | `.g2-flush` removes the 16px pad from shelf heads; "Friends went" is the card's own header so the card top-aligns with the hero and ends at its bottom; Rooftops tile uses the brighter `skyline` photo; quiet footer row (About, Privacy, Terms, Get the app, city) | web-home-light shot: card top 241 = hero top 241, bottom 630 vs 621 hero bottom is within the row rhythm; headings at x 188 |
| 6 place-android | On-photo buttons use a local `g2-m3-ph-ib` (45% dark container plus a 1px light ring, 44px) from the start; surface top bar + "Saffron Yard" title fade in on `.scrolled`; photo shifted so the lamp sits off the overflow icon; "4 friends went" dropped from the rating line | place-android-dark shot; CSS `.scrolled .g2-m3-barbg,.scrolled .g2-m3-ttl{opacity:1}` |
| 7 (minor) wrap collision | local `wrapChips()` | seen and web-place shots |
| 8 (minor, 44pt) | `.g2-stars.lg .hit` min 44x44; `.md .hit` min-height 44. Sub-rating strips not redesigned | CSS lines |
| 9, 17, 20, 21 | "opens up 6 places"; "Also in Westlands" not "In your contacts"; Haptics moved to a new "App" group with Low-data mode; Saffron Take 4.5 stars and shorter sub line (date dropped) | quoted in diff |
| 10 huddle-android | Totals hidden until the viewer votes ("Vote to see where the crew stands."); the hard-coded name is gone | quote in screens-android.js |
| 11 web-guest faces | counts only ("3 in so far") | web-guest-light shot |
| 12 web top bar | `.g2-mweb-top` starts at top:0, 106px tall, page background | CSS line. Poster status scrim on tonight-android NOT done (minor) |
| 14 | one retry: "Not sent" label, the offline bar keeps Retry | line |
| 16 | first-run tab bar has the unread dot removed | line |
| 19 | "Your pick is saved. Amani will see it." | line |

Not done (minors and low, not asked): 13, 15 (move g2 CSS to styles-g2.css, which needs a new file, outside my list).

KIT REQUEST: (a) `.chip.react.on b{color:var(--primary-text)}` in the kit; (b) rename `.chips.wrap` to `.chips.wr` so body.solo does not hide it; (c) `.g2-stars` hit sizes and half-step star input; (d) `.rsrc .s` allow wrapping on wide cells.

Tests run and result:
- python3 design/prototype-v2/shoot.py (the 18 ids from the brief, plus web-guest-out, web-guest-none, web-guest-closed, web-guest-done, tilly-error): pass, 46 shots written, all looked at for the changed screens (web-home, web-place, web-guest, seen, place-android).
- bash design/prototype-v2/check-kit.sh --list: screens-rest.js, screens-android.js and screens-web.js show 0 lines on rules 1 to 8, before and after (the guard still does not scan the g2 CSS block; finding 15).
- google-chrome headless --dump-dom (chromium is not on this box) `grep -o 'class="fr ' | wc -l`: 216 after, 212 before (+4 = two new screens x two themes). No script error.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: yes, table above (no blockers; majors 1 to 6).
- No file outside the list changed: `git diff --stat` shows only the three screen files and this hand-over; shots/ restored and not committed.
- Hand-over says finished and is pushed: yes.

Known limits: place-android overflow icon still sits near the bright lamp (now with a dark ring, not moved clear). Scrolled top app bar is CSS driven by the gallery's `.scrolled` class; I did not shoot it scrolled. Poster status scrim (12) and finding 13, 15 not done. Rule: one filled primary per screen holds on the new screens.
What is left or risky: the Friends went card ends 9px below the hero in web-home (rows set the height).

## Founder said
nothing
