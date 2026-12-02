Round: 2
Findings: 12
Blockers: 0
Majors: 0
1. [minor] design/prototype-v2/screens-ops.js:90, 110, 116 (venue-claim, venue-claim-error) Round 1's finding 3 asked that Help on WhatsApp, Find your venue and Venue terms go somewhere. Find your venue and Venue terms now link back to venue-claim, the screen they are on, so a tap does nothing. Help on WhatsApp opens venue-claim-error ("This number isn't on WhatsApp"), which is the wrong screen. The test ("all go somewhere") passes on a link to the same screen. Fix: point Help and Venue terms at a help or terms sheet (or leave them out of the "wired" claim). Make Find your venue a search state. Make the test reject a link to its own screen.
2. [minor] screens-ops.js:209, 264 (venue-listing, venue-menu) Two links open a screen that does not match the tap. Set a closure opens "Your new hours are not saved yet". The "Confirmed 36" filter chip opens venue-menu-error ("We couldn't read page 3"). Fix: give Set a closure no target, or a closure state. Make the Confirmed chip open the confirmed list without the error callout.
3. [minor] venue-bookings-error, venue-remove-error, admin-sources-error, admin-queue-error The recovery button on each error state goes nowhere: "Try again" on three of them and "Check again" on the queue. Those errors, and admin-takedowns-empty, admin-takedowns-error and admin-desk-empty, can be reached only from the board (the hand-over lists this as a known limit). Fix: point each recovery action at its main screen, and give each section's refresh or filter one path to its error state.
4. [minor] screens-ops.js:581 (admin-desk-resolved) The booking is confirmed by phone at 20:03 for an 8:00pm table. The screen then says "Tilly sends the directions and the 7pm reminder as usual", but 7pm has already passed. Fix: "Tilly sends the directions now."
5. [minor] screens-ops.js:501, 517 (admin-takedowns-step3, admin-takedowns-closed) The times don't add up. The request arrived at 16:24 yesterday and the reply went at 10:12, which is 17h 48m, yet the screen says "Closed in 21h 50m". On step3 the row clock says 2h 12m left but the panel says 2h 09m. That puts now at about 14:15, yet the step Faith just did is stamped "Mercy · 10:09". Fix: one NOW for the takedowns surface. Stamp step 3 with that time and the person signed in, and set "Closed in" from the request time.
6. [minor] screens-ops.js:588 (admin-desk-empty) The header says "0 stuck", but the sidebar still shows Bookings desk with a red 2 and a 4. Round 1's finding 7 was fixed for the queue and takedowns empty states but not for the desk. Fix: pass counts { desk: [0, 0] } on admin-desk-empty.
7. [low] screens-ops.js:290 (venue-menu-confirmed) "Check the other 4" opens venue-menu, which shows 6 to check again, including the 2 dishes just confirmed, with a badge of 6. Also, a "?" on an unselected row (for example Prawn koliwada) opens a state where rows 1 and 2 are set, not the tapped row. Fix: a "4 to check" view, or say in the hand-over that this loop resets.
8. [low] screens-ops.js:323 (venue-bookings-replied) In the replied state, the 18:12 reminder bubble disappears from the WhatsApp thread, and the "11 confirmed" stat stays at 11. Fix: keep the reminder above the YES, and show 12 confirmed.
9. [low] screens-ops.js:371 (venue-reviews-replied) Halima's review, now answered, still shows under the active "Needs a reply" filter, while the foot says "Answered reviews are under All". Fix: add a line such as "Moves to All when you leave this page", or drop the row.
10. [low] venue-remove-sent After sending, the form keeps "Remove an event" selected with empty fields and a disabled Send. Fix: reset to no choice, or collapse the form under the success callout.
11. [low] screens-ops.js:79, 635 (admin-sources) The data-lead view opens when you tap your own staff chip. That is a prototype shortcut, but it reads as a role switcher beside a role-locked purge. Fix: note in the screen name or the hand-over that this is prototype-only navigation.
12. [low] carried from round 1, still open: 6 (design hand-over text), 10 (Brian's two bookings), 11 (S7 off on sources vs the S7 takedown case), 16 (one NOW per surface; see 5) and 17. On 17, the three merge commits 65c46aa, 9357297 and 925b862 still name the AI vendor in the branch name. Fix: these go to OPEN-ITEMS.md. For 17, the Mac writes its own merge message.
Tests: pass   (node tests/prototype-ops/ops-fix1.check.cjs: 45/45 checks passed, 0 script errors; shoot.py rendered all 51 ops screens, 102 shots, light and dark, all looked at; check-kit.sh --list: 0 hits in screens-ops.js and styles-ops.css; my own Playwright pass over all 51 screens listed every data-go target and found no link to a missing screen, only the self-links and dead recovery buttons above. The repo's pnpm turbo suite was not run: nothing in apps/ or services/ changed, CLAUDE.md rule 11.)
Verdict: minors only

## Round 2 earned (decision 144 (6))

- Definition of done with a test per edge case: the fix brief is not in the repo. The fix hand-over has a table, finding → change → named test, for each of the 5 majors and the minors it took on. All of those tests are in tests/prototype-ops/ops-fix1.check.cjs. Accepted.
- Full checks run and output pasted: yes. The hand-over gives the last line of the check (45/45), shoot.py, check-kit before and after, the board DOM count (264) and the diff stat. It did not run pnpm turbo; nothing in apps or services changed. Accepted.
- Self-check against the brief, with known limits: yes. It has a self-check, and its known limits list what is still unreachable and which minors are not done.

## Round 1 majors: status

| # | Round 1 major | Status | Proof |
| --- | --- | --- | --- |
| 1 | Allergen guesses publishable as facts | Fixed | venue-menu: Confirm disabled as "Set 4 marks first"; foot copy changed; "?" centred, columns 64px. venue-menu-marks: no "?" on selected rows, Confirm enabled → venue-menu-confirmed. Checks 1–6 pass; seen in shots |
| 2 | Primaries go nowhere, states unreachable | Fixed | Every main screen's filled primary has a data-go (8 checks). 43 of 51 screens reachable by tap. No link to a missing screen. admin-sources → admin-sources-lead → admin-sources-purge. Gaps left are minor (findings 1–3) |
| 3 | venue-claim 8/10 | Fixed | Stat labels on one line, heading in line with the tiles, tiles the same height, fallbacks are rows with chevrons (checks pass; shot). The link targets are weak (finding 1) |
| 4 | venue-listing 8/10 | Fixed | Widths 130/auto/150/88/76, value column ≥ 320px, no value wraps, caption and checklist on one line (checks pass; shot) |
| 5 | admin-desk 8/10 | Fixed | Timeline text neutral with colour on the dot only, header on two lines, contact pinned, hand-over button full width, nothing cut off (checks pass; shot) |

What the fix broke: nothing at blocker or major level. Its new screens add the minor storyline slips in findings 4, 5 and 7–10.

## Scope and rules

- `git diff --stat origin/main...origin/oracle/g7ops`: 7 files. They are .handover/g7ops-design.md, .handover/g7ops-fix1.md, .handover/g7ops-rev1.md, .review/g7ops-r1.md, design/prototype-v2/screens-ops.js, design/prototype-v2/styles-ops.css and tests/prototype-ops/ops-fix1.check.cjs (new; the fix hand-over lists it in its file list). No kit file, no other group's file and no shots/ changed. No main change.
- check-kit: 0 hits in the ops files, before and after. The new CSS (.o-pin, .k-* timeline modifiers, .o-al line-height and padding) targets only .ops and .o-* classes.
- No secrets, no real personal data (made-up first names, masked phone numbers), no hard-coded paths. The test uses __dirname, and PROTO is optional.

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| venue-claim | 9 | Clean hierarchy: labels on one line, even tiles, fallbacks read as choices. Only the link targets are weak (finding 1) |
| venue-listing | 9 | Every value fits on one line with a muted sub-line, and the table and checklist are calm |
| venue-menu | 9 | Guesses can no longer be published. The gate, the "?" ring and the confirmed path are clear in both themes |
| venue-bookings | 9 | The allergy count is right, and the replied state is honest (finding 8 is cosmetic) |
| venue-reviews | 9 | Posting a reply shows a clear "Posted just now", and the badge drops to 1 |
| venue-remove | 9 | The sent state adds an In progress row with its 24-hour clock |
| admin-queue | 9 | Approve moves on to the next item with its own source and fields, and the count drops to 37 |
| admin-takedowns | 9 | The steps lead to the reply and then a closed state. Only the time arithmetic slips (finding 5) |
| admin-desk | 9 | Neutral timeline text, a two-line header, the contact pinned at the bottom, and a resolved state with Next stuck booking |
| admin-sources | 9 | The data-lead view shows the role-locked purge path, ending in a typed confirm |

I looked at every one of the 51 screens in light and dark: the main and new screens full size, the rest on contact sheets. I found no clipping, no overlap and no dark-mode contrast fault.
