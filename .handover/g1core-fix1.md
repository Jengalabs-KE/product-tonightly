Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 6 majors of .review/g1core-r1.md in screens-ios.js (guest photos, buzz counts, tonight, plans, huddle, activity). Re-shot and looked at guest, huddle, buzz, plans and tonight in light and dark.
Files changed: design/prototype-v2/screens-ios.js, .handover/g1core-fix1.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 guest photos 0x0 | `ph(..., {cls:'r-md', style:'width:72px;height:72px'})` instead of `thumb lg` | guest-light shot: both 72px photos visible, meta lines aligned |
| 2 buzz not real counts | New `BUZZ` data and `buzzSheet()`: the headline is the sum of the rows (Kanzi 41+58+44+1+6 = 150; added a TikTok row; Saffron 37+40+1+12 = 90). Place's chip now opens new screen `buzz-place` (Saffron's own sheet). Trending cards go to their own place: Salsa to event, Copper Pot to place | buzz-dark shot shows "150" with five rows; buzz-place shot renders; board loads with 0 errors |
| 3 tonight | Jazz meta "Mercato Verde · 7:30pm", "Free" moved to the going line (once); Laugh Lab meta drops "Free"; Trending source lines shortened; Nightjar "Hours not confirmed"; the "+1" removed from the hero stack ("4 in" only) | tonight-feed1-light shot: no truncated lines on Trending or Tonight shelves, 4 faces next to "4 in" |
| 4 plans | Row "Booked · Thornhill · Sun 11am" (one line); "+1" out of the live card stack; "Your crews" removed from the Plans segment, "Coming up" heading added | plans-light shot |
| 5 huddle | Card is now Saffron Yard, Tilly's pick, "Fits all 5 diets · 6 min away", 4.8 Plansy; stack height 452px fills the screen and keeps "Can't make it?" above the home bar | huddle-light and huddle-dark shots |
| 6 activity | Invite is now Kamau's Salsa Social, Thu 8pm (no clash with the booked brunch); "reply by 9pm" | read lines in the file (activity rows) |

Tests run and result:
- shoot.py (all 19 screens plus buzz-place, light and dark): pass, every shot written (last lines tonight-feed4-light.png, tonight-feed4-dark.png).
- check-kit.sh --list: last line "8 screen file redeclares a kit name 0", "Drift found" printed exactly as before my change; no lines for screens-ios.js before or after (the drift is in other files, styles-plan.css and so on).
- Board: the chromium CLI --dump-dom prints nothing in this container (0 before and after my change, even on a clean checkout). With Playwright instead: `.fr` count 218 (2 x 109 screens), 0 page errors.
- Shots were re-shot but not committed.
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: table above (6 of 6; there were no blockers).
- No file outside the list changed: `git diff --stat` shows screens-ios.js and this hand-over only.
- Hand-over says finished and is pushed: yes.
Known limits: screens-web.js and screens-android.js still say "90+ mentions" and send to `buzz` (Kanzi); I may not touch them. Minors not fixed (7-19) except where my lines changed. The new `buzz-place` screen adds one board entry. The buzz footnote is still cut by the dock (same as before).
What is left or risky: the web and Android place pages should point their buzz chip to `buzz-place`.

## Founder said
nothing
