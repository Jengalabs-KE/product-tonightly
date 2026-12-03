# Premium design review 01: core loop, the rest, Android and web

2 Dec 2026. Prototype v2, `design/prototype-v2/`. Files reviewed: `screens-ios.js`, `screens-rest.js`, `screens-android.js`, `screens-web.js`, with `kit.js`, `styles.css`, `tokens.css` and `README.md`. Every screen was judged from its light and dark shots in `shots/`. Spec checked against `docs/product/11-screens-and-flows.md`.

Severity: **Blocker** (broken, or against a hard product rule), **Major** (a premium user would notice; fix before the founder demo), **Minor** (polish).

## Verdict

The bones are right. It's on, Booked, the Huddle card, Tilly chat, Take, Settings and Welcome already feel like Apple or Airbnb work: calm, one clear action, real photos, good type. The weak points are elsewhere:

1. **Broken controls.** Two segmented controls show no selection.
2. **A product rule is broken.** Who said Maybe or Can't shows by name.
3. **Unreadable text on photos.** Hero text is hard to read where it sits over bright tablecloths and plates.
4. **Too much small grey text.** The 2 Dec "show every detail" pass added it to every card, and the home, the place page and Explore no longer feel calm.
5. **Pastel buttons in dark mode.** Every filled button in dark is #93B2FF with dark text, which reads washed out rather than premium.
6. **Too many pill shapes.** Seven pill components where three would do.

Fix the 4 blockers and the top majors and this is an 8 out of 10 prototype.

**Average score: 6.8 / 10** (38 screen entries; the Today feed shots `tonight-feed1` to `4` are scored as one).

---

## Core (iOS), `screens-ios.js`

### tonight (Today home; also `tonight-scrolled`): 7/10
- **Major**: The hero says the same thing three times: "Saffron Yard is leading", "4 in · picks close 6pm", "Closes in 2h 18m · Saffron Yard 3, Lantern House 1" (lines 65–67). Fix: two lines only, "Saffron Yard leads 3–1" and the faces with "4 in · closes 6pm (2h 18m)".
- **Major**: The meta line "Amani's crew · Friday 8:00pm" and the face row sit on the brightest tablecloth highlights. In dark mode the meta line is barely legible. The scrim (`--gradient-scrim`, 0 → 70% over 62% height, `styles.css` `.pho .scrim`) is too light for 5 lines of text. Fix: a hero-only scrim of 0 → 85% over 75% height, eased. Or move the photo focus up with `object-position: center 30%`.
- **Minor**: In dark mode the poster ends in a hard horizontal edge at about y 630 (`tonight-dark`, `tonight-scrolled-dark`). Fade the bottom 80px of the photo into `--bg` (line 73).
- **Minor**: The first shelf card's name truncates ("Afro House Sundo…") at 156px. Clamp names to 2 lines, or widen the cards to 172px.
- **Minor**: The Plans tab carries an unread dot on every screen, including first run with no plan (`config.js` `dot: true`). Show it only when something needs you.

### Today feed (`tonight-feed1` to `tonight-feed4`, `todayFeed()`): 6/10
- **Major**: Six shelves sit under the hero, and every card carries 3 or 4 lines of 12–13px grey: meta, rating · price · friend, and a source and freshness line (lines 15–46). The feed reads as a data table, not Instagram or Airbnb. Fix: each card gets its name, one meta line and one social or rating line. Keep the source line only on Trending, where it is the point.
- **Minor**: The two lines under each Trending card both truncate ("Zara sav…", "updated 1h ago" cut off, line 18). Drop one.
- **Minor**: This weekend lists Sat 6 Dec before Fri 5 Dec. Sort by date (lines 21–23).
- **Minor**: Afro House Sundowner is "Live" tonight in the first shelf and "Sat 6 Dec" in This weekend, with the same photo. Pick one.
- **Minor**: The same stand-in photos repeat within one scroll. Jazz is both the Jazz on the Terrace card and the Live music tile; the lantern and kanzi photos come back again. Use each photo at most once per screen.
- **Minor**: Collection tile titles on bright photos (Live music, Sunday brunch) have weak contrast. Use a full-height scrim on the 110px tiles (line 48).
- **Minor**: The footer "Buzz shows only when enough people are talking…" is a system note. Move it into the buzz sheet.
- **Minor**: The friend card hand-builds its stars in cobalt (line 30) instead of using `starRow()`. The reaction row ("Yummy 12 · Helpful 4 · Want to go") is 13px text with about 20pt targets. Make each one at least 44pt.

### explore: 7/10
- **Major**: Each sheet row has 5 lines (name, meta, open and rating, Tilly's reason, freshness), so only 2 rows show above the tab bar (line 144). Apple Maps and Airbnb show 3. Merge Tilly's reason and freshness into one line, or drop freshness from the list.
- **Minor**: "6 with unknown hours shown last, flagged" is engineering copy (line 139). Use "6 more with hours not confirmed", or drop it.
- **Minor**: The 20px friend faces at the top right of each row can't be read. Use words ("Wanjiru went") in the reason line.
- **Minor**: The "Distance" sort is 13px text with no tap area. Make it a 34px chip.

### explore-up: 6/10
- **Major**: The list group sits on a sheet of the same white (`.grp` on `.sheet`), so the rows have no container. The 44px thumbnails are vertically centred against 4-line rows and look adrift (line 105). Fix: top-align (`align-items:flex-start`), use 56px thumbnails like Ask, and either tint the group or drop the inset.
- **Minor**: The rank numbers are muted regular text glued to the name. Use semibold tabular numerals in a fixed 20px column, or drop them.
- **Minor**: The freshness line truncates ("Instagram, Plansy · 1…").

### buzz: 7/10
- **Minor**: "Open" as a grey value with a chevron reads as opening hours. For external sources use an `arrow-up-right` trailing icon (lines 119, 121).
- **Minor**: The photo behind the sheet is almost all black, so there is no sense of place. Use a photo with a visible subject.
- **Minor**: The sheet header is a left title with × on the right. Every other sheet has × on the left and a centred title (`stepHead`, `bookingSheetBody`). Use one pattern.

### place: 6/10
- **Major**: Above the fold, 7 layers stack up: a seal plus a "Claimed" badge (the same claim twice), the buzz chip, 5 fact badges in 2 rows, 3 rating cells, a freshness line, 5 action circles and tabs (lines 155–162). README promised "one meta line… one ratings line". Fix: name and seal; one meta line with "Open till 11pm"; one ratings line ("★ 4.8 Plansy · 4.5 Google · 4 friends went"); 3 actions (Save, Share, Directions). Move the badges into Details.
- **Major**: Two actions do the same job. The "Suggest" circle equals the dock's "Pitch to Friday dinner". The "Book a table for me" plain button promised in README is missing from the dock (line 196). Fix: remove the Suggest circle and add the plain secondary button to the dock.
- **Minor**: The quote attribution "Wanjiru · ★★★★★ · Booked with Plansy" wraps under the dock fade. Give it its own line (line 165).
- **Minor**: The photo carries the "By the venue" tag, the dots and "1 of 24" all on its bottom edge. Keep the dots and show the count on tap.
- **Minor**: Three header styles on one page: `placeSecH` headline, `grp-h` footnote ("Details") and the shelf title. Use one.

### plans: 5/10
- **Blocker**: The segmented control shows no selection. Line 204 writes `<div class="ov">Plans</div>`, but `.seg>div.on` is the selected style; `.ov` is the photo-overlay class. Change it to `class="on"`.
- **Major**: The live plan card's meta "Fri 8pm · Saffron Yard leading 3 to 1" sits over the bright table and is hard to read (same scrim issue as the home).
- **Minor**: The crew row subtitle wraps ("last: Lantern / House"). Drop "5 people", since the faces show it (lines 212–214).

### new-plan: 8/10
- **Minor**: The footnote "Filled in from your last plan…" uses the `grp-f` 32px indent, but the chips above start at 16px, so the left edges don't line up (line 231).
- **Minor**: The sheet backdrop (`sheetBehind('crew')`) shows only as a black strip with no context. Use the home behind it, scaled.

### plan-options: 7/10
- **Minor**: The section head "Tilly's shortlist for your crew" is in footnote style, while the step before uses Title 3 headers ("What", "When"). One flow should use one header style.
- **Minor**: Each row has 4 lines including freshness. On a picker that is noise; keep the meta line and one reason.
- **Minor**: Only the 26px circle reads as tappable. Make the whole row the toggle and show a pressed state.

### plan-share: 6/10
- **Major**: In dark mode the message preview card vanishes. It uses `var(--surface)` (#202227) on a dark sheet of the same colour (line 249). Use `--color-neutral-grey-800`, as `.sheet.grouped .grp` does.
- **Major**: This is the growth moment, and the preview doesn't look like WhatsApp. It has no bubble and no link preview, and the URL breaks mid-word ("fri-/dinner"). Render it as a WhatsApp bubble with the link card (photo, "Friday dinner · pick one", plansy.app), and `white-space:nowrap` on the link.
- **Minor**: The "More options" subtitle is a feature list. Use "Votes, private needs, time slots".

### plan-home: 6/10
- **Blocker**: It breaks the spec rule "Never show… who said Maybe, Pass or Can't… Only In is shown by name" (`11-screens-and-flows.md`, Design notes). Achieng shows as "Maybe" with a purple ring and Brian as "No reply" (line 265). The same leak is on It's on and Booked ("Brian can't make it", `whoIn`, line 296), Square up ("Achieng couldn't make it", line 391) and the Huddle's greyed faces (line 280). Decision #4 covers picks, not Maybe or Can't. Fix: show In by name, and give everyone else a neutral "1 more" or "waiting". If the founder wants the reverse, change the spec first.
- **Major**: Five cobalt targets compete: "Lock early", "Nudge Brian", "More options", the filled "Lock Saffron Yard now" and the plain "I can't make it". Remove "Lock early" from the countdown, since the dock does it (line 263).
- **Major**: The step tracker (Time · Suggest · Vote · Decided · Booked) contradicts Simple mode: the organiser never did a Time or Suggest step (line 262). Use 3 steps (Picks, It's on, Booked) or drop it. The countdown already says where you are.
- **Minor**: The 206px header puts the meta line right under the glass buttons and over lamps, which is cramped and low contrast. Make it 260px with the stronger scrim.
- **Minor**: The tally is shown four ways: count, bar, faces and tick. Drop the bar.
- **Minor**: The organiser's second dock action is "I can't make it". Move it into a ··· menu for the organiser.
- **Minor**: The group header "Pick one · your pick is ticked · live totals" reads like instructions. Use "Your pick".

### huddle: 8/10
- **Minor**: In light mode the stacked-card ghosts read as a grey smear under the card (lines 282–283). Use one offset card with a soft shadow, or drop them in light.
- **Minor**: The card holds 5 lines on a busy city photo. The 12px freshness line on the photo is unreadable; drop it.

### its-on: 8/10
- **Minor**: In light mode the glass nav circles (× and share) are white on white and almost invisible. The same is true on booked, tilly, phone, code, profile and settings. Fix: `.theme-light .plain .gb, .theme-light .scr.plain .gb {background:var(--fill)}`.
- **Minor**: "Booking Not sent yet" in amber on the celebration pass reads as a warning. Use neutral "Next: book the table" (line 312).
- (Privacy leak "Brian can't make it": see plan-home blocker.)

### booking: 7/10
- **Major**: The spec (F-5) asks for a notes row (occasion, high chair, diets) and the exact message on the sheet. Here the message hides behind a "Preview" row and there are no notes. Add a "Notes for the venue" row, and show the message inline, collapsed to 2 lines.
- **Minor**: Tilly's voice is 17px here (`bd`), 13px on It's on (`fn`) and 15px in Ask. Use one Tilly line style.

### booked: 8/10
- **Minor**: The booking code in SF Mono looks technical. Use semibold tabular figures with 1px tracking.
- **Minor**: The red "Cancel booking" sits right under the filled "Done", so it is easy to mis-tap. Move cancel onto the pass ("Free cancellation until 4pm Fri · Cancel").

### square-up: 5/10
- **Blocker**: The segmented control shows no selection. Line 385 uses `class="ov">Even`; change it to `class="on"`.
- **Major**: The people don't match the rest of the flow. Brian "can't make it" on It's on and Booked but has paid here. Achieng was "in" but "couldn't make it" here. Wanjiru "Paid the bill" shows KSh 2,920, though she paid KSh 11,680. Fix the cast, and show Wanjiru as "Paid KSh 11,680 · gets back KSh 8,760".
- **Minor**: The note under the button leaves "fee." alone on a line. Shorten it: "M-Pesa asks for your PIN. We never see it. No fee."

### activity: 6/10
- **Major**: The "Needs you" rows are heavy. Titles wrap to 2 lines, subtitles to 2 lines, and each row adds a 36px tinted button, an unread dot and a corner badge (lines 411–414). Fix: one-line titles ("Kamau invited you · Sunday brunch"), one-line subtitles, and buttons with a 44pt tap area.
- **Minor**: Each icon is shown twice: icon tiles (amber timer, green money, purple sparkle) plus corner badges. Drop the corner badge where the lead is already an icon.
- **Minor**: "Mark all read" is bare text in the nav bar; every other nav item is a glass button.

### me: 7/10
- **Major**: The icon tiles are a rainbow (purple, cobalt, green, amber, red, grey), against system rule #4 ("one Cobalt action per screen"). Settings repeats it. Use one tile style: a `--fill` tile with a `--text-2` glyph, or cobalt only.
- **Minor**: The Stamps progress bar sits under "6 of 24" but measures Night owl at 4 of 6 (line 443). Label the bar or drop it.
- **Minor**: The four-number stat bar repeats Profile. On Me, the name and "See profile" are enough.

### guest: 7/10
- **Major**: Against spec W1, there is no "None of these work for me" link and no deadline; the guest never learns that picks close at 6pm. Add "Picks close Fri 6pm" under the title and the link under "I can't make it" (line 464).
- **Minor**: The mobile Safari bar shows a muddy gradient band under the URL pill (`guest-light`, `web-home-390`, `web-place-390`). Give `.safari` a solid `--bg` base with glass only behind the pill (`styles.css` `.safari`).
- **Minor**: The "A) / B)" letters in the titles read like a form. Show the letter as a small chip that matches the WhatsApp message.

### guest-done: 6/10
- **Major**: Against spec W2, "Get updates on WhatsApp" is missing right after "I'm in". It is the retention hook. Make it the filled button and "Done" plain (line 486).
- **Minor**: The name field has only a placeholder and no save affordance. With tinted "Done", the screen has no clear main action.

## The rest, `screens-rest.js`

### welcome: 8/10
- **Minor**: "Apple and Google sign-in are under 'More ways' on the next screen" explains the interface. Show "Continue with Apple" as a tinted second button instead and drop the note (line 15).

### phone: 7/10
- **Minor**: "Your number" sits 20px under the back button, which feels cramped. Add about 16px (line 21). The same applies to code.
- **Minor**: The field has no label, and "Send code" looks enabled with only 8 of 9 digits. Show a disabled state.

### code: 7/10
- **Minor**: "Resend in 0:24" is body text. Make it a plain button that becomes active at 0:00.

### tonight-new: 6/10
- **Major**: "Nothing planned. Yet." is white text on bright plates and fries, hard to read in both themes (line 44). Use a darker night or crowd photo, or a solid surface card with the photo above.
- **Minor**: The × that dismisses the diet row is an 18px glyph with about a 24pt target. Make it 44pt.

### ask: 7/10
- **Major**: The top result signals verification three times: a "Verified" tag on the photo, the seal next to the name and the "confirmed by the venue" line. It also carries two photo tags ("Verified" and "Fits all 6"), against "at most one tag per card" (lines 61–62). Keep the seal and one tag ("Fits all 6").
- **Minor**: The search field in the nav truncates the query and has no clear (×) button.
- **Minor**: The action bar mixes 36px tinted buttons with 44px glass circles on one line. Use one height.

### tilly: 8/10
- **Minor**: The place cards in the chat have no actions. Add a chevron, or "Plan it" and "Save" mini buttons, as spec F-6 asks for ("cards with buttons").
- **Minor**: The suggestion chips run off the edge with no fade.

### take: 8/10
- **Minor**: Empty stars use `--fill-2` and almost disappear in light mode. Use `--line`.
- **Minor**: × goes to Square up (`data-go="square-up"`, line 102). Close should return to where the user came from.

### seen: 7/10
- **Minor**: The post header shows two status signals ("Booked with Plansy" badge and "Trusted Taster"). Keep the badge; Trusted Taster belongs on the profile.
- **Minor**: The reactions are 15px text with small targets. Give each a 44pt tap area.

### profile: 7/10
- **Minor**: "6 of 24" in cobalt looks like a link. Make it muted (line 152, `shelfHead`).
- **Minor**: The stamps use 4 treatments (cobalt fill, ink fill, dotted outline, locked fill). Use two: earned and not yet.
- **Minor**: Three fact badges nearly touch both edges. Show two at most.

### settings: 8/10
- **Minor**: Rainbow tiles appear only in Permissions. Follow the single tile style from Me.

## Android, `screens-android.js`

### tonight-android: 6/10
- **Major**: Dark mode is not night-first. iOS dark turns the live plan into a full-bleed poster; Android just changes the colours. Mirror the poster.
- **Major**: The hero meta line and the face row overlap the bright table, as on iOS. Apply the same scrim fix.
- **Minor**: The bell in the top bar duplicates the Activity tab. Remove it.

### place-android: 6/10
- **Major**: It has the same density as the iOS place page (2 rows of chips, a rating card, 5 tonal actions, the quote, then the button). Apply the same cut.
- **Minor**: The top-bar icons on the photo look bare over bright lamps. Make sure `.m3-ib.on-photo` renders its 35% dark container.
- **Minor**: The iOS `buzz()` tag and the `.tag.glass` "1 of 24" appear on Android. Use M3 assist chips.

### huddle-android: 8/10
- **Minor**: "Tilly's pick" uses the iOS tag. On Android use an M3 suggestion chip in the tonal accent.

## Web, `screens-web.js`

### web-home (1440): 6/10
- **Blocker**: The hero meta line "Amani's crew · Friday 8:00pm · Saffron Yard is leading" can't be read over the white tablecloths in light or dark. This is the worst case of the scrim issue. Fix: a left-to-right gradient on wide heroes (`linear-gradient(90deg, #17181CCC, transparent 65%)`) plus the stronger bottom scrim.
- **Major**: The web home is the hero, Friends went and one shelf. The Today feed (Trending, This weekend, Collections, decision #42) is missing, so web is thinner than the app. Add Trending and This weekend as 4-up rows.
- **Minor**: The Friends went column ends about 80px above the hero's bottom, leaving a ragged edge. Stretch it or add a fifth row.

### web-place (1440): 7/10
- **Minor**: "Report a problem" wraps to 2 lines and the facts line beside it wraps and gets clipped. Give them one line each, stacked.
- **Minor**: The action card title "Friday dinner is on" is wrong, since picks are still open. Use "Add to Friday dinner?".
- **Minor**: The Save, Write a Take and Directions buttons float mid-height. Align them to the title's baseline row.

### web-guest (1440): 6/10
- **Major**: The hero line "Amani's plan" with the face sits over the bright tablecloths and is hard to read.
- **Minor**: In light mode the option rows use `.soft-row` (paper) on a paper page, so they have no container; dark mode shows them. Use `--surface` in light.
- **Minor**: It has the same W1 gaps as `guest` (no deadline, no "None of these work").

### web-home-390: 6/10
- **Minor**: It has the same hero legibility issue and the same missing feed as the desktop home.
- **Minor**: "Westlands, Friday 5 Dec" loses the location icon and the area picker that the app has.

### web-place-390: 6/10
- **Minor**: In dark mode the rating cells have no container. `.plain .rsrc` uses `--bg`, which is the page colour (`styles.css` line 494). Use `--surface` in dark.
- **Minor**: "Pitch to Friday dinner" is the main action on a public page. A logged-out visitor needs "Plan this with friends".

---

## Cross-screen patterns

These patterns run through many screens. Fix each one in the kit, not screen by screen.

1. **Major: Dark-mode filled buttons are pastel.** `--primary` in dark is #93B2FF with ink text (`tokens.css`), which reads washed out next to Spotify, Uber or Apple dark UIs. Keep Cobalt #2457F5 with white text for filled buttons in dark (5.6:1), and use #93B2FF only for text links, ticks and stars. One token change: a `--primary-fill` role.
2. **Major: Seven pill components.** `.tag` (24px, 600), `.bdg` (26, 500), `.bdg.sm` (20, 600), `.vl` (no fill), `.tk-chips` (28, outlined), `.chip` (34) and `.m3-chip` (32, radius 8), plus `srcRating` and `buzz()`. Consolidate to three: **Tag** (24, on photos and cards, one per card), **Chip** (34, filters and choices), **Badge** (26, page facts only). Delete `.vl` and `.tk-chips`.
3. **Major: The data doesn't hold together across the main flow.** Brian and Achieng swap status between plan-home, It's on, Booked and Square up. The Sundowner is tonight and Saturday at once. "Play the main flow" will expose this to the founder. Keep one cast sheet in `kit.js` (who is in, who paid, totals) and read every screen from it.
4. Detail creep (counted per screen above). Since the 2 Dec pass, every card and row carries freshness, source, rating with source and friends in 12–13px. That undoes audit issues 1 and 5. Rule for the kit: a card has a name, one meta line and one social or rating line. Freshness and source appear on Place, Ask and Trending only.
5. Hero scrims (counted per screen above). One kit fix: a `scrim="strong"` option on `ph()` for any photo carrying 3 or more lines, at 0 → 85% over 75% height, plus the horizontal variant for wide web heroes.
6. Containers that vanish (counted per screen above). The plan-share preview (dark), the web-guest rows (light), the rating cells at 390 (dark) and the explore-up list all sit on their own colour. Kit rule: a container must be one surface step away from its parent, in both themes.
7. **Minor: Selection looks different everywhere.** Filter chips fill with ink, segments use a white pill, choices use a cobalt check, tabs use cobalt text on a fill. Use cobalt for "my choice" (checks, picked chips) and ink only for filter chips. Document it in README.
8. **Minor: Four section-header styles.** `shelfHead` (Title 2), `grp-h.big` (Title 3), `placeSecH` (Headline) and `grp-h` (Footnote) appear on the same pages. Allow two: Title 2 for feed shelves, Footnote for grouped lists.
9. **Minor: Tilly's line comes in three sizes.** The avatar is 26, 28 or 36 and the text 13, 15 or 17 across It's on, Booking, Ask and tonight-new. Make one `tillyLine(text)` part in `kit.js`.
10. **Minor: Tabular numerals are used in only 3 places.** Add `font-variant-numeric: tabular-nums` to `.li .val`, `.rsrc .v`, `.statbar`, `.dxl`, `.code span`, countdowns and every KSh amount.
11. Touch targets (counted per screen above). The `btn sm` (36px), the reaction text, the dismiss ×, the sort control and the rating stars on Take are under 44pt. Give `.btn.sm` an invisible 44pt hit area (`::after` with inset -4px).
12. Android parity (counted per screen above). Android carries iOS tags and isn't night-first in dark. Treat Android as its own kit pass, not a reskin.
13. Photos. The stand-ins repeat (Saffron, Lantern and the jazz photo appear on more than ten screens). For founder demos, use each photo at most once per screen and keep Saffron for the plan only.

## Counts

- Blockers: 4 (plans segment, square-up segment, Maybe and Can't shown by name, web-home hero text)
- Majors: 28 (25 on screens and 3 cross-screen)
- Minors: 82 (78 on screens and 4 cross-screen)
