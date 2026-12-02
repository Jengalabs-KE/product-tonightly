# Premium design review 04: the night, parties and the rest

2 Dec 2026. Prototype v2, `screens-night.js` and `styles-night.css`. 12 screens, each looked at in light and dark (`shots/<id>-light.png`, `shots/<id>-dark.png`). Checked against `README.md` system rules, `kit.js`, `styles.css`, and docs/product 06, 09, 11 and 12. No prototype file was changed.

## Verdict

The base is good. Every screen has one clear filled button, the copy is honest and specific, and dark mode holds up: nothing is unreadable. The screens that copy Apple's own patterns (running late, privacy, notifications, the WhatsApp mock) already feel close to premium.

Three things stop it feeling like one Apple-grade app:

1. **The file builds its own kit.** It has 14 local components, and several already exist in `kit.js` or `styles.css`: its own step bar, field, choice tiles, radios, progress bars and star helper. Worse, it styles selected chips differently from the rest of the app (`chip.sel`, soft blue, against the kit's `chip.on`, ink fill). It also defines `.chip.sm`, `.tag.maybe` and `.tag.er`, which other screen files now rely on. Five rows inject their own avatar by string-replacing the output of `li()`.
2. **The field-heavy screens are the weakest.** Party guest uses a second field style. Party new has no cover photo, although both party pages open on one. Report puts "A person" next to a place card.
3. **Some screens repeat themselves.** The night card shows Directions three times, Parking twice and Ride home twice. On the home safe screen, the 999 row sits under the dock.

Two notes on the shared kit, not counted below: the dark-mode filled button (pale blue with dark text) looks less rich than light mode's Cobalt, and the light-mode switch green (`#1A7F46`) reads heavy next to iOS's own. Both affect every screen.

**Average score: 6.9 / 10.** Blockers 0 · major 17 · minor 52.

| Screen | Score |
| --- | --- |
| night | 7 |
| running-late | 8 |
| home-safe | 7 |
| take-voice | 7 |
| party-new | 6 |
| party-host | 7 |
| party-guest | 6 |
| submit-event | 7 |
| report | 6 |
| privacy | 7 |
| notif-settings | 7 |
| whatsapp | 8 |

---

## night: Tonight's plan (the night) · 7

The hero, the live "who's on the way" list and the two-button dock work well. Arrived, minutes away and late are easy to tell apart. The screen is dense, though, and says several things twice.

- **Major: the same action appears up to three times.** Directions is a tile, a "Getting there" row and the dock button. Parking is a tile and a row. Ride home is a tile and a whole section. Premium apps say each thing once. **Fix:** drop the three tiles. Keep the dock's Directions, then "Getting there" (parking, way in, call) and "Ride home" as lists. The "9 min · 3.1 km" fact can go in the hero's sub line.
- **Major: the booking strip runs together.** In `.n-pass`, "12 · window" and "None" sit about 5 px apart and read as "12 · window None". **Fix:** show only what matters tonight: code, table and held until. Move "Deposit: none" into the confirmation line. Or use a 2 × 2 grid with 16 px gaps. The kit should have one pass component (the `booked` pass) for both screens.
- **Minor:** the hero is 206 px including the status bar. The "Tonight" tag row sits about 16 px under the glass back and share buttons and feels squeezed. **Fix:** make the hero 240 px, or start the text block 12 px lower.
- **Minor:** five rows build their avatar with `li(...).replace('<div class="grow">', …)` and a local `stAv()`. The kit already has `withBadge()`. **Fix:** give `li()` a `lead` option (raw HTML) and use `withBadge`.
- **Minor:** `.n-eta` (bold minutes with a small caption) is a local trailing-value style. **Fix:** add a `value2` (two-line value) to `li()` in the kit.
- **Minor:** the Bolt row passes `img: ''` together with `plainIcon`. It is dead code; remove it.
- **Minor:** the ride rows use three different car icons for Bolt, Uber and Little. That reads as meaning when there is none. **Fix:** use each app's logo tile (`li({ icon, iconBg })`) or one icon for all three.

## running-late: Running late (sheet) · 8

The best screen in the file. It asks one question with big tiles, says what happens next ("You arrive about 8:20pm"), shows the exact message and has one strong button. Light and dark are both clean.

- **Major (kit): the choice tiles are local.** `.n-opts`/`.n-opt` (64 px) and the guest RSVP's `.n-rsvp` (48 px, coloured) are two choice-tile components in one file, with different heights and selected states. **Fix:** add one kit `choiceTiles()` with one height (56), one selected state (2 px Cobalt ring on `--primary-soft`) and an optional colour per option for RSVP.
- **Minor:** in the "Other" tile, the label is 17 px and the caption reads "time", while the others show a number and "min". **Fix:** use a clock icon in place of the number, with the caption "Other".
- **Minor:** "Your crew (4)" shows a stack of 2 faces in a 44 px slot. **Fix:** show 3 faces and "+1", or use the kit's `avStack` with `max`.
- **Minor:** `.n-quote` (left Cobalt rule) is a third way to show "what the venue reads". `booking` uses a row with "Preview". **Fix:** pick one quoted-message component in the kit and use it in both places.
- **Minor:** "hold table 12 till 8:25pm" wraps to two lines next to the switch. **Fix:** "Hold the table till 8:25pm".

## home-safe: Home safe check · 7

A calm, clear moment: an icon disc, one question, the crew's status, one big button and a plain "Not yet". Dark mode, with its warm glow, is lovely. Light mode is flat.

- **Major: "Call 999" is hidden.** On a safety screen, "Need help now? Call 999" and "Share my trip" sit under the dock at the default scroll (only a faded edge shows). **Fix:** put a small red "Call 999" plain button under the subtitle, or use a `phone` glass button in the nav. Keep Share my trip in the list. Docs/product 12 L5 is V1, but if it is on the screen it must be visible.
- **Minor:** in light mode, the close and "…" glass buttons are white on a white page and nearly invisible. **Fix:** on `plain` screens, use `--fill` for `.gb`, as sheets already do.
- **Minor:** the grouped list is grey on white, the reverse of every other grouped screen (white cells on grey). **Fix:** drop `cls: 'plain'`, or set the page to `--bg`.
- **Minor:** the "You · Waiting for your tap · Not yet" row repeats what the button already asks. **Fix:** remove it, and say "4 of 5 home" in the header.
- **Minor:** "I'm home safe" goes to `take-voice`. Going straight from a safety check to a review prompt feels pushy. **Fix:** go to a short "Thanks, the crew knows" confirmation. Offer the Take the next morning.
- **Minor:** the light-mode `ambient` glow is invisible, so light mode has no warmth. **Fix:** a 6 to 8% tint of the photo glow in light mode as well, or accept the difference on purpose.

## take-voice: Take with a voice draft · 7

The voice-to-draft idea is shown well: the raw Sheng note, Tilly's tidy draft, Edit and suggested tags. The page is busy, though, and it disagrees with the other Take screen.

- **Major: two review composers that disagree.** `take` (screens-rest) uses five 40 px stars and the title "Your take". `take-voice` uses a 1 to 5 slider and "Your Take". Docs/product 06 says the overall score is a slider with half steps, so the slider is right. **Fix:** use one composer with one rating control (the slider, as a kit part), one title ("Your Take") and one header row. Voice is a section inside it, not a separate screen design.
- **Major: the copy disagrees with the trust spec.** It says "Verified visit … counts double in scores". Docs/product 06 says a Plansy booking is V2, labelled "Booked with Plansy" and weighted 3×. **Fix:** label it "Booked with Plansy" and write "Your Take counts more because you booked with Plansy". Don't promise a multiplier.
- **Minor:** the waveform is fully Cobalt while it says "0:38 of 60s", and the big Cobalt mic button reads as "record" rather than "play". **Fix:** use the kit's play glass button (as `take` does) with the played part in Cobalt and the rest muted. Or show "Re-record" as a plain button.
- **Minor:** the place row starts about 30 px under the nav, and the "Verified visit" tag squeezes the name. **Fix:** 16 px more top space. Move the tag under the place name.
- **Minor:** selected tags use local `chip.sel` (soft blue with a tick). Explore uses `chip.on` (ink). **Fix:** one selected-chip style in the kit (see the drift list).
- **Minor:** "Food, service, vibe, value" is a single collapsed row with a caret-down. Nothing else in the app expands in place. **Fix:** show the four as compact rows with small sliders, or as a chevron row that pushes to them.
- **Minor:** the local helper `stars()` is never used and duplicates the kit's `starRow()`. Delete it.

## party-new: Host a party · 6

The form follows Settings: grouped rows, values on the right and chevrons. It is tidy but generic. It misses the one thing that makes a party page feel premium: the cover image.

- **Major: there is no cover photo.** Both the host page and the guest invite open on a big photo. The create form never asks for one. **Fix:** start the form with a 16:9 cover tile ("Add a cover", with three suggested covers per party type), as in Partiful, Luma or Apple Invites. Then the type chips, then the details.
- **Major: the field-heavy form has no clear structure.** "What kind?" is a free-floating label with 16 px indent (group heads use 32 px and `--t-footnote`). The first group has no header. The segmented control floats with no label. Leading icons appear in one group but not the others. **Fix:** use kit group headers for every block ("Type", "Details", "Where", "Who can come", "Options"). Put the venue/address switch inside the "Where" group as its first row. Use leading icons in all groups or in none.
- **Minor:** "Name" shows its value in `--text` while every other value is muted. It looks like a typed value, but it is not a field. **Fix:** make Name an inline text field (left-aligned value with a placeholder), as iOS forms do. Keep picker values muted on the right.
- **Minor:** "Who can see it" has a two-line sub and a value and a chevron: too much for one row. **Fix:** sub "Invite only: people with the link". Move the public-checks note into the picker it opens.
- **Minor:** "Plus-ones · 1 each · you approve every guest" mixes two settings on one switch. Docs/product 09 lists guest approval, max guests and the hidden guest of honour as options. **Fix:** split into "Plus-ones" (stepper) and "Approve each guest" (switch). Add "Keep it a surprise from…" as a row if it is MVP.
- **Minor:** chips carry icons here and not elsewhere, and use `chip.sel`. **Fix:** use the kit chip and one selected style. Icons are fine, but the kit should define them.

## party-host: Party page (host) · 7

Strong content: the counts, the "2 asking to come" queue, chip-in progress with the latest M-Pesa payment, private answers and the guest list. The top half is crowded.

- **Major: the top three blocks compete.** Four stat tiles with four colours (green, purple, ink, grey), then a requests row, then a chip-in card. That is three card styles in 300 px, and the eye has no anchor. **Fix:** replace the stat tiles with one line under the hero ("18 going · 5 maybe · 3 can't · 6 no reply") using the kit's `ringAv` faces or a single segmented bar. Make "2 asking to come" the first grouped row with a Cobalt badge.
- **Minor:** the "You're hosting" tag row sits about 12 px under the glass buttons, the same squeeze as the night hero. **Fix:** a taller hero (240 px), or put the tag above the title only.
- **Minor:** the hero meta "Invite only · 🔒 private address" plus the sub line "… · Kileleshwa" says where twice. **Fix:** keep one line: "Sat 13 Dec · 7pm till late · Kileleshwa (private)".
- **Minor:** the chip-in card's inline `background:var(--surface)` overrides `.n-card` theming. The card is a fourth local card style. **Fix:** use a kit `card()` (surface, `--radius-lg`, 16 px padding) everywhere `.n-card`, `.n-pass` and `.n-stats` are used now.
- **Minor:** "Nudge" is plain Cobalt text in a row where the other rows end in tags. **Fix:** use `btn('Nudge', { kind: 'tinted sm', full: false })`, matching "Review" above.
- **Minor:** the M-Pesa reference `SLC4K7P2QX` in mono on the summary card is ops detail. **Fix:** move it into the chip-in detail screen.

## party-guest: Party invite (guest, phone browser) · 6

A good shape: hero, three facts, RSVP, questions, send. The form is where it breaks from the kit.

- **Major (kit): a second field style.** `.n-field` (stacked caption label, value under it, 8/14 padding, no fixed height) is not the kit's `.field` (52 px, single line, used in `phone`). The same app now has two input looks. **Fix:** add one kit text field with an optional floating label at 56 px. Use it here, in `phone` and in `booking`.
- **Major: the phone field is masked and has no country code.** The guest's own number shows as "07•• ••• 214", like a password. It also differs from the onboarding phone field ("+254" picker plus number). **Fix:** reuse the onboarding phone field, unmasked. Put the reason under it ("We text a code so only invited guests see the address").
- **Minor:** the copy disagrees with the plan guest link. The README promises "No phone, no code, no account" for plan guests. Here guests need a phone and a code (correct under docs/product 09). Guests meet both. **Fix:** keep the code, but say why once, and make the note read "No app, no account". Already close.
- **Minor:** the location line wraps: "Kileleshwa, Nairobi · 🔒 exact address once Amani accepts you" breaks in the middle of the lock phrase. **Fix:** put the lock note on its own muted line under the place.
- **Minor:** the RSVP tiles use three colours (green, Jacaranda, ink) and are local `.n-rsvp`. **Fix:** use the kit choice tiles (see running-late). Colour only the selected tile.
- **Minor:** there is a 50 px empty band between the last field and the dock, then a hairline over the Safari bar. **Fix:** let the dock's fade sit directly on the content, and drop the extra `bottom:86px` gap.
- **Minor:** "Are you coming?" (`hl`) sits 14 px under the facts and has no group-head rhythm. **Fix:** 24 px above it, or make it a `grp-h big`.

## submit-event: Forwarded poster, check what we read · 7

A smart, honest flow: a poster thumbnail, a progress bar and each read field with a confidence tag. The hierarchy points the wrong way.

- **Major: the two lines that need the user are buried.** Price ("Check") and Age ("Not sure") are rows 4 and 5 of 6, among four green "Sure" tags. Each row also says its confidence twice ("98% sure" plus "Sure"). **Fix:** put the rows that need checking first under "Please check", and the rest under "Looks right" with no tag (or a small tick). Drop the percentages. They are model jargon.
- **Major (kit): a second step bar.** `.n-steps` re-creates the kit's `planSteps()`/`.steps`, with different dot sizes (18 against 20), a different "now" style (ring against filled with halo) and a two-line label. **Fix:** use `planSteps()`, and add an optional second caption line to it in the kit.
- **Minor:** "Tap a line to edit" but the rows have no chevron or edit affordance. **Fix:** add `chev: true`, or a pencil, to each row.
- **Minor:** two titles: the nav says "Add an event", the body "Here's what we read". **Fix:** keep the nav title. Make the body heading the sub-copy only.
- **Minor:** `.tag.er` is defined in `styles-night.css` but used as a kit tag. **Fix:** move it to `styles.css` next to `.tag.ok/.wn`.
- **Minor:** the "I'm the organiser" switch sits under the dock at first view. **Fix:** fine to scroll, but add 24 px under the last group so it never sits under the fade at full scroll.

## report: Report a problem · 6

A clean iOS sheet with a clear reason list and a contextual follow-up ("What are the right hours?"). The logic of the top half is off.

- **Major: the subject and the segmented control contradict each other.** A Saffron Yard place card sits above "The place · A Take · A person". "A person" makes no sense under a place card. Docs/product 11 #47 covers place, review, user and event as separate entry points. **Fix:** remove the segmented control. The entry point sets the subject (the place card), and Take or person reports open from the Take or the profile with their own card.
- **Major: the safety concern is buried.** "Safety concern" sits fifth among routine data fixes, with the same weight. **Fix:** move it to the top, or into its own group below the list, with a shield icon. Its follow-up should offer "In danger now? Call 999" first.
- **Minor (kit): radio circles instead of iOS checkmarks.** Grouped single-choice lists on iOS use a trailing Cobalt checkmark. `.n-radio` is a local Android-style control, and in dark mode the empty ring (`--fill-2`) is faint. **Fix:** add `check: true` to `li()` and use it for single-choice lists.
- **Minor:** "Now says 11pm · checked 9 days ago" wraps next to the value. "Now says" is unclear. **Fix:** "Listed: closes 11pm".
- **Minor:** "Add a photo of the sign" is under the dock at first view. **Fix:** fine to scroll. Make sure the sheet scrolls with extra bottom space.
- **Minor:** the sheet opens at `top:64px`, leaving a 30 px photo sliver under the status bar. **Fix:** the large detent should leave the standard iOS gap (the behind screen scaled, about 10 px of it showing), the same as `take` and `booking`.

## privacy: Privacy and your data · 7

A proper Settings page with clear sections, honest footers, the DPA rights and the ODPC mention. It reads more like a compliance log than a consumer app.

- **Major: internal consent codes are shown to users.** "C-LOC v1", "C-LIVE v1", "C-WAC v1" and others appear in every consent row. They mean nothing to a guest and make the page look like an admin tool. **Fix:** show "On since 28 Nov". Put the code and version on the detail screen ("The words you agreed to"), which docs/product 12 needs anyway.
- **Minor:** the first group has leading icons, the consents group (8 rows) has none, and the data group has them again. **Fix:** give the consents icons too (`ico-rows`), or remove them all. The consents list is long enough to need scannable icons.
- **Minor:** eight switches in one group is a wall. **Fix:** split it into "Location" (2), "Messages" (WhatsApp ×2), "Personalisation" (ideas, news). Each gets a short footer.
- **Minor:** "Delete my account" shows a two-line sub in red-titled danger style with a chevron. That is fine, but the sub "Takes can stay as 'former user'" belongs in the delete flow. **Fix:** sub "All gone within 14 days".
- **Minor:** "Correct my data" has no sub while its neighbours do. Not wrong, but uneven. **Fix:** add "Name, phone, birthday", or drop the subs on all three.

## notif-settings: Notifications (caps and quiet hours) · 7

The weekly-cap card at the top is a good, premium touch: it explains the limit at a glance. The rest is a clean Settings list with a few crowded rows.

- **Major: the quiet hours row is crowded.** It holds a title, a sub, a value ("11pm – 8am") and a switch, under a group head with the same name. **Fix:** do it the iOS Focus way: a "Quiet hours" switch row, then "From 11pm" and "To 8am" rows shown only when it is on. Drop the duplicate group head, or rename it "Quiet time".
- **Minor (kit):** `.n-week` (five segments) is a local progress bar. The kit has `barProgress()`. **Fix:** add a `segments` option to `barProgress()`, or keep the five-segment look as a kit part. It is a nice touch worth sharing.
- **Minor:** the copy disagrees with itself. The card says ideas and alerts are capped at 5 a week, "Deals and offers" share that limit, but the footer says deals are "At most 2 a week". **Fix:** say it once: "Deals: at most 2 of your 5 a week".
- **Minor:** "Deals and offers" is an off switch that can't turn on ("Needs your yes to news and offers first"). **Fix:** show it dimmed, with a "Turn on news and offers" link to the consent in Privacy.
- **Minor:** the order buries the important groups. "Your plans" (bookings, home safe) sits below ideas and quiet hours. **Fix:** put "Your plans" first, then "Friends", then the capped "Ideas and alerts" with the cap card, then quiet hours, then where they arrive.

## whatsapp: Tilly on WhatsApp (1:1 chat) · 8

A convincing WhatsApp mock in both themes, with reply buttons, a link card and ticks. It shows clearly how little a user must type. Its own colours are allowed here (the file comment says so).

- **Minor:** the first "Mon 1 Dec" day pill is clipped by the header (its top edge is cut). **Fix:** add 8 px top padding to `.wa-body`, or start with the system notice.
- **Minor:** the sender line "Tilly · Plansy's assistant (AI)" in Jacaranda does not exist in WhatsApp 1:1 chats. It makes the mock look fake. **Fix:** move the AI disclosure into the first message ("Hi Amani, I'm Tilly, Plansy's AI assistant…") or into the system notice.
- **Minor:** the dark-mode system notice uses gold text (`#FFD279`) on `#182229`. That is WhatsApp's real look and readable, so no change is needed. It is noted only because it is the one gold on the board.

---

## Kit drift list (local class or helper → shared component)

| Local in screens-night / styles-night | Use or add in the kit | Notes |
| --- | --- | --- |
| `chip.sel` (soft Cobalt, tick) | `chip.on` | **Pick one selected chip for the app.** Explore and Ask use `chip.on` (ink); this file uses `chip.sel`. |
| `.chip.sm`, `.chip.add` | move to `styles.css` | `screens-discover.js` already uses `chip sm`, so it depends on this file's CSS. |
| `.tag.maybe`, `.tag.er`, `.tag i` | move to `styles.css` beside `.tag.ok/.wn/.tilly` | `.tag.tilly` and `.tag.maybe` are the same colours: keep one. |
| `.n-field` (stacked label) | kit `.field` + optional floating label, 56 px | One input look for guest, phone, booking, party new. |
| `.n-steps` | `planSteps()` / `.steps` | Add an optional second caption line to the kit version. |
| `.n-opts`/`.n-opt`, `.n-rsvp` | new kit `choiceTiles()` | One height, one selected state. |
| `.n-radio`, `radio()` | `li({ check: true })` trailing checkmark | iOS single-choice pattern. |
| `.n-week`, `.n-bar` | `barProgress()` (+ `segments` option) | `.n-bar` is `.bar` at 8 px in green. |
| `stAv()` + `li().replace(...)` hack | `withBadge()` + a new `li({ lead })` option | Used 10 times in night and home-safe. |
| `stars()` (unused) | `starRow()` | Delete. |
| `.n-eta` | `li({ value, value2 })` two-line trailing value | Also wanted on Activity. |
| `.n-card`, `.n-pass`, `.n-stats`, `.n-tiles`, `.n-tile` | one kit `card()` (surface, `--radius-lg`, 16 padding, dark = `--surface-2`) and the `booked` pass | Four card fills now differ in dark mode (`--surface` against `--surface-2`). |
| `.n-quote` | one kit "message preview" | Also needed by `booking` ("What the venue reads"). |
| `.n-disc` | kit hero icon disc | Same idea as the It's on and booked ticks. |
| `.n-slider`, `.n-scale`, `.n-mic`, `.n-draft`, `.n-trans` | kit rating slider and voice-note block | Must replace the stars in `take`, so both composers match. |
| `.n-ph .add` | kit "add photo" tile | Same as photo pickers elsewhere. |
| `nbar()` | `sbar(onPhoto, time)` | Add a time argument to the kit status bar. |
| `nBehind()` | `sheetBehind()` (screens-rest) | Two "screen behind a sheet" helpers. Move one to the kit. |
| 73 inline `style="…"` attributes | spacing utilities (`mt-12`, `mt-16`, `mt-24`) | Most are margin-top values of 4, 6, 8, 10, 12, 14 and 16. Settle on a 4/8/12/16/24 scale. |
