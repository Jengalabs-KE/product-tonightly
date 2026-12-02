# 05. Venue page and admin console: premium review

2 December 2026. Scope: `design/prototype-v2/screens-ops.js` and `styles-ops.css` (9 screens), compared with `screens-web.js`, `styles.css` and `kit.js`. I looked at all 18 shots (`shots/<id>-light.png` and `-dark.png`, 1480x1000) and checked them against `docs/product/10-venue-side.md` and `11-screens-and-flows.md`. No prototype file was changed.

## Verdict

The information design is good. Every screen has one clear job, the tables are calm, and the hairlines, tabular numbers and status chips read well in light and dark. It looks like a careful internal tool, not yet like Stripe, Linear or Airbnb Host. Three things hold it back:

1. **It is a fork of the kit, not the kit.** `styles-ops.css` redraws the button (36px, 10px corners instead of the kit's pill), the chip, the tag, the search field, the switch, the card and the stars under `o-` names. The venue page now has square-cornered buttons, but plansy.app has pills. A venue owner who goes from their public page to `venues.plansy.app` sees two products.
2. **The numbers contradict each other.** The allergen counts, the "Upcoming" and "Needs a reply" filters, and the days since the last check disagree across screens and sometimes inside one screen. That kind of slip makes a dashboard feel cheap.
3. **Contrast is weak in the small parts.** Status chips are 12px text at about 4.2:1. Off switches and empty checkboxes are 1.2:1 against the card.

No blockers. **Average score 6.7 / 10.** Counts: **0 blocker, 16 major, 42 minor.**

| Screen | Score |
| --- | --- |
| venue-claim | 7 |
| venue-listing | 6 |
| venue-menu | 6 |
| venue-bookings | 6 |
| venue-reviews | 7 |
| admin-queue | 7 |
| admin-takedowns | 8 |
| admin-desk | 6 |
| admin-sources | 7 |

---

## Across all nine screens

**C1. Major: buttons are forked from the kit.** `.ops .btn` sets 36px height, 10px corners and 14px text. The kit has 3 pill buttons (`.btn` 50px, `.btn.sm` 36px pill). The claim CTA adds a third shape inline (48px tall, 12px corners). The web place page (`web-place`) uses `.btn.sm` pills. *Fix:* delete `.ops .btn`, `.btn.lg` and the inline CTA style. Use `.btn.sm` for toolbar and table actions and `.btn.full` for the claim CTA. Add `.btn.ghost` (inset hairline) and `.btn.danger` (error-soft) to `styles.css` as kit variants so both products share them.

**C2. Major: status chip text fails AA at 12px.** Success on success-soft is 4.17:1, error on error-soft 4.17:1 and warning on warning-soft 4.29:1 in light. Small text needs 4.5:1. The kit `.tag` has the same problem, so fix it once in the kit: add `--success-text` and `--warning-text` (and `--error-text`) about 15% darker in light and unchanged in dark, and use them for chip text. Dark mode passes (6.7:1).

**C3. Major: off switches and empty checkboxes are nearly invisible.** The `.o-osw` off track, the `.o-ck .o-bx` ring and the menu table's empty checkbox all use `--fill-2`, which is 1.23:1 on white and 1.34:1 on the dark card. Non-text controls need 3:1. On the sources screen the switch state is the whole point. *Fix:* give the off track an inset 1px border in `color-mix(var(--text-muted) 55%, transparent)`, and draw empty checkboxes with 1.5px `--text-muted`. Do it in the kit `.sw` and reuse that.

**C4. Minor: table type has three sizes in one row.** `.o-otb` rows use footnote (13px), the first cell `.o-mn` is body (15px semibold), and headers are 11px uppercase with tracking. Row heights run from 36 to 72px in the same table. *Fix:* use 14px for every cell and 14px semibold for the first cell, with 12px muted sub-lines. Headers can be 12px sentence case or stay 11px caps, but pick one for both products. Set row height to 48px with one line and 56px with a sub-line. Right-align every numeric column with `tabular-nums` (already done for KSh, party and live).

**C5. Minor: red counters mean "to do", not "late".** The sidebar shows Menu 6, Takedowns 5, Bookings desk 4 and Queue 38 in solid red. Menu 6 is a to-do list, not an alarm. *Fix:* use a neutral pill for counts. Use red only when an SLA is at risk (a takedown under 4h, a booking stuck over 30 min).

**C6. Minor: grey initials look unfinished.** Ravi (sidebar), Faith (top bar) and "L" (queue source) are grey initials. The consumer screens use photo avatars. *Fix:* use the stand-in portraits from `photos.js`. Keep initials only as the fallback for a missing photo.

**C7. Minor: no empty, zero or error states.** There is no "queue clear", "no bookings yet", "no reviews yet", "no takedowns open", "vendor pull failed" or "WhatsApp number bounced". A premium tool designs these. *Fix:* add one empty state per screen in kit style (icon, one line, one action), and one error row style for the sources table.

---

## venue-claim (V1 to V3): 7

- **Major: the consent box is ticked for the venue.** "Plansy may send booking requests to this WhatsApp number" starts ticked. Spec 10 (K1, step 5) says this yes *is* the opt-in for the booking agent, and the Kenya Data Protection Act needs an explicit choice. *Fix:* start it unticked. The claim still works without it. Or ask it as a second question after the YES reply.
- **Major: the CTA is a one-off shape.** It is 48px tall with 12px corners, drawn inline. *Fix:* use the kit's `.btn.full` primary pill (see C1).
- **Minor: the "What you get" tiles wrap.** The four tiles are about 135px wide, so the titles wrap ("See Plansy / bookings", "Reply to / reviews") and the tile heights differ. *Fix:* use 2x2 tiles with the icon left and a one-line title, or 3 tiles at full width.
- **Minor: the stat labels wrap to two lines** ("saw your page in / Nov"). *Fix:* shorten them to "views in Nov", "group picks" and "booking requests", or give each stat 140px.
- **Minor: the day counts disagree.** The card says "34 days since checked", its footer says "Checked 28 Oct", and the listing screen says 35 days for the same date. *Fix:* compute one value from the date.
- **Minor: the rules band looks like an ad.** "Ads never change reviews." is a 22px blue headline in a tinted band, but the venue sees no ads here. *Fix:* title it "Fair-play rules", set the title at headline size, and make the band a quiet surface card.

## venue-listing (V4): 6

- **Major: the main column is squeezed.** "What guests see" gets about 160px and wraps to 3 lines (the address, hours and booking method rows). "Source" gets about 220px for 2 words. *Fix:* set the column widths to field 170px, value 1fr (at least 320px), source 180px, checked 110px and action 72px. Shorten the source text to an icon plus a short label ("OpenStreetMap · you confirmed" can go to the sub-line).
- **Major: the action column mixes two control types.** Eight blue "Edit" text links sit next to two grey 40px "Review" and "Add" buttons. The column looks unaligned and the links compete with the data. *Fix:* use one control per row. Either a ghost `.btn.sm` "Edit" that shows on hover (Linear style), with a tinted "Review" or "Add" only on rows that need attention, or text links throughout.
- **Minor: the Claimed badge changes colour.** It is green in the sidebar and blue in "How guests see you". The consumer `factBadge('Claimed', {k:'pri'})` is blue. *Fix:* make it blue everywhere.
- **Minor: the photo strip copy is hard to read.** "4 of 6 suggested · yours, uploaded 28 Nov. We never use Google photos." *Fix:* "4 photos, all yours (28 Nov). Add 2 more for a fuller page."
- **Minor: the right column is a stack of three cards with different heads.** One has a header bar, one has a header bar plus a note, and the closure box is a muted box with no header. *Fix:* use one card pattern, and make "Set a closure" a `.btn.sm` ghost button.

## venue-menu (V5): 6

- **Major: the allergen marks say the wrong thing.** A red tick in a red circle is labelled "Confirmed", but it means "contains this allergen, and you confirmed it". A tick reads as "safe". *Fix:* use a solid red dot or the allergen initial for "Contains", a dashed outline "?" for "May contain (our guess)" and a muted dash for "None". Write the legend that way.
- **Major: the counts contradict each other.** Three rows are ticked and show confirmed marks, the footer says "3 ticked", yet the chips say "Confirmed 0" and "Allergens not confirmed 42". The checklist on the listing screen says "0 of 42 confirmed". The bookings screen says "18 of your dishes are not yet confirmed nut-free". The consumer `web-place` shows "18 nut-free dishes · venue, 24 Nov". *Fix:* use one data set. Ticked but unsaved rows count as "3 selected", not as confirmed. The guest page must not claim venue-confirmed nut-free dishes while the venue has confirmed none.
- **Minor: the "Read" column uses decimals (0.97).** That is admin language. *Fix:* for venues show a chip, "Sure" or "Check this". Keep decimals for the admin queue.
- **Minor: the diet chips stack** (Veg / Jain on two lines), which breaks the row height. *Fix:* use one chip, "Veg, Jain", or put the chips inline with a 4px gap.
- **Minor: the low-confidence reason wraps in red** under the dish name ("Price unclear on / page 2"). *Fix:* show a one-line warning icon with a tooltip, or add a "Needs" column.
- **Minor: the purple dashed "?" circles are the loudest thing on screen.** Twelve of them pull the eye away from the dish names. *Fix:* draw "suggested" as a muted outline. Keep colour for confirmed "contains".
- **Minor: seven allergen columns have no grouping.** *Fix:* add a spanning "Allergens" header over the seven columns and put a thin divider before Diet.

## venue-bookings (V6): 6

- **Major: the filter and sort are wrong.** "Upcoming 6" is selected, but the table shows 8 rows, including Thu 4 Dec, Wed 3 Dec and a cancelled booking. The order jumps Fri, Sat, Sun, Thu, Wed. *Fix:* show only upcoming bookings, oldest first, with day group headers ("Friday 5 December"). Past bookings go under "Past".
- **Minor: the phone number looks like a status.** The header-right chip "Requests go to +254…" is styled like a status chip. *Fix:* make it plain meta text with a "Change" link.
- **Minor: stat captions wrap** ("Guests are told "about 20 / min""). *Fix:* "Guests told ~20 min".
- **Minor: "Export CSV" is muted text with an icon, not a control.** *Fix:* make it a `.btn.sm` ghost button.
- **Minor: the allergy line uses the wrong count.** "Peanut allergy: 18 of your dishes are not yet confirmed nut-free" does not match the menu (0 of 42 confirmed). *Fix:* tie it to the menu data (see venue-menu).

## venue-reviews (V7): 7

- **Major: the filter shows the wrong reviews.** "Needs a reply 6" is selected, but the list shows Dev P., who already has a reply. *Fix:* show only unanswered reviews under that filter, and show Dev under "All".
- **Minor: a 4.4 rating shows exactly 4 stars.** *Fix:* use the kit `starRow` with a partial fifth star, and drop the local `.o-stars`.
- **Minor: one legend row wraps** ("Verified receipt" / "M-Pesa or receipt / matched"). *Fix:* use a 2-column grid with a fixed 150px badge column.
- **Minor: the Google note floats in the header.** "Google 4.5 (1,180) is shown on its own…" sits as loose muted text at header right. *Fix:* move it into the rating card as a separate row, "Google 4.5 · 1,180 · shown separately".
- **Minor: the reply bar's primary sits next to a plain text button** (the forked button). *Fix:* use `.btn.sm` primary and `.btn.plain` as in the kit (see C1).

## admin-queue (X1): 7

- **Major: "Open original" wraps onto two lines** in the Source card header. It is visibly broken. *Fix:* add `white-space:nowrap` and shorten it to "Original ↗", or move it next to the account name.
- **Major: the filter chips take three rows** in the 290px list column, which pushes the queue down by about 80px. *Fix:* use one row: "All 38 · 48h 9" chips plus a "Type" dropdown, or a segmented control with an overflow.
- **Minor: the source chip colour is wrong.** "S2 · Claimed venue Instagram" is warning orange, but S2 is Low risk on the sources screen. *Fix:* colour the source chip by its risk tier.
- **Minor: the extracted values look like inputs** (filled 32px boxes), but editing is a separate "Edit" button. *Fix:* make them inline-editable on click, with a hover outline, or show plain text with a pencil icon on hover.
- **Minor: the list is cut off at the bottom** with no "8 of 38" note and no scroll cue. *Fix:* add a sticky footer "Showing 8 of 38 · Load more", or a fade.
- **Minor: only Approve shows its key hint (A).** The others are explained in a sentence. *Fix:* put E, M and R hints on their buttons and drop the sentence.
- **Minor: the confidence numbers in the list have no label** (0.78 under the time). *Fix:* use the small `meter` from the right panel, or the prefix "conf."

## admin-takedowns (X6): 8

- **Major: the primary action skips steps.** "Finish and reply" is enabled while 3 of 5 steps are still open. *Fix:* make the primary the next step ("Block this review ID"). Enable "Finish and reply" only when every step is done.
- **Minor: the "In progress" chip disappears on the selected row** (primary-soft on primary-soft). *Fix:* give selected rows a neutral fill, or give the chip a hairline.
- **Minor: the Item column wraps on every row.** *Fix:* widen it to 200px and truncate with a tooltip.
- **Minor: the detail "The item" block wraps awkwardly** ("Ember & Ash · 1 excerpt from "A Google Maps / reviewer""). *Fix:* put the venue name on line 1, "1 Google Maps excerpt · vendor pull 1 Nov" on line 2, and the review-text state as a chip.
- **Minor: the red sliver for 2h 12m left is hard to see.** *Fix:* show elapsed time filling the bar (21h48m of 24h), so the urgent row is the fullest bar.

## admin-desk (X8): 6

- **Major: the spec scope is missing.** X8 in spec 11 asks for "every hold with its K7 on one screen, alarm 15 minutes before" and "the closed-day 10:00 read of the desk line". The screen shows only stuck bookings. *Fix:* add a "Holds" tab or strip above the stuck list, with a countdown to each hold's alarm.
- **Minor: the timeline colours the sentence, not just the dot.** Orange, red and green body text lowers readability and hierarchy. *Fix:* keep the colour on the dot and set the text in `--text`.
- **Minor: the "Tonight" and "Soon" chips repeat the line below them** ("Tonight 8:00pm"). *Fix:* show the wait time instead ("47 min"), red past 30.
- **Minor: the centre card has about 250px of empty space** above the action bar, and the action bar is left-aligned with empty space after it. *Fix:* let the content fill the card, and put "Give back to Tilly" on the right of the action bar as a ghost button (it is a link under a chip now).
- **Minor: "Hand to a senior" is an action drawn as a muted note.** *Fix:* make it a `.btn.sm` ghost button with Joseph's name and shift.
- **Minor: a stat caption wraps** ("57 confirmed by / venues"). *Fix:* "57 confirmed".
- **Minor: the call script mixes 14px and 13px** (the `o-say` inline font override). *Fix:* use body (15px) for the line to say and footnote for the branches, with no inline overrides.

## admin-sources (X11): 7

- **Major: a destructive action sits on the card header.** "Purge a source" is always shown there, including to a verifier (Faith). *Fix:* move it into a per-row overflow menu, behind a role check, a typed reason and a confirm dialog naming the item count.
- **Minor: the reliability bar colours do not follow a rule.** 0.82 and 0.80 are orange, 0.78 is orange, but 0.50 and 0.40 are blue (no class). The bars also compete with the Risk chips. *Fix:* use one neutral bar with the number, coloured only below a stated threshold, and write the threshold in the column header tooltip.
- **Minor: "Live" means two things.** It is the header of the item-count column and also a value in "Last run". *Fix:* rename the column "Items".
- **Minor: the vendor card says "off" three times** (an Off chip, two off switches and an "Off by default" box). *Fix:* keep the switches and one line of policy text.
- Switch contrast: see C3. It matters most on this screen.

---

## Kit drift: local class to shared component

| Local (`styles-ops.css`) | Kit today | Action |
| --- | --- | --- |
| `.ops .btn` (36px, 10px corners), `.btn.lg`, inline claim CTA | `.btn`, `.btn.sm` (pill) | Delete the overrides and use `.btn.sm` / `.btn.full`. |
| `.btn.ghost`, `.btn.danger` | none | Add both to `styles.css` as kit variants. |
| `.o-oc` (+ `.ok .wn .er .in .ti .solid .dot`) | `.tag` (+ `.ok .wn .new .tilly .live`) | Merge into `.tag`. Add `.tag.er`. Map `.in` to `.new` and `.ti` to `.tilly`. Same 12px/600 type. |
| `.o-fchip` (30px, 13px) | `.chip` (34px, 15px) | Add `.chip.sm` (30px, 13px) to the kit with the count `<b>`, and use it in both products. |
| `.o-in-f` (36px, 10px corners) | `.search` (40px pill) | Use `.search` with a `.sm` size. Add a `.kbd` hint to the kit. |
| `.o-kbd` | none | Promote it to the kit as `.kbd`. |
| `.o-card`, `.o-ch`, `.o-cb` | `.grp` (inset grouped) | Add a desktop `.card` with head and body to the kit. `.grp` stays for lists. |
| `.o-osw` (40x24) | `.sw` (51x31) | Add `.sw.sm` to the kit and fix the off-state border (C3). |
| `.o-stars` | `starRow()` in kit.js | Use `starRow`. Add partial stars. |
| `.o-bar`, `.o-meter` | `.bar` (4px) | Use `.bar` with a `.bar.lg` (6px) size. Add `meter()` to kit.js. |
| `.o-ck .o-bx`, `.o-cbx` | none (iOS lists use check marks) | Add `.check` (round, for steps) and `.cbx` (square, for rows) to the kit. |
| `.o-otb` table | none | Promote it to the kit as `.tbl` with C4's type and row heights. The consumer web will need it for Takes and bookings history. |
| `.o-fld .o-val` (32px fill) | `.field` (52px) | Add `.field.sm` (36px) to the kit and use it for extracted values. |
| `textarea.o-ta` | none | Add `.field.area` to the kit with a focus ring token. |
| `.o-stat` tiles | none | Add `.stat` to the kit (label 13px, value 24px tabular, caption 12px). |
| `.o-src` source tag | `freshLine()` / `srcRating()` | Use the kit source line, or add `srcTag()` next to them in kit.js. |
| `.o-wa` WhatsApp thread | thread bubbles in the consumer chat screens | Share one bubble component. |
| `.o-side`, `.o-top` (shell) | `.dnav` (top nav) | Keep them, as the desktop app shell, but move them into the kit as `.shell-side` and `.shell-top`, sharing type and hairlines with `.dnav`. |
| `.o-muted-box`, `.o-note` | none | Add `.callout` (info, warn) to the kit. |
| `.ops .o-pgs` pager | none | Add `.pager` to the kit. |
