# Review g2rest, round 2

Branch `oracle/g2rest` (56319b5, after fix1) against `main` (3b27c12, which has the G0 kit 95f26ff). Fresh reviewer, opus, high. I did not write this code.

Round: 2
Findings: 13
Blockers: 0
Majors: 3
1. [major] place-android (design/prototype-v2/screens-android.js:77, screens-rest.js:41) scores 8.5. Round 1 finding 6 is only half fixed: the scrolled top app bar now works, but on first view the overflow button still sits right on the bright lamp. Its 45% fill leaves the lamp showing through, so the white dots are hard to see in both themes. The fix1 hand-over lists this as a known limit. The first carousel dot also sits on a white napkin and does not show. Also, the group built a local `g2-m3-ph-ib` when the kit already has `.m3-ib.on-photo`. Fix: crop or move the photo so no light sits under either button, or give the top 96px a top scrim. Use the kit's `.m3-ib.on-photo`. Put the dots on a small glass pill.
2. [major] web-place (screens-web.js:53-95) scores 8.5. The rating cell breaks as "Plansy · 32" with "Takes" alone on the next line, while "Friends · 4 went" fits on one line. The page then just stops after "What Takes say" and "Report a problem": the Takes tab says 32, but only one Take shows, and there is no footer. Web home got a footer in fix1, and this public page needs one just as much. Fix: write each cell as a value line plus a "32 Takes" line that never breaks mid-phrase. Below the fold, add a short Takes list (3 Takes and "See all 32") and the web-home footer row.
3. [major] web-place-390 (screens-rest.js:89, screens-web.js:177-181) scores 8.5. In light mode a 16px pure-white band sits between the top bar and the photo. The cause: `.g2-mweb-top` paints `var(--bg)` (#F5F6F8), but this `plain` screen is white. That came in with fix1's change for finding 12. The page also ends in about 160px of blank space above the sticky "Plan this with friends", with no Takes and no footer. Fix: paint the top bar with the screen's own surface, or drop `plain`. Add 2 or 3 Takes and the footer row so the page ends like a real page.
4. [minor] web-home (screens-web.js:25) the Collections row shows the same photo twice: `skyline` (Rooftops) and `saffronRoom` (Date night) point to the same Unsplash id in photos.js. Fix1 brought in this repeat when it swapped the Rooftops photo. Fix: pick a different key for one of the two tiles.
5. [minor] ask, tilly, tonight-android (screens-rest.js:199, 258; screens-android.js dark poster) when scrolled, content runs under bars with no backing. In ask, the "Also fits" header shows between the back button and the search pill. In tilly, the Bean & Bloom photo slides under the Tilly avatar and name. In the tonight-android dark poster, the search field and mic sit on the clock and battery (round 1 finding 12, poster half not done). Fix: use the kit's `.nav.collapses` on askNav and tillyHead, and add a status scrim to the poster once scrolled.
6. [minor] web-guest-out, web-guest-done (screens-web.js:127, 146) both flows dead-end in a loop. Someone who reached "You're out" from the closed page taps "Change my answer" and lands on the open voting page ("2h 18m left") after picks closed. "Done" on web-guest-done sends the guest back to the voting page they just finished. Fix: closed-path "Change my answer" goes back to web-guest-closed. "Done" leads to a quiet confirmed state ("See you Friday", the plan summary), or stays put.
7. [minor] web-home-loading (screens-web.js:48) round 1 finding 13 is still open. The skeleton Friends went card is narrower than the loaded card (x 900-1276 against 884-1292). Its "Friends went" label sits outside the card, while the loaded card has it inside. "Trending in Nairobi" starts at x 204, not 188. The layout jumps on load. Fix: reuse the loaded grid cell, the in-card header and `.g2-flush`.
8. [minor] tonight-android-loading (screens-android.js:58) the loaded dark home is a full-bleed poster, but the dark skeleton is the light-mode card layout, so dark mode jumps from cards to the poster on load. Fix: in dark, make the skeleton a full-bleed poster block.
9. [minor] tilly (screens-rest.js:260-271) the chat opens at the top of the thread. The suggestion chips ("Yes, ask them", "Plan it with her") answer Tilly's last question ("Want me to?"), which is off-screen. Chats open at the newest message. Fix: open the thread scrolled to the bottom, or trim the thread so the last exchange shows.
10. [minor] screens-web.js:32,46,54,98,108,110,122,132,142,151 and :106 round 1 finding 15 is still open. Inline px padding (28, 48, 96, 18, 40) sits where `--space-*` tokens exist, plus `style: 'width:80px;height:80px'` and `style: 'margin:0'`. The g2 CSS block inside screens-rest.js is not scanned by check-kit. Fix: g2 classes on space tokens; move the block into a stylesheet the guard scans (KIT REQUEST).
11. [low] profile-empty (screens-rest.js:356) "1 Plans". Fix: "1 Plan".
12. [low] seen, profile, profile-empty show a back button while the Me tab is selected. A tab's root screen has no back button, and Seen is not part of Me. Fix: no back button on profile as the Me root. Give Seen its own entry point, or don't select a tab there.
13. [low] web-guest-out, web-guest-none don't say which plan they belong to (no "Dinner, Friday 8pm · Amani's plan"). A guest who comes back to the tab has no context. Fix: one muted plan line above the title.
Tests: pass   (shoot.py rendered all 36 group ids x 2 themes = 72 shots, fresh timestamps; the board rendered 216 frames with no page error or console error; Playwright opened each of the 36 ids in both themes in single view with no page error)
Verdict: fix needed

## Round 1 findings, checked again
| R1 | Status now |
| --- | --- |
| 1 guest "no" says "You're in" | Fixed: web-guest-out and web-guest-none, routed from web-guest and web-guest-closed (the loops are finding 6) |
| 2 closed page names people | Fixed: "5 in · Amani's plan", no names, no "you" |
| 3 seen | Fixed: the count shows, tags show, the three reactions fit on one line. Now 9 |
| 4 web-place | Partly fixed: no truncation, tags show, aligned. The cell break and thin page end are now finding 2 |
| 5 web-home | Fixed: heads flush at x 188, card top matches the hero (bottom 9px lower), footer added. The duplicate photo is now finding 4 |
| 6 place-android | Partly fixed: the scrolled top app bar works. The overflow button is still on the lamp (finding 1) |
| 7 wrap collision | Fixed locally (`wrapChips`) |
| 8 star targets | Fixed for the main stars (44pt). The sub-ratings are 44pt-high strips |
| 9, 10, 11, 14, 16, 17, 19, 20, 21 | Fixed |
| 12 scroll collisions | web top bar fixed; that change caused finding 3. Poster and ask/tilly: finding 5 |
| 13, 15 | Not done (findings 7, 10) |
| 18 web-home footer | Fixed |

## Audit 01 (rest, Android, web): blockers and majors
Every blocker and major for these screens is still fixed: web-home hero scrim (blocker) and Today feed; tonight-new solid card; ask single verification signal; Android dark poster and scrim; Android place density; web-guest hero legibility; W1 deadline and "None of these work"; W2 WhatsApp after "I'm in". Settings uses one neutral tile style.

## Scores (light and dark, every shot looked at, plus scrolled shots of the long screens)
| Screen | Score | Why |
| --- | --- | --- |
| welcome | 9 | Real crew photo, one filled button, Apple as tinted second, calm legal line |
| phone | 9 | Labelled kit field, true disabled state, clear landline error |
| code | 9 | Kit OTP, resend as a real control, recoverable error with tries left |
| tonight-new | 9 | Solid first-run card, diet note with two clear choices, no false unread dot |
| ask | 9 | One verification signal, honest no-photo row, every state covered. Scroll collision (5) |
| tilly | 9 | Cards with actions, one retry in error. Opens at the top (9), scroll collision (5) |
| take | 9 | Half-step input with 44pt hits, voice note, quiet privacy line |
| seen | 9 | Reaction count readable, tags show, one status per post |
| profile | 9 | Two stamp styles, kit stats, Take values agree with take |
| settings | 9 | One tile style, App group, clear privacy and DPA footnotes |
| tonight-android | 9 | True night-first poster, strong scrim, M3 parts. Poster scroll collision (5) |
| place-android | 8.5 | Overflow button lost on the lamp, hidden first dot (1) |
| huddle-android | 9 | Totals hidden until you vote, M3 suggestion chip, privacy-correct |
| web-home | 9 | Aligned grid, full feed, footer. Duplicate collection photo (4) |
| web-place | 8.5 | Orphaned "Takes" in a rating cell, page stops with no Takes list or footer (2) |
| web-guest | 9 | Readable hero, deadline, counts only, both "no" paths route right |
| web-home-390 | 9 | Strong scrim, feed shelves, solid top bar on scroll |
| web-place-390 | 8.5 | White band under the top bar in light, empty page end (3) |

State screens looked at, both themes: phone-error, code-error, tonight-new-loading, ask-loading, ask-empty, ask-error, tilly-error, take-empty, seen-empty, seen-loading, profile-empty, tonight-android-loading, web-home-loading, web-place-error, web-guest-done, web-guest-closed, web-guest-out, web-guest-none. All are at 9 or near it. Their gaps are findings 6, 7, 8, 11 and 13.

## Kit consistency
- `check-kit.sh --list`: rules 1 to 8 show 0 lines from screens-rest.js, screens-android.js and screens-web.js. The guard does not see inline padding or the g2 CSS block (finding 10).
- A local copy of a kit part: `g2-m3-ph-ib` duplicates the kit's `.m3-ib.on-photo` (finding 1).
- No kit class is restyled by name alone. The compounds `.g2-react .chip.react.on b` and `.g2-flush .rsrc .s` are scoped under g2 wrappers and are listed as KIT REQUESTs in fix1.
- `git diff main...oracle/g2rest --stat`: only the three group screen files plus the part's `.handover/` and `.review/` files.

## Product rules
- Only In by name: holds on every shared screen. Guest pages show counts plus the organiser. huddle-android hides totals until the viewer votes.
- Jacaranda only on Tilly (avatar, chip, suggestion chip) and Maybe. No other use found.
- One filled primary per screen: holds on all 36 ids.
- Buzz from real counts ("90+ mentions this week", "41 tickets today", "60+ posts this week"), each with a source line.
- No emoji used as icons, no local gradients or glows. Every data-go target in the three files exists.
