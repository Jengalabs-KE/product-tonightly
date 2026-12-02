# Review g2rest, round 1

Branch `oracle/g2rest` (73feb2b) against `main` (3b27c12, carries G0 kit 95f26ff). Fresh reviewer, opus, high.

Round: 1
Findings: 21
Blockers: 0
Majors: 6
1. [major] web-guest (design/prototype-v2/screens-web.js:116) "None of these work for me" and "I can't make it" both go to web-guest-done, which says "You're in. Your pick: Saffron Yard." A guest who says no is told they are in. web-guest-closed:136 does the same with "I can't make it". Fix: add a "You're out" state (with "Get updates on WhatsApp" and "Change my answer") and a "None of these work" state (suggest a place or ask Amani), and route each link there.
2. [major] web-guest-closed (screens-web.js:133) crewIn('itsOn') prints "In: you, Wanjiru, Kamau, Brian and Achieng" to a link visitor who missed the vote. It says "you" are In while the callout says you missed it, leaves out Amani, and shows first names to someone who never joined (spec 11 W1: a count, no friends' names; W3: names only after joining). Fix: show "5 in · Amani's plan" with no names and no "you", or a guest variant of crewIn.
3. [major] seen (screens-rest.js:298-299) scores 8.5. The "Yummy 12" count on the selected reaction is invisible in both themes (kit `.chip.on b` paints it in the page colour on the primary-soft fill). The post's tag chips (Sunset views, Lamb skewers, Good for groups) vanish in single view and shoot.py (finding 7). Reactions wrap, leaving "Want to go" alone on a second line. Fix: KIT REQUEST `.chip.react.on b{color:var(--primary-text)}`; fix finding 7; fit the three reactions on one line (drop the Yummy icon label or use sm).
4. [major] web-place (screens-web.js:64-71) scores 8. The rating cells truncate ("Friends · 4 w…", "Plansy · 32 T…"). "What Takes say" is a dangling header with nothing under it in single view and shots (finding 7). The rating cell box (ends at x 535) is narrower than its column (x 550), and the tabs start 16px in from the gallery edge. Fix: two-line cells (value, then source and count) or a wider left column; fix finding 7; align the tabs, the rating box and the cards to the gallery's left edge.
5. [major] web-home (screens-web.js:30-50) scores 8.5. The shelf headings (Trending, This weekend, Collections) and "See all" sit 16px inside the card grid (x 204 against 188, 1276 against 1291), so nothing lines up at 1440. The Friends went card starts 54px below the hero top and ends 14px below its bottom. The Rooftops collection photo is almost black under the full scrim. The page ends with no footer (finding 18). Fix: drop the pad on shelf heads inside `.dwrap`; put "Friends went" inside the card or top-align the card with the hero; pick a brighter Rooftops photo.
6. [major] place-android (screens-android.js:60-100) scores 8.5. The audit minor on top-bar icons is not fixed: on first view the back arrow and the overflow icon have no visible container, and the overflow icon is lost on the bright lamp. When scrolled they float as grey circles over the content instead of an M3 top app bar. "4 friends went" sits in the rating line and again as "Wanjiru, Brian and 2 friends went" right below. Fix: on-photo icon buttons with a 35% dark container from the start, then a surface top app bar with the title on scroll. Drop "4 friends went" from the rating line.
7. [minor] seen, web-place (screens-rest.js:298, screens-web.js:71) kit `chips(..., {wrap:true})` adds the class `wrap`, which index.html hides under `body.solo` (the same kind of collision as KIT REQUEST 3). The chips vanish in single-screen view and in every shot. The builder's shot check missed it. Fix: a local workaround (as with g2-top) and KIT REQUEST to rename it `.chips.wr`.
8. [minor] take, take-empty (screens-rest.js:26-28, 80) the hand-over says "a 44pt hit per star", but `.g2-stars .hit` has no size. The main stars hit at 40px; the sub-rating stars are 22px on a 30px pitch. Fix: `.g2-stars.lg .hit` min 44x44. Make each sub-rating row a 44pt-high strip you tap or drag across (slider semantics), or size each star hit to 44 and drop to 4 subs per row.
9. [minor] ask-empty (screens-rest.js, ask-empty) says "One change opens up 9 places", but the three changes offer 6, 4 and 3 places. Fix: "One change opens up 6 places", or make the numbers agree.
10. [minor] huddle-android (screens-android.js:114) the Lantern card shows 1 in, 1 maybe, 2 pass, which is 4 of the 4 voters and so includes the viewer, yet the vote buttons show no choice. "Achieng is in" is hard-coded rather than built from `o.in`. Fix: show the viewer's choice selected, or hide totals until the viewer votes (GD-10, spec 04 step 5). Build the In names from the data.
11. [minor] web-guest (screens-web.js:103) the public link shows the faces of In members to a visitor who has not joined. Spec W1 says a count ("Wanjiru + 3"), no friends' names. Fix: show the count, or the organiser only, until the guest taps I'm in.
12. [minor] web-home-390, web-place-390, tonight-android (dark poster) when scrolled, the content (ratings, tags, the Ask Plansy field) runs under the clock and battery, because the status bar has no backing. Fix: `.g2-mweb-top` starts at top:0 with the page background. In poster mode, add a status scrim once scrolled.
13. [minor] web-home-loading the Friends went skeleton card (x 900-1276) is narrower than the loaded card (x 884-1292), so the layout shifts on load. Fix: use the same grid cell and width.
14. [minor] tilly-error shows two retry controls ("Tap to try again" under the bubble and "Retry" in the offline bar). Fix: keep one.
15. [minor] screens-web.js:32,45,53,97,107,109,121,131 inline px padding (28, 48, 96, 18, 40) where --space-* tokens exist. The g2 stylesheet lives inside screens-rest.js, so check-kit rules 1, 3 and 6 never scan it (it has px icon sizes 40, 22, 18, 32 and 300/392px heights). Rule 5 reads 0 only because it does not look at padding. Fix: g2 classes on space tokens; move the block into a `styles-g2.css` the guard scans (and see the load-order risk the builder noted).
16. [minor] tonight-new, tonight-new-loading the Plans tab shows an unread dot on a first-run home where nothing is planned. Fix: no dot on first run.
17. [minor] seen-empty suggests "Nia W. · In your contacts", while settings shows Contacts: Not allowed. Contact matching needs explicit consent (Kenya DPA 2019, repo hard rule 2). Fix: a non-contact reason ("Also in Westlands"), or a "Find friends from contacts" row that asks first.
18. [minor] web-home the 1440 page ends after Collections with no footer: no About, Privacy, Terms, Get the app or city switch. A public web page needs one. Fix: a quiet footer row.
19. [low] web-guest-done says "Your pick: Saffron Yard" whichever option was tapped, since both I'm in buttons go to the same screen. Fix: say "Your pick is saved", or add a second variant.
20. [low] settings lists Haptics under Permissions; it is not a system permission. Move it to an "App" group with Low-data mode.
21. [low] profile shows the Saffron Yard Take at 5 stars, while take rates it 4.5. "9 Helpful" wraps on the Lantern House row. Fix: one value; shorten the sub line.
Tests: pass   (shoot.py rendered all 34 group ids x 2 themes = 68 shots; the board rendered 212 frames with no page error; Playwright found no page error on any of the 34 ids in either theme)
Verdict: fix needed

## Round 1 earned (decision 144 (6))
- The design brief is not in the repo (no briefs/ file for g2). The builder's hand-over has a "Self-check against Done when" with one line per item. Accepted.
- The builder ran shoot.py, check-kit.sh and a board render, and pasted the counts and the diff stat. Raw check output was summarised rather than pasted. Accepted.
- The self-check and its known limits are there. Accepted. Note: two self-check claims are wrong (findings 7 and 8).

## Audit 01 (rest, Android, web): blockers and majors
| Audit item | Screen | Status |
| --- | --- | --- |
| Blocker: hero meta unreadable | web-home | Fixed (side scrim) |
| Major: Today feed missing | web-home | Fixed (Trending, This weekend, Collections); alignment is now finding 5 |
| Major: "Nothing planned. Yet." on bright plates | tonight-new | Fixed (solid card under the photo) |
| Major: verification shown three times | ask | Fixed (seal plus one tag) |
| Major: Android dark not night-first | tonight-android | Fixed (poster) |
| Major: Android hero scrim | tonight-android | Fixed |
| Major: Android place density | place-android | Fixed; other issues in finding 6 |
| Major: web-guest hero legibility | web-guest | Fixed |
| Major: W1 gaps (deadline, None of these work) | web-guest | Fixed; routing is now finding 1 |
| Major: W2 WhatsApp missing | web-guest-done | Fixed |
Minors: all fixed except the place-android on-photo icons (finding 6) and the take star targets (finding 8). The Friends went column is only part fixed (finding 5).

## Scores (light and dark, each shot looked at, plus scrolled shots of the long screens)
| Screen | Score | Why |
| --- | --- | --- |
| welcome | 9 | Real photo, one filled button, Apple as second, calm legal line |
| phone | 9 | Labelled kit field, true disabled state, clear landline error |
| code | 9 | Kit OTP, resend as a real control, recoverable error with tries left |
| tonight-new | 9 | Solid first-run card, diet note with clear choices; odd Plans dot (16) |
| ask | 9 | One verification signal, honest no-photo row; empty-state numbers disagree (9) |
| tilly | 9 | Cards with actions, chips fit; error state has two retries (14) |
| take | 9 | One half-step input, voice note, quiet privacy line; sub-star targets small (8) |
| seen | 8.5 | Invisible reaction count, tags vanish, reactions wrap (3) |
| profile | 9 | Two stamp styles, kit stats, good empty state |
| settings | 9 | One tile style, clear privacy footnotes |
| tonight-android | 9 | True night-first poster, strong scrim, M3 parts; scroll collision (12) |
| place-android | 8.5 | Icons lost on the photo, no top app bar on scroll, repeated friend count (6) |
| huddle-android | 9 | Privacy-correct counts, M3 suggestion chip; tally vs unvoted buttons (10) |
| web-home | 8.5 | Feed is right, but the grid does not line up and there is no footer (5) |
| web-place | 8 | Truncated rating cells, dangling "What Takes say", misaligned column (4) |
| web-guest | 8.5 | Looks right, but "I can't make it" says "You're in" (1) |
| web-home-390 | 9 | Strong scrim, feed shelves, location picker |
| web-place-390 | 9 | Logged-out action, compact; thin page, scroll collision (12) |

State screens looked at: phone-error, code-error, tonight-new-loading, ask-loading, ask-empty, ask-error, tilly-error, take-empty, seen-empty, seen-loading, profile-empty, tonight-android-loading, web-home-loading, web-place-error, web-guest-done, web-guest-closed. All are at 9 except web-guest-closed (finding 2).

## Kit consistency
- `check-kit.sh --list`: rules 1 to 8 show 0 lines from screens-rest.js, screens-android.js and screens-web.js. The guard does not see the g2 CSS block or inline padding (finding 15).
- Only the group's three screen files and its hand-over changed (`git diff main...oracle/g2rest --stat`).
- No kit class is restyled by name. `.g2-pf` is a compound on the kit phone field, which the builder declared (KIT REQUEST 1).
- No emoji used as icons. No local gradients or glows. Jacaranda is used only on Tilly (chip, avatar) and Maybe. Every data-go target in the three files exists.
