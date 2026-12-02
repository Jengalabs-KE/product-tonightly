Round: 1
Findings: 18
Blockers: 0
Majors: 5
1. [major] design/prototype-v2/screens-ops.js:255 (venue-menu) Allergen guesses can be published as facts. The two selected rows (Chicken malai kebab, Butter chicken) still show "?" (our guess) in Tree nut and Dairy. The foot says "Confirming saves the marks as shown; guests then see them as facts", and "Confirm 2 dishes" is enabled. A "?" is neither Contains nor None, so a guest with a nut allergy may see a guess as a confirmed fact. Fix: clicking a mark cycles Contains, then None. Keep "Confirm n dishes" disabled while any selected row has a "?" ("Set 4 marks first"). Change the foot copy to "Set every ? to Contains or None, then confirm." Also centre the "?" glyph: it sits high in its 24px ring.
2. [major] screens-ops.js:306, 337, 369, 421, 456, 516, 552 (venue-menu, venue-bookings, venue-reviews, venue-remove, admin-queue, admin-takedowns, admin-desk, admin-sources) The prototype is not complete: on every main screen except the claim, the one filled primary goes nowhere. These have no data-go: Confirm 2 dishes, Reply in WhatsApp, Post reply, Send request, Approve, Block this review ID and Call venue. The 32 state screens can't be reached from the main screens; only the claim flow links its states. admin-sources-purge can't be reached either, because the data-lead view of the row menu is never shown. Neither are Edit, Set a closure, Export CSV, the filter chips or Load more. Fix: wire each primary to its next state. For example: Confirm leads to the Confirmed view, and Post reply to a "Replied" row or the reviews-error check. Send request goes to a new "In progress" row. Approve goes to the next queue item, and Block this review ID to step 3 done. Call venue goes to admin-desk-error or a "confirmed" state. Wire one loading state per section too, and add a "Wambui (data lead)" sources variant whose ⋯ menu leads to admin-sources-purge.
3. [major] venue-claim scores 8 (below 9). The stat labels still wrap ("views in 30 / days", "booking / requests"), though the hand-over says this was fixed. "What you get, free" is indented 16px from the tile grid below it. Tile row 1 is taller than row 2 ("Hours, booking method, photos, / menu."). The fallback rows ("Put a code in your Instagram bio", "Upload a business permit") look like plain text, not choices. Help on WhatsApp, Find your venue and Venue terms go nowhere. Fix: use shorter labels ("views, 30 days", "requests") or wider stat cells. Align the heading to the tiles. Use one-line tile subtitles. Make the fallbacks tappable rows with a chevron that lead to venue-claim-error.
4. [major] venue-listing scores 8 (below 9). The audit 05 V4 major ("main column squeezed") is only part-fixed. `widths([140, 0, 160, 104, 84])` (screens-ops.js:190) leaves "What guests see" about 276px wide, and 5 of 11 rows still wrap, several to an orphan word ("pin / checked", "booking requests / on", "groups / over 10 call", "Fri–Sat to / 00:30"). The checklist sub-line "36 of 42 confirmed · 6 to / check" and the photo caption (3 lines) wrap too. Fix: field 130, source 150, checked 92 and action 64, so the value column gets at least 320px. Shorten the values and move the detail to a sub-line ("WhatsApp request" with "walk-ins · groups over 10 call" under it). Put the photo caption under the strip on one line.
5. [major] admin-desk scores 8 (below 9). The hand-over says the timeline colour is now "on the dot only", but the row text is still orange, red and green. Each row passes 'wn'/'er'/'ok' as a class, and those are the kit's text-colour classes (styles.css:61, screens-ops.js:505). The centre card header is cut off on both lines ("Kanzi Rooftop · tonight 8:00pm · …", "2 vegetar…"). There are still about 150px of empty space above the action bar. The "Angry guest or a dispute?" card wraps to 4 cramped lines. The Holds row is cut off ("8 · Wa…"). Fix: give the timeline rows a modifier class such as `o-e.k-wn` that colours only `.o-pt`. Give the header two short lines (venue on one, "Tonight 8:00pm · 6 people" on the other) and move "picked by vote · 2 vegetarian" into What happened. Fill the card, or pin the venue contact to the bottom. Lay out the hand-over card as a full-width row.
6. [minor] .handover/g7ops-design.md The hand-over says fixes were made that were not: the desk timeline colour (finding 5), the claim stat-label wrap (finding 3) and the listing column widths (finding 4). It also says "Minors left: none of the listed ones". Fix: correct the table, or make the fixes.
7. [minor] screens-ops.js:46, 63 (venue-listing-empty, venue-menu-empty, venue-bookings-empty, venue-reviews-empty, admin-queue-empty, admin-takedowns-empty) Empty states keep the main storyline's sidebar counts, so each screen contradicts itself. "No menu yet" shows Menu 6. "No Plansy bookings yet" shows Bookings 1. "All caught up · Needs a reply 0" shows Reviews 2. "Queue clear · 0 waiting" shows 38. "0 open" takedowns shows a red 5. Fix: pass counts into vSide/aSide per screen and show no badge on the empty section.
8. [minor] screens-ops.js:63, 64 (admin sidebar) The badges break the rule the footer states, "Red counts are late". Takedowns shows a red 5 but only 1 is under 4h. Bookings desk shows a red 4 but only 2 are stuck over 30 min. Fix: give the red badge the late count (1, 2), with a neutral total beside it, or use a neutral badge plus a red dot.
9. [minor] screens-ops.js:87 (venue-claim-done) The success step says "Saffron Yard is yours", but the venue card beside it still says "Not claimed yet". Fix: show the Claimed badge on the card in the done step.
10. [minor] screens-ops.js:476, 482 (admin-desk) Holds and Stuck disagree about the same booking. Mercato Verde, Sat 1:00pm, Otieno has 6 people in Holds and 9 in Stuck, and Stuck says the venue "said no", yet the hold is still live. Brian at Ember & Ash appears as Sun 7:30pm and tonight 9:00pm with no hint that these are two bookings. Fix: give each booking one record and drop the hold when the venue says no.
11. [minor] admin-sources against admin-takedowns The sources screen says S7 (Google Maps via vendor) is off, with 0 items and "nothing paid until launch", and review text is off in Kenya. Yet the open takedown is for "1 Google Maps excerpt · S7 data vendor · vendor pull 1 Nov". The policy screen and the case contradict each other. Fix: make the case a closed-beta pull, or show S7 items above 0 with "beta test, 1 Nov", in line with docs/product/08.
12. [minor] screens-ops.js:302 (venue-bookings) The allergy line reads "18 dishes confirmed nut-free, 6 contain peanut, 6 not checked yet". That is 30 of 42, and it mixes "nut-free" with "peanut", so the 12 tree-nut dishes are unexplained. For a peanut allergy the useful figure is 30 dishes confirmed peanut-free. Fix: "Peanut allergy: 30 dishes confirmed peanut-free, 6 contain peanut, 6 not checked yet."
13. [low] screens-ops.js:64 (all admin screens) The footer time range breaks over two lines ("10:00– / 21:00"). Fix: put the range in a nowrap span.
14. [low] admin-takedowns-error Two controls do the same thing: "Run again" in the failed step and the primary "Run the purge again". Fix: keep the primary only.
15. [low] venue-bookings-error The right column shows a skeleton forever beside the error card. Fix: show the last-loaded detail, or a quiet "Pick a booking" placeholder.
16. [low] ops storyline "Now" differs between screens on the same day: takedowns 14:12, venue-remove 14:20, venue-bookings about 18:14, desk 19:52, and queue-error says the post was removed at 14:31. Fix: one `NOW` per surface, or state the time on each screen.
17. [low] oracle/g7ops history: the merge commit on oracle/g7ops ("Merge claude/g7ops-design-… into oracle/g7ops") names the AI vendor, against repo rule 8 and decision 146. Fix: when the Mac merges to main, write its own merge message without the branch name.
18. [low] venue-menu The "Shellfish" and "Sesame" headers almost touch, and the "?" ring glyph sits above centre (see finding 1). Fix: give the allergen columns 64px each, or use the short headers "Shellf." and "Ses." with a tooltip.
Tests: pass   (shoot.py rendered all 41 ops screens, 82 shots, light and dark; the board rendered 244 frames with 0 script errors in Playwright; check-kit.sh --list shows 0 hits in screens-ops.js and styles-ops.css)
Verdict: fix needed

## Round 1 earned (decision 144 (6))

- Definition of done: the design brief isn't in the repo, so I couldn't check it for a test per edge case. The builder's "Self-check against Done when" lists eight items, each with its proof. I accept it.
- Checks run and output pasted: yes. The check-kit counts are given as a before/after table, there is a Chrome DOM count (244) and a diff stat. They are summarised rather than raw, which is acceptable.
- Self-check with known limits: yes. It has a Known limits section and 9 KIT REQUESTs.
- Round 1 is earned. That isn't a finding.

## Scope

`git diff origin/main...origin/oracle/g7ops` touches only `.handover/g7ops-design.md`, `design/prototype-v2/screens-ops.js` and `design/prototype-v2/styles-ops.css`. No kit file, no other group's file and no shots/ changed. No vendor name appears in the diff. Kit use is clean: styles-ops.css targets only `.ops` and `.o-*`, and inline styles are layout only (grid, widths, nowrap). The local parts the kit lacks are listed as KIT REQUESTs. There is exactly one filled primary per screen, no text is under 12px, and controls use the kit sm sizes with 44pt hit areas (KIT.md:151, 176, 177). Jacaranda appears only as Tilly text (`stx at`) and the Tilly sparkle.

## Audit 05 majors: status

| Audit major | Status |
| --- | --- |
| C1 buttons forked | Fixed |
| C2 chip text under AA | Fixed (kit tags and statusText) |
| C3 off switches and checkboxes invisible | Fixed (kit toggle and check, edge visible in both themes) |
| V1 consent box ticked | Fixed (unticked, optional) |
| V1 one-off CTA | Fixed |
| V4 main column squeezed | **Part-fixed**: 5 of 11 rows still wrap (finding 4) |
| V4 mixed action controls | Fixed |
| V5 tick means "contains" | Fixed (letter disc, "?" ring, dash). The new confirm logic is unsafe (finding 1) |
| V5 counts contradict | Fixed on main screens. Empty states contradict (finding 7) |
| V6 filter and sort | Fixed |
| V7 filter shows a replied review | Fixed |
| X1 "Open original" wraps | Fixed |
| X1 chips take three rows | Fixed |
| X6 finish skips steps | Fixed (next step is primary; Finish is disabled) |
| X8 spec scope missing | Fixed (Holds with alarms, closed-day desk-line read, venue contact) |
| X11 purge on the card header | Fixed (row menu, role lock, reason, typed confirm) |

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| venue-claim | 8 | One clear job, an unticked consent and a good WhatsApp preview. But the stat labels wrap, the heading is out of line, the tiles are uneven and the fallback rows are inert (finding 3) |
| venue-listing | 8 | Calm table with one control per row and a good checklist. The value column still wraps to orphan words on 5 rows (finding 4) |
| venue-menu | 8 | The letter discs and the PDF beside the rows are strong. The confirm path can publish guesses as facts, the "?" sits off-centre and the headers are crowded (findings 1, 18) |
| venue-bookings | 9 | Day groups, the real WhatsApp text and a clear privacy line. Only the allergy line's arithmetic is off (finding 12) |
| venue-reviews | 9 | An honest filter, Tilly's draft in an editable field, Google kept separate and a clear rule card |
| venue-remove (V8) | 9 | Simple choice cards, a clock-backed history and a link to self-serve edits |
| admin-queue | 9 | Linear-grade three panes with numbered evidence tying the post to the fields, key hints and one action row |
| admin-takedowns | 9 | Elapsed bars rank urgency, finishing is gated by the steps and the requester's words lead |
| admin-desk | 8 | Rich and on spec, but text is coloured in the timeline, the header is cut off, the centre card has dead space and the cards are cramped (findings 5, 10) |
| admin-sources | 9 | Dense but legible, with the risk tier, an error row with Retry, a role-locked purge and clear vendor switches |

Every main screen and every state screen was looked at in light and dark (the main screens full size; the 32 state screens on contact sheets, alternating light and dark). Dark mode has no contrast faults: off switches show their knob, and tags and status text read clearly.
