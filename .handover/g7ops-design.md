Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: Rebuilt all 9 G7 screens (venue page V1–V7, admin X1, X6, X8, X11) on the kit v3, fixed all 16 majors in audit 05 plus most minors, and added V8 "Remove or correct".
Added 32 state screens (empty, loading, error for every main screen; the claim flow's waiting, error and done steps; the sources purge dialog), so the group now has 41 screens.
One storyline for every ops screen (today Fri 5 Dec; claimed 22 Nov; 36 of 42 dishes confirmed 24 Nov, 18 nut-free, 6 contain peanut, 6 to check). It matches the consumer place and menu pages.

Files changed: design/prototype-v2/screens-ops.js, design/prototype-v2/styles-ops.css, .handover/g7ops-design.md

## Tests run and result

`python3 design/prototype-v2/shoot.py <all 41 ops ids>`: pass. All 82 shots render. I looked at every main screen in light and dark, and at every state screen (contact sheets, a mix of light and dark). After the fixes below, no screen clips or overlaps.

`bash design/prototype-v2/check-kit.sh --list`: pass. The counts for my files:

| Rule | Before (main 3b27c12) | After |
| --- | --- | --- |
| 1 px font size | 30 (styles-ops.css) | 0 |
| 2 hex colour | 6 (styles-ops.css) | 0 (paper menu exempt) |
| 3 px radius | 28 (styles-ops.css) | 0 |
| 4 raw palette token | 8 (styles-ops.css) | 0 |
| 5 inline margin/font/colour/background | 66 (screens-ops.js) | 0 |
| 6 local rule restyles a kit class | 8 (styles-ops.css) | 0 |
| 7 font under 12px | 7 (styles-ops.css) | 0 |
| 8 redeclares a kit name | 0 | 0 |
| **Total for ops files** | **153** | **0** |

Whole-repo totals went from 152 · 17 · 95 · 65 · 540 · 31 · 27 · 0 to 122 · 11 · 67 · 57 · 474 · 23 · 20 · 0. Every drop is from my two files.

`google-chrome --headless=new --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -c 'class="fr '`: **244**. The board has 122 screens, so this is twice the screen count, and Playwright logged no script errors. There is no `chromium` binary on this machine, so I used `google-chrome`, which is the same engine.

`git diff --stat origin/main` (excluding shots/, which I never staged):
```
 .handover/g7ops-design.md          |   5 +
 design/prototype-v2/screens-ops.js | 922 ++++++++++++++++++++-----------------
 design/prototype-v2/styles-ops.css | 327 +++++--------
```
(The hand-over line count grows with this file.)

## Audit 05: every major, and the minors I fixed

| Finding | Change | Screen |
| --- | --- | --- |
| C1 major: buttons forked | Deleted `.ops .btn`, `.btn.lg` and the inline CTA. Every button is now `btn()`: filled, tinted, plain, ghost or danger; sizes sm, md or lg; all pills. | all |
| C2 major: chip text under AA | `.o-oc` is gone. Statuses use kit `tag()` and `statusText()`, with the kit `--*-text` tones (4.5:1 or better). | all |
| C3 major: off switches and checkboxes invisible | Kit `toggle({size:'sm'})` and `check()`, which have the 3:1 `--control-edge`. | listing, menu, takedowns, sources |
| C4 minor: three type sizes in a row | Kit `table()` / `.tbl`: 14px cells, 48/56 rows, 12px sentence-case headers, numbers right-aligned and tabular. | all tables |
| C5 minor: red to-do counts | `countBadge(n,'neutral')`. Red only for SLA risk: Takedowns (one under 4h) and Bookings desk (two stuck over 30 min). The sidebar footer states the rule. | sidebars |
| C6 minor: grey initials | Ravi, Faith and Wambui borrow stand-in faces (`staffAv`). The queue source shows the venue photo. | all |
| C7 minor: no empty, zero or error states | 32 state screens (list below). The sources table has an error-row style (S10 "Failed 06:00 · Retry"). | all |
| V1 major: consent box ticked | Starts unticked, labelled optional. The claim still works without it; the done step says "Booking requests off". | venue-claim, venue-claim-done |
| V1 major: one-off CTA shape | `btn()` lg filled pill. | venue-claim |
| V1 minors: tiles wrap, stat labels wrap, day counts disagree, ad-like rules band | 2x2 tiles with icon on the left and one-line titles. Kit `stats()` with short labels. No relative day count on the claim page (dates only). A quiet "Fair-play rules" card. | venue-claim |
| V4 major: main column squeezed | Fixed-layout table with set widths. Short source labels with icons; the detail goes to a sub-line. | venue-listing |
| V4 major: mixed action controls | One control in every row: a plain sm button (Edit, Review or Add). | venue-listing |
| V4 minors: Claimed colour, photo copy, mixed right cards, closure | Claimed is blue everywhere (`statusText` pri). New photo copy. One card pattern on the right. "Set a closure" is a ghost button. | venue-listing |
| V5 major: tick means "contains" | Contains is now a filled disc with the allergen's letter (P, T, G, D…). Our guess is a dashed "?" ring and None is a dash. The legend says so. A tick is only ever a selection checkbox. | venue-menu, venue-menu-error |
| V5 major: counts contradict | One `MENU` record: 42 dishes, 36 confirmed 24 Nov, 6 to check, 18 nut-free, 6 contain peanut. The chips read All 42 · To check 6 · Confirmed 36. The "To check" filter shows exactly those 6 rows, and "2 selected" means unsaved ticks. Listing, bookings and the sidebar use the same numbers, and they agree with the consumer pages (web-place "18 nut-free · venue, 24 Nov"; menu "36 of 42 confirmed"; Chicken malai kebab KSh 1,350, not confirmed). | venue-menu, venue-listing, venue-bookings |
| V5 minors: decimals, stacked diet chips, wrapping red reason, loud "?", no grouping | The confidence decimals are gone. One diet tag ("Veg, Jain"). The reason is a one-line amber statusText. The "?" ring is muted. A spanning "Allergens" header and a divider before Diet. | venue-menu |
| V6 major: filter and sort wrong | "Upcoming 6" shows exactly 6 upcoming rows, soonest first, under day group rows. Declined, cancelled and past bookings are gone from this view. | venue-bookings |
| V6 minors | The phone number is plain meta with a "Change" link. Short stat labels. Export CSV is a ghost button. The allergy line uses the MENU numbers and links to the 6 dishes. | venue-bookings |
| V7 major: filter shows a replied review | "Needs a reply 2" shows only the 2 unanswered takes (Halima, Otieno). The sidebar says 2. | venue-reviews |
| V7 minors | `starRow(4.4)` with a partial star. The legend uses a fixed 160px badge column. Google 4.5 (1,180) sits inside the rating card, "shown separately". Kit reply buttons. | venue-reviews |
| X1 major: "Open original" wraps | Now a plain sm "Original ↗" in the source header. | admin-queue |
| X1 major: filter chips take three rows | One row: All 38 · Next 48h 9, plus a "Type" menu. | admin-queue |
| X1 minors | The source tag is coloured by risk tier (S2 Low = green). Values are inline-editable text, with a hover outline shown on "Ends". The list has an "8 of 38 · Load more" footer. Key hints A, E, M and R are all shown. Confidence reads "conf. 0.78". | admin-queue |
| X6 major: finish skips steps | The primary is the next step, "Block this review ID". "Finish and reply" is disabled, with "unlocks when all 5 steps are done". | admin-takedowns |
| X6 minors | Status is a statusText dot, so it stays readable on the selected row. Item and source share one truncated cell. The detail item has two lines and a "Hidden" tag. Elapsed time fills the clock bar, so the most urgent row is the fullest. | admin-takedowns |
| X8 major: spec scope missing | Added a "Holds" card: each hold with its confirm-by (K7), the alarm 15 min before, and "Alarm in 3 min" on Lantern House. Added the closed-day 10:00 desk-line read and "who said yes to messages" (venue contact). Desk hours Thu–Sun 10:00–21:00 (K24). | admin-desk |
| X8 minors | Timeline colour is on the dot only. Rows show the wait ("50 min"), red past 30. The centre card is filled. "Give back to Tilly" and "Hand over" are ghost buttons. Short stat line. The script line is 15px, with no inline overrides. | admin-desk |
| X11 major: purge on the card header | Purge sits in each row's ⋯ menu. A verifier sees it locked ("Data lead only"). The data lead gets a dialog naming the item count (14) and the site, a typed reason, and a typed confirm "PURGE 14". | admin-sources, admin-sources-purge |
| X11 minors | Reliability is one ink bar, red under 0.60 (stated in the footer). The column is renamed "Items". The vendor card has the switches and one policy line, no "off" said three times. | admin-sources |
| V8 (added) | "Remove or correct": request type (choice cards), item, what's wrong, Send. A "Your requests" table with the 24h clock and outcomes. Links to Listing for the venue's own facts. | venue-remove |

Minors left: none of the listed ones. One partial: the X1 extracted values show the inline-edit outline on one row as a hover demo. The edit itself is not drawn.

## States (empty, loading, error) and flows

- venue-claim: `venue-claim-loading` (waiting for YES), `venue-claim-error` (number not on WhatsApp → Instagram code), `venue-claim-done` (→ venue-listing)
- venue-listing: `-empty` (just claimed), `-loading`, `-error` (hours not saved, field error)
- venue-menu: `-empty` (no menu), `-loading` (reading the PDF, page 2 of 4), `-error` (page 3 unreadable; Confirmed view with contains letters)
- venue-bookings: `-empty`, `-loading`, `-error` (WhatsApp number bouncing, requests paused)
- venue-reviews: `-empty` (all caught up), `-loading`, `-error` (phone number in a public reply)
- venue-remove (V8): `-empty`, `-loading`, `-error` (not sent)
- admin-queue: `-empty` (queue clear), `-loading`, `-error` (source post removed)
- admin-takedowns: `-empty`, `-loading`, `-error` (purge job failed; that step has "Run again")
- admin-desk: `-empty` (nothing stuck, holds still shown), `-loading`, `-error` (call didn't connect)
- admin-sources: `-empty` (no match for "tiktok"), `-loading`, `-error`, plus `-purge` (the data-lead dialog)

Every data-go target in the group, checked by rendering all 41 screens in Playwright: venue-claim, venue-claim-loading, venue-claim-error, venue-claim-done, venue-listing, venue-menu, venue-bookings, venue-reviews, venue-remove, web-place, admin-queue, admin-takedowns, admin-desk, admin-sources. All exist; there are no dead links.

## Scores (mine)

| Screen | Score | Why |
| --- | --- | --- |
| venue-claim | 9 | One clear job and one pill CTA. Consent is unticked and optional. The flow ends on the listing (waiting, error and done steps). |
| venue-listing | 9 | Calm fixed table with one control per row. Checklist numbers come from the same record as the menu. |
| venue-menu | 9 | Allergen marks can't be misread. Counts agree everywhere. The filter shows exactly the rows it names. |
| venue-bookings | 9 | Day-grouped upcoming list. The detail shows the real WhatsApp message and the allergy facts from the menu. |
| venue-reviews | 9 | The filter is honest. Tilly's draft is in an editable field. The rating card keeps Google separate. |
| venue-remove (V8) | 9 | A simple request form and a clock-backed history. It links back to self-serve edits. |
| admin-queue | 9 | Three panes on Linear-style density. Numbered evidence ties the post to the fields. One row of actions with key hints. |
| admin-takedowns | 9 | Elapsed bars rank urgency at a glance. Finishing is gated by the steps. |
| admin-desk | 9 | Holds with K7 alarms, stuck bookings with the wait, the call script and the group update on one screen. |
| admin-sources | 9 | Dense but legible. Purge is behind menu, role, reason and typed confirm, and it names the count. |

## Self-check against "Done when"

- Every blocker and major in audit 05 is fixed. Proof: the table above has all 16 majors (C1–C3, V1×2, V4×2, V5×2, V6, V7, X1×2, X6, X8, X11), each with its change and screen id.
- check-kit counts for my files are lower: 153 → 0. No local rule restyles a kit class (rule 6 is 0 for my files). I also avoided kit-class selectors by hand: styles-ops.css only targets `o-*` classes and `.o-menu-pg`.
- Every screen renders in light and dark with no clipping or overlap. Proof: shoot.py ran on all 41 ids (82 shots), and I looked at them. Fixed during review: admin search overflow (kit collision, below), listing, menu, sources and takedowns column widths, the desk footer, and a narrow error card.
- Main screens have empty, loading and error states. Proof: the list above, 3 per main screen.
- No dead links. Proof: the data-go list above, checked by rendering.
- I score every screen 9 or above. Proof: the score table above.
- No file outside the list changed. Proof: the diff stat above. The shots/ PNGs were re-shot locally but never staged.
- Status: finished, and this file is pushed.

## KIT REQUEST

1. **`searchField({size:'desk'})` and `field({size:'desk'})` add the class `desk`, which collides with the desktop frame `.desk{width:1440px…}`.** The search box grew to 1440px and covered the top bar. I used the default search size and `size:'sm'` fields instead. Rename the size class (for example `d36`).
2. **`statusText(…, {tone:'tilly'})` adds the class `tilly`, which collides with the Tilly avatar `.tilly` (a purple disc).** I drew Tilly status as `<span class="stx at">` instead. Rename the tone class (for example `stx.acc`).
3. **`field({multiline:true})` does not wrap: `.field .fv` keeps `white-space:nowrap`.** I wrap the value in my own `<span class="o-wrap">`. The kit should set `.field.area .fv{white-space:normal}`.
4. **`table()` needs header groups (colspan), row groups (day headers) and per-row classes.** I hand-wrote `.tbl` markup for the menu (Allergens header) and bookings (day rows) via local `menuTable` and `groupTable`. I also pass `table-layout:fixed` plus a colgroup through `widths()`. Add `cols` widths, `groups` and `fixed` options.
5. The console shell (`.o-side`, `.o-top`, `.o-it`) as `.shell-side` / `.shell-top`, plus `.o-ch` / `.o-cf` card head and foot rows for flush desktop cards.
6. Row overflow menu (`.o-menu`), a centred dialog over a blurred page (`.o-scrim`, `.o-dlg`), and a compact three-line list row (`.o-row`).
7. Allergen mark (`.o-al` c / s / n). It should live next to `ALLERGEN_ICONS` so the consumer menu uses the same contains / guess / none language.
8. WhatsApp message mock (`.o-wa`). Consider sharing it with `.wa-*` in screens-night.
9. Staff portraits: photos.js has no faces for staff (Ravi, Faith, Wambui). I borrow stand-ins in `staffAv`. Add staff stand-ins to PEOPLE.

## Known limits

- Two consumer files (G1, G2) word the peanut count slightly differently ("6 with peanuts" against "6 contain nuts"). My screens say "6 contain peanut", which matches web-place. Those files are outside my list.
- Staff faces are borrowed consumer stand-ins (see KIT REQUEST 9).
- Admin sidebar items with no screen in this group (Places, Events, Claims, Moderation, Agents, Data quality, Costs) are not links. They are out of scope, and none has a dead data-go.
- Motion and haptic notes are written in the screens-ops.js header. Nothing animates in the prototype beyond the kit spinner and skeleton.

What is left or risky: KIT REQUESTs 1 to 3 are kit bugs that other groups may hit too, and the Mac should fix them in the kit. The shots/ folder needs the usual re-shoot on the Mac after merge.

## Founder said
nothing
