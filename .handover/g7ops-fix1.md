Status: finished
Model and effort I ran as: Sonnet 5.5 (sonnet), medium
What I did: Fixed all 5 majors from .review/g7ops-r1.md (allergen confirm gate, wired primaries and states, claim, listing, desk). Added 10 new state screens (41 to 51 ops screens) and fixed the minors on lines I already changed (7, 8, 9, 12, 13, 14, 15, and 18's header spacing).
Files changed: design/prototype-v2/screens-ops.js, design/prototype-v2/styles-ops.css, tests/prototype-ops/ops-fix1.check.cjs, .handover/g7ops-fix1.md (shots/ not committed).

## Findings table (finding, change, test)
| # | Finding | Change | Test (tests/prototype-ops/ops-fix1.check.cjs) |
|---|---|---|---|
| 1 major | Guesses published as facts | On `venue-menu` Confirm is disabled and reads "Set 4 marks first"; foot reads "Set every ? to Contains or None, then confirm."; each "?" on a selected row is tappable and leads to the new `venue-menu-marks` (all four set to Contains, Confirm 2 dishes enabled, leads to new `venue-menu-confirmed`: 38 confirmed, 4 to check, sidebar badge 4). "?" glyph centred (`.o-al.s` padding-top 3px, line-height 1). Allergen columns 64px; Shellfish header is "Shellf." | "Confirm is disabled…", "foot copy…", "4 guesses…tappable", "venue-menu-marks: no ? left…", "? glyph within 1.5px", "columns 64px" |
| 2 major | Primaries and states go nowhere | Every filled primary has `data-go`: Confirm 2 dishes → venue-menu-confirmed; Reply in WhatsApp → new venue-bookings-replied (Amani confirmed, badge off); Post reply → new venue-reviews-replied (Otieno's Reply → venue-reviews-empty); Send request → new venue-remove-sent (new "In progress" row); Approve and Reject → new admin-queue-next (Comedy Night, 37 left, its own source and fields); Block this review ID → new admin-takedowns-step3 → Reply to the requester → new admin-takedowns-closed → Open the next request; Call venue → admin-desk-error → Call the front desk → new admin-desk-resolved; Purge 14 items → admin-sources-lead. One refresh button per section leads to its loading state. New `admin-sources-lead` (Wambui, data lead): click the staff chip on admin-sources; its ⋯ menu "Purge one site's items…" leads to admin-sources-purge. Also wired: hours Edit and Set a closure → venue-listing-error, Load more, the sources filter → admin-sources-empty, menu chips, Upload a new menu, a just-claimed venue's sidebar opens the empty states | "the filled primary has a next state" (8 screens), "every main, step and loading screen … can be reached by tapping", "no link points at a screen that does not exist", "admin-sources-lead leads to admin-sources-purge" |
| 3 major | venue-claim 8/10 | Labels "views, 30 days", "group picks", "requests" (one line); heading "What you get, free" is a plain `t2` aligned to the tiles; tile subtitles shortened to one line (equal heights); fallbacks are `li` rows with chevron and sub-line, leading to venue-claim-error; Help on WhatsApp, Find your venue, Venue terms have targets | "stat labels one line", "heading lines up", "four tiles same height", "fallbacks tappable rows with a chevron", "Help… all go somewhere" |
| 4 major | venue-listing 8/10 | `widths([130, 0, 150, 88, 76])` (value column 320px+); long values moved to sub-lines ("WhatsApp request" / "walk-ins · groups over 10 call"); photo caption on its own line under the strip; checklist sub-line "36 of 42 · 6 to check"; "Instagram, website" renamed "Links" so it no longer overflows its column | "value column ≥ 320px", "widths 130/auto/150/88/76", "no value wraps", "row actions not clipped", "caption and checklist one line" |
| 5 major | admin-desk 8/10 | Timeline rows carry `k-wn` etc.; only the dot is coloured (CSS `.o-tl .k-* .o-pt`); header is two lines (venue, "Tonight 8:00pm · 6 people"), "picked by vote · 2 vegetarian…" moved into What happened; contact block pinned to the bottom (`.o-pin`), script card stretches; holds rows are three short lines (no cut-off); hand-over is a full-width button in its card | "timeline text one neutral colour", "no header, hold or stuck line cut off", "two short lines", "contact within 40px of action bar", "hand-over full width" |
| 6 minor | Design hand-over claims | Not fixed: .handover/g7ops-design.md is not in my file list. The fixes it claimed are now made (3, 4, 5) | n/a |
| 7 minor | Empty states keep storyline counts | Sidebar counts are per screen; empty sections show no badge (`fresh` venue, `counts` per admin screen) | "empty section shows no badge" (3 venue, 2 admin) |
| 8 minor | Red badge not "late" | Red = late count (Takedowns 1, Bookings desk 2), neutral = total (5, 4) | "red badge = late count" |
| 9 minor | Done step says Not claimed yet | Done step shows the Claimed badge | "venue-claim-done: Claimed" |
| 10 minor | Holds vs Stuck disagree | Partly: the Mercato Verde hold is dropped because the venue said no; holds are now 2. Brian's two bookings are untouched | none (not asserted) |
| 11 minor | S7 case vs sources policy | Not changed (lines untouched) | n/a |
| 12 minor | Allergy arithmetic | "Peanut allergy: 30 dishes confirmed peanut-free, 6 contain peanut, 6 not checked yet." | "allergy line says…" |
| 13 low | Footer range wraps | Range is in a nowrap span | "footer time range on one line" |
| 14 low | Two "run again" controls | Only the primary "Run the purge again" stays (leads to admin-takedowns) | "one control for the purge" |
| 15 low | Skeleton beside error | Right column shows "Pick a booking" | "no skeleton beside the error card" |
| 16, 17, 18 | NOW times, merge message, header spacing | 18 done with finding 1. 16 and 17 not done (outside the fix list; 17 is for the Mac's merge) | n/a |

Tests run and result:
- node tests/prototype-ops/ops-fix1.check.cjs: pass, last line `45/45 checks passed`. Run against the base copy (935729725) it fails (first 3 checks FAIL, then it stops because venue-menu-marks does not exist): the tests fail before and pass after.
- python3 design/prototype-v2/shoot.py <all 51 ops ids>: pass, 102 shots (51 screens × light and dark); I looked at venue-claim, venue-listing (light, dark), venue-menu, venue-menu-marks, venue-menu-confirmed (dark), venue-remove-sent, admin-desk, admin-desk-resolved, admin-queue-next, admin-takedowns-closed, admin-sources-lead. shots/ restored, not committed.
- bash design/prototype-v2/check-kit.sh --list: for my files, before 0 hits in screens-ops.js and styles-ops.css; after 0 hits (one inline `margin-top:auto` I added was moved to the `.o-pin` class). The other groups' counts are unchanged.
- Board render: `google-chrome --headless=new --no-sandbox --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -c 'class="fr '` → `264` (2 × 132 screens; was 244 = 2 × 122), and Playwright saw 0 script errors.
- git diff --stat against 935729725 touches only the 4 files listed above.

Self-check against the brief:
- Each blocker and major has a fix and a test: the table above; there were 0 blockers and 5 majors, and each has named checks, all 45 passing.
- No file outside the list changed: git diff --stat shows only screens-ops.js, styles-ops.css, tests/prototype-ops/ops-fix1.check.cjs and .handover/g7ops-fix1.md. No kit file, no other group's file and no shots/.
- Hand-over says Status: finished and is pushed: yes.
- Brief rules: one filled primary per screen (new screens included; a disabled "Send request" and a disabled "Set 4 marks first" are the disabled primary), only In by name, buzz from real counts, Jacaranda only on Tilly text, no hex or px type added (check-kit 0 hits), light and dark both shot, zero spend.

Known limits:
- Not every error and empty screen can be tapped to: venue-bookings-error, venue-reviews-error, venue-remove-error, admin-queue-error, admin-takedowns-empty, admin-takedowns-error, admin-desk-empty, admin-sources-error are reachable from the board only (test prints them as INFO). The "?" tap in the prototype goes to a state where all four marks are already set; it does not cycle per click.
- Edit on rows other than Opening hours, Export CSV and the filter chips on bookings and reviews still have no target. Finding 6 (design hand-over text), 10 (Brian's two bookings), 11 (S7 vs takedown case), 16 (one NOW per screen) and 17 (merge message) are not fixed.
- The test needs internet for fonts and photos (like shoot.py) and the preinstalled Playwright; it is a plain node script, not part of the vitest run.
- I did not run the repo's pnpm turbo checks: nothing in apps or services changed.

What is left or risky: A review should look at the 10 new screens (venue-menu-marks, venue-menu-confirmed, venue-bookings-replied, venue-reviews-replied, venue-remove-sent, admin-queue-next, admin-takedowns-step3, admin-takedowns-closed, admin-desk-resolved, admin-sources-lead). They are built from the same kit parts as the main screens. Admin-queue-next's Approve leads to the "Queue clear" state to end the loop.

KIT REQUEST: none new (the earlier 9 stand).

## Founder said
nothing
