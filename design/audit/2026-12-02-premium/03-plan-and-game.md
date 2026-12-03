# Premium review 03: the group plan and the play screens

2 Dec 2026. A screen-by-screen design review of `design/prototype-v2/` for the full group plan (`screens-plan.js` and `styles-plan.css`) and play and rewards (`screens-game.js` and `styles-game.css`). I checked every screen in light and dark (`shots/<id>-light.png`, `shots/<id>-dark.png`), compared each one with the kit (`kit.js`, `styles.css`, `tokens.css`, the README rules) and the spec (`docs/product/04`, `11`, DECISIONS #4, #17, #38, #43, `MOTION-AND-PLAY.md`). No prototype file was changed.

## Verdict

The bones are good. The flows are complete and the copy is honest. Dark mode holds up everywhere: no contrast failures and no broken surfaces. Stamp earned and Re-plan already feel premium.

Three things keep these screens from feeling like Airbnb or Apple Fitness:

1. **Two kits are in use.** Both files build their own version of parts the kit already has: steps, avatar rings, stars, badges, stamps, the countdown and the composer. The same plan flow shows two different step bars (`plan-home` uses the kit's `planSteps`; `availability`, `suggest`, `vote-list` and `booking-tracker` use `plSteps`). I count **17 different card surfaces**, each with its own padding, radius and fill.
2. **Some screens break the product's own rules.** Vote list and Deciding show Maybe by name, but `04` (GD-10) says counts only. The crew board ranks Brian last and shows down-arrows, but MOTION-AND-PLAY's "No shame" guardrail forbids both. Deciding has confetti, which the "twice only" rule forbids. Suggest allows 3 suggestions each; `04` allows 1.
3. **The play screens are too dense.** Many cards carry 6 to 9 signals each (photo, corner icon, title, count, sub, bar, reward, faces, joined count). Jacaranda shows up as a decoration colour for drops, rewards and the snowflake. Premium play (Apple Fitness, Strava, Duolingo at its best) has one big number, one ring or bar, and one line. Rewards feel valuable because they are scarce on screen.

**Average score: 6.3 / 10** (18 screens).

| Screen | Score |
| --- | --- |
| invite | 7 |
| availability | 6 |
| private-needs | 7 |
| suggest | 6 |
| vote-list | 5 |
| deciding | 5 |
| booking-tracker | 7 |
| re-plan | 8 |
| crews | 6 |
| plan-chat | 7 |
| streak | 7 |
| stamp-earned | 8 |
| challenges | 6 |
| crew-board | 4 |
| drop | 6 |
| reactions | 7 |
| feed-live | 5 |
| level | 7 |

Severity counts: **blocker 2 · major 37 · minor 59** (98 findings).

---

## The group plan (`screens-plan.js`)

### invite: 7/10
Clear: one filled button ("Send 4 invites"), good honesty lines, and a nice row of people already added.

- **Major.** The remove "x" on each added face is 18 px and sits 14 px from the next one, far below 44 pt. *Fix:* use a 44 pt hit area around a 22 px badge, or turn on edit mode with a long press, as Messages does.
- **Major.** Five kinds of row in one scroll: added faces, search, two tiles, a consent card, and grouped lists. The contacts card is built by hand with an inline-styled 34 px icon tile. *Fix:* put WhatsApp, Plan code and Add from contacts as three `li` rows with `icon` in one `grp` under "Other ways to invite". Keep the faces strip and the search.
- **Minor.** "Skip" in the nav bar is a raw `span.bd.pt` with no 44 pt target. *Fix:* use `gb(..., {pill})`, or `btn` with `plain sm`.
- **Minor.** The crew rows inject `avStack` with `.replace('<div class="grow">', …)`, and the group header margin is changed with `.replace('grp-h"', …)`. Both are fragile. *Fix:* add a `lead` option to `li()` and a `style` option to `grp()`.
- **Minor.** "Added · 5 with you" says five, but the strip shows you plus four. *Fix:* "You and 4 others".
- **Minor.** The `.org` label "Organiser" is 10 px. *Fix:* use caption 12 px, or drop it, since "You" is enough.

### availability: 6/10
The answer cards and slider are lovely, but the screen contradicts itself.

- **Major.** The numbers don't agree. The card says "3 of 5 answered", but it shows 4 answers (Amani, Wanjiru, Kamau, 1 Can't). Tilly says "8:00pm suits 4 of 5 so far" when only 2 people said 8pm. *Fix:* "4 of 5 answered" and "8:00pm suits 3 so far".
- **Major.** Whose phone is this? The app user is Amani (Me tab, `meBtn`). The card says "Amani asked", Amani has already answered "8:00pm", and the screen still asks "Can you make it?" with "different time" chosen. *Fix:* tell the story from Wanjiru's phone ("Amani asked"), and show "You" in the answers strip for the person viewing.
- **Major.** It uses `plSteps`, the local step bar with numbered dots. `plan-home` uses the kit's `planSteps`, a smaller bar with ticks, so two step indicators appear inside one flow. *Fix:* use one kit component everywhere. Also question whether the 5-step bar belongs on friend screens at all: Simple mode never shows a pipeline. The bar could appear on organiser screens only.
- **Minor.** The "Can't" bubble with "no names" under it is a home-made `pl-count`. *Fix:* use the kit's `.avs .more` style ("+1") with the caption "Can't".
- **Minor.** The "Can't make it" card's second line is hidden under the dock fade in both themes. *Fix:* shorten it to "Your reason stays private", or tighten the spacing so the three choices clear the dock.
- **Minor.** The `.pl-who .s` status labels are 11 px. *Fix:* caption 12 px.

### private-needs: 7/10
The calmest screen in the set. The lock banner, chips and profile rows read well.

- **Minor.** "+ Add" wraps onto its own line under "Not tonight". *Fix:* keep it inline as the last chip (shorten to "Add") or move it to a row.
- **Minor.** The budget chips are cut at the right edge ("KSh 3,0") with nothing to suggest they scroll. *Fix:* use a 5-segment `.seg`, or make the last visible chip clearly peek (half a chip) so it reads as scroll.
- **Minor.** The selected chip is near-black (`.chip.on`), while the same kind of choice elsewhere in the flow (radios, the slider) is Cobalt. `.chip.on.pl-cap` exists but is never used. *Fix:* pick one selected style for a single choice. I'd use the kit's `.chip.on`, and delete the dead `pl-cap`.
- **Minor.** The allergy footer uses `<span class="pt">Edit in Me</span>` as a link with no target. *Fix:* use a chevron row "Edit allergies and diet".

### suggest: 6/10
Rich, but the Lantern House card is the busiest object in the flow.

- **Major.** The suggestion limit contradicts the spec. The screen says "2 of 3 suggestions left" and "Each person can add 3". `04` cut the open vote to one suggestion per person. *Fix:* "You can suggest 1 place", and drop the 3-dot counter.
- **Major.** The top card holds about 12 signals: a glass tag, the name, a Verified seal, meta, price, two ratings, a Claimed badge, a "Why it fits" panel with 3 lines, and 5 travel chips. The travel chips touch the card's right edge. *Fix:* keep the photo, name, one meta line, one rating with its source, and one Tilly line ("Fits all 5 diets and budgets, 9 to 22 min"). Put the travel chips and seals behind a tap.
- **Major.** There are two ways to add a place: the "+" on each card and the filled "Suggest Lantern House" button. Which card the button acts on is not clear. *Fix:* make each card selectable (the kit radio/check), with the dock reading "Suggest 1 place". Or drop the dock and keep the plus.
- **Minor.** Stars here are orange (`--warning`, `plStars`). The kit's `srcRating` and `starRow` use `--primary-text`. *Fix:* use `srcRating`.
- **Minor.** "Halal options · fits 5 of 5 diets" doesn't match the story (the user's needs are a peanut allergy and no pork). *Fix:* "No pork and nut-safe options · fits 5 of 5".
- **Minor.** The "2 at most" Tilly tag beside the section title is noise. *Fix:* remove it.

### vote-list: 5/10
The vote cards are clear and the tally bar is a good idea, but the screen breaks the privacy rule.

- **Blocker.** Maybe is shown by name: "Achieng maybe" on the card, Amani "maybe" on Lantern, and a purple Maybe ring on Achieng's face in the header. `04` (GD-10, decision 38) says **In by name; Maybe, Pass and Can't as counts**. The file's own header comment says "Maybe shows names", so the rule was copied wrong. *Fix:* the voter line shows In names only, plus "1 maybe · 0 pass". Header rings show In (green) and Waiting (dashed) only.
- **Major.** There is no "Can't" with a private reason, which `11` #27 requires on the vote list. *Fix:* add a plain button or row under the cards: "I can't make it", which opens a private-reason sheet.
- **Major.** The In, Maybe and Pass pills are 40 px tall, and the second card's pills sit under the dock fade at first view. *Fix:* make them 44 px, and cut the vertical rhythm (privacy note to 1 line, smaller header card) so the first card's buttons and the second card's title show above the dock.
- **Minor.** The "Leading" tag (trophy), the green outline and the rank badge "1" all say the same thing. *Fix:* keep the rank badge and the outline, drop the tag (cards keep one tag at most).
- **Minor.** The nav bar's `cards` icon (switch to swipe) is unclear. *Fix:* use a labelled glass pill "Swipe" or a segmented "List / Cards".
- **Minor.** The note "Votes save on tap" is buried in a 3-line muted paragraph. *Fix:* one line: "Small plans aren't anonymous: your crew sees who's In."

### deciding: 5/10
The idea is right. The execution is cluttered, and it spoils its own reveal.

- **Major.** Confetti here breaks MOTION-AND-PLAY ("Confetti twice only: Everyone's in and a new Stamp"). Also, `pl-stage` cards and confetti loop forever, while `04` says the moment lasts "under 2 seconds". *Fix:* no confetti. One 1.2 to 1.8 s shuffle that ends on the winner, then go to It's on.
- **Major.** The winner is already shown (green ring, "3 in · 1 maybe") under "Counting 4 votes… Drumroll", so there is no suspense. *Fix:* show the 3 cards face-on with names and no counts while counting. Only the final frame lifts the winner.
- **Major.** Wrong rule and wrong time in the copy: "About 3 seconds. A tie goes to the place with more In votes." In `04` the most In wins, and a tie goes to the fewest Pass, then the most Maybe. *Fix:* drop the footnote and give the "why" line on It's on, as `04` says.
- **Major.** The floating faces with caps labels (IN, MAYBE, NO VOTE) overlap the card edges. Brian's face is cut by the bottom of the middle card. Achieng's MAYBE again names a Maybe. *Fix:* remove the orbs. Show one row of faces under the cards (In only), or none.
- **Minor.** The `pl-checks` list ("Votes counted, Diets checked, Time set, Checking a table") is a second progress list under an animation. *Fix:* keep one line under the cards: "Checking a table for 5 at Saffron Yard…".
- **Minor.** The display line "Drumroll, please." is `t1`, the system font. The brand moments use Figtree. *Fix:* fine as is if this moment stays secondary. Otherwise use `.dsp` to match "It's on."

### booking-tracker: 7/10
The Sent, Seen and Confirmed timeline is excellent and honest. The fallback actions are well judged.

- **Major.** Step 5 "Booked" is shown as current while the venue hasn't confirmed, so the label says Booked and the page says waiting. *Fix:* rename the step "Book", or show step 4 done with step 5 pending (outlined) until it is confirmed.
- **Minor.** The progress bar under "Saffron Yard has seen it" (73%) has no meaning the user can read (time against usual reply time?). *Fix:* remove it, or label it "11 of about 15 min".
- **Minor.** The `pl-live` "Waiting for a reply" dot is a local copy of `.tag.live`. *Fix:* use `tag('Waiting for a reply','live')`.
- **Minor.** "Claimed" tag, "Number checked by our team" seal and the step bar: three trust markers in one header. *Fix:* keep the seal line, drop the Claimed tag here.
- **Minor.** "What Tilly asked for" sits under the dock fade at first view. That's acceptable, but "Note to venue: 1 severe nut allergy" is the most reassuring row. *Fix:* put it first.

### re-plan: 8/10
The best plan screen. One question, three clear choices, the filled button names the choice, honest copy.

- **Minor.** The 28 px round crop of the venue photo used as its "avatar" looks smudged. *Fix:* use a 28 px `r-md` square thumbnail (the kit `thumb` shape) or the WhatsApp contact style.
- **Minor.** "Quick re-vote, 10 min": the spec calls it "Quick re-pick". *Fix:* use the spec's words.
- **Minor.** The "Quickest" tag inside an already-selected card says nothing new. *Fix:* drop it, or move it to the unselected card the user is weighing.
- **Minor.** The third card's sub-copy is 3 lines plus faces. *Fix:* "Crew picks between the two. Closes 6:55pm."

### crews: 6/10
Warm and personal, but one card holds a whole page.

- **Major.** The crew card stacks faces, a filled "+ Plan" button, the title, meta, 3 stat tiles, Favourites, and Try next with 3 rows, about 560 px of nested content in one surface. Past plans and other crews fall below the tab bar. *Fix:* split it. The crew header (faces, name, meta, stats as one `.statbar` line "14 plans · 11 booked · 4.4★"), then Favourites as a `pcard` shelf, then Try next and Past plans as `grp`s. Move "+ Plan" to the nav "+" (already there) so the screen has no competing filled button.
- **Minor.** The stats star is orange (`IF('star','wn')`). *Fix:* kit star colour.
- **Minor.** "the crew's memory" next to "Try next" reads like an internal feature name. *Fix:* drop it, or use "from your saves".
- **Minor.** `pl-fav` and `pl-try` repeat `pcard` and `li img`. *Fix:* use the kit.

### plan-chat: 7/10
It reads like iMessage, with good Tilly cards and a well-made poll.

- **Major.** The pinned bar's "Vote" button is 30 px tall and the reply chips are 30 px (an inline `height:30px` override). Both are under 44 pt. *Fix:* use `btn sm` (36 px with a 44 pt hit area) and a kit `.chip.sm` variant.
- **Major.** The chat header, pinned bar and composer are all custom (`pl-chathead`, `pl-pin`, `pl-compose`), and `gm-compose` in the game file is a second, different composer. *Fix:* one kit composer (`compose()`), and a `nav` variant with avatars and a subtitle.
- **Minor.** The pinned bar packs a thumbnail, 2 lines of text, an amber clock pill and a button. *Fix:* drop the clock pill, since "Picks close Fri 6pm" is already there.
- **Minor.** System pills come in 3 colours (grey, green, amber). *Fix:* grey for all; colour only the icon.

---

## Play and rewards (`screens-game.js`)

### streak: 7/10
The hero is strong: a big "3", the flame, the week dots. The rest of the page explains too much.

- **Major.** The tip card's progress says "Planned · picked · booked · went" (4 stages), but the count reads "2 of 3" and the bar is at 66%. *Fix:* 4 stages, "2 of 4", or drop the stages and keep "Booked counts it".
- **Major.** The "What keeps the streak" icons use Jacaranda for the snowflake (README: Jacaranda only for Tilly and Maybe), and a rainbow of tiles (Cobalt, green, purple). *Fix:* plain icons (`plainIcon`) in one colour, or neutral tiles.
- **Minor.** The 9 week labels are 10 px ("10 Oct"…). *Fix:* show 6 weeks at caption 12 px, or show month initials only.
- **Minor.** No large title, so the page starts mid-air on a card. *Fix:* add `largeTitle("Amani's crew")` with the streak hero under it, like Apple Fitness's Trends.
- **Minor.** The `.gm-flame-n` style is never used (dead CSS).

### stamp-earned: 8/10
The most premium screen in the set. The shine, the ring, the three places as proof, and the next goal.

- **Minor.** Confetti sits over the X and Share buttons and the "New Stamp" chips. *Fix:* clip the confetti to the area behind the Stamp (top 120 to 320 px) and keep it under the nav.
- **Minor.** The second list row uses an avatar stack as its *title*, with the sentence as its sub. *Fix:* make it a `li` with the faces as the lead and "Kamau and Zara have it too" as the title.
- **Minor.** "+120 XP" beside "New Stamp" is two chips for one moment. *Fix:* keep the XP chip, and let the Stamp say "new".
- **Minor.** `gm-stamp` duplicates the kit's `.stamp` (same dotted inner ring). *Fix:* add `size` and `shine` options to the kit stamp and delete `gm-stamp`.

### challenges: 6/10
The hero photo card is good. The list is noisy.

- **Major.** Each challenge row has 9 elements: photo, corner icon, title, "2 of 3", sub, bar, reward (in Jacaranda), faces and "3,210 joined". *Fix:* photo (or a ring), title, one sub ("2 of 3 · Explorer flair"), and the bar. Move "joined" to the detail.
- **Major.** The reward text is Jacaranda (`.gm-reward` uses `--accent-text`), which breaks the colour rule. *Fix:* `--text-2` with the icon in Cobalt.
- **Major.** The hero says progress twice ("1 of 3 done" and a "1/3" ring). The sub text runs under the ring, and the 2-line join and reward line is small text on a photo. *Fix:* the ring and title only, then one line ("Wanjiru, Kamau and 4,812 joined").
- **Minor.** The "5/12" ring in the large title has no label. *Fix:* "5 of 12 done this year" as the subtitle, or remove the ring.
- **Minor.** The `.gm-ch-ic` corner badge on each photo repeats the photo's meaning. *Fix:* remove it.

### crew-board: 4/10
The weakest screen. It breaks the guardrail and looks unfinished.

- **Blocker.** It ranks all 5 friends, with Brian last at 180, and shows down-arrows (Kamau ▼1, Achieng ▼1) to the whole crew. MOTION-AND-PLAY says: "No shame … no 'Brian is last' … nobody is told they dropped a rank." *Fix:* show the top 3 on the podium, then everyone else as "Also out this month" with no rank or XP. Show arrows only on your own row, and only up.
- **Major.** The podium blocks are blank grey slabs with no numbers, floating 40 px below the names, and in light mode they are white on paper. That looks cheap. *Fix:* drop the blocks. Use three faces with rank rings (gold, Cobalt, neutral) on a single surface, the way Apple Fitness shows competitions, or remove the podium, since the list already shows the top 3.
- **Major.** The top 3 appear twice (podium, then list rows 1 to 3). *Fix:* the list starts at rank 4, or keep the list only.
- **Minor.** Wanjiru's row says "5-week streak", while streaks elsewhere are counted in Fridays. *Fix:* "5 Fridays".
- **Minor.** The filter chips are cut off at the right ("New pl…"). *Fix:* shorten the labels or use the segmented control.
- **Minor.** The "You" row's primary-soft highlight runs edge to edge while its separators are inset. *Fix:* fill only the cell, or use a Cobalt rank number with no fill.

### drop: 6/10
The idea is good (one surprise a day). The surface is busy, and the peel corner looks like a glitch.

- **Major.** The `.peel` corner is a Cobalt triangle with a `--bg` fold. In dark mode the fold paints a dark square that doesn't match the ambient photo glow, and in light mode it reads as a sticker over the photo. *Fix:* remove the peel. Show "unwrapped" with motion (#7 flip), not a static corner.
- **Major.** The dock has 3 buttons: filled "Add to a plan" plus two tinted buttons side by side. *Fix:* filled "Add to a plan", plain "Send to crew". "Not for me" goes in the `…` menu, which already exists in the nav bar.
- **Major.** The "6 days" drop streak box and the drop-in card use Jacaranda. *Fix:* use Cobalt or neutral. Jacaranda is for Tilly and Maybe.
- **Minor.** The 3 badges (Hours checked, No booking, Counts for challenge) come in 3 colours. *Fix:* one `freshLine` ("Hours checked today · no booking needed"), plus the challenge as one plain line.
- **Minor.** The "Next drop" row has a ring at 2% (it reads as a stray dot) plus a wrapped-gift tile: two gift icons. *Fix:* keep the countdown text and the small wrapped tile, and drop the ring.
- **Minor.** "Your last drops" starts below the dock at first view. That's acceptable, but the 10 px `days` label in `.gm-dstreak` is too small.

### reactions: 7/10
A good Take page. The frozen burst is the problem.

- **Major.** In the shot (and at rest), the burst particles and "+1" stay drawn. They spill into the left gutter and touch the tag chips above. Static, they look like debris. *Fix:* `.shoot` and the resting state should hide `.pts` and `.plus`. Show the burst only in motion.
- **Minor.** Three trust markers in the header: a seal on the avatar, "Trusted Taster" and a Visited badge. *Fix:* keep Visited, and move Trusted Taster to the profile.
- **Minor.** "Wanjiru and 11 others found this yummy" counts 12, but the pill is 13 and you reacted. *Fix:* "You, Wanjiru and 11 others".
- **Minor.** "Yummy" with a fork-and-knife icon on a cocktail bar Take. *Fix:* fine as a fixed label, but a neutral icon (a heart, or a sparkle) travels better across bars and events.
- **Minor.** README says the Seen screen shows "reactions as plain text actions", while here they are pills. *Fix:* pick one reaction component for the whole app (pills are better) and update Seen.

### feed-live: 5/10
Too many colours and too much at once in the first 600 px.

- **Major.** Four surface treatments in the first view: a Cobalt pill, a white live card, a lilac drop card, and a Cobalt-outlined Take with a "New" flag over its border. Then a warm gradient streak card. *Fix:* one card style (`fcard`). Colour lives only in small marks (the pulse dot, the flame, a "New" tag inside the card).
- **Major.** The countdown is shown twice ("Opens in 1h 12m" and the boxed "01:12:40"). The boxed digits are the "countdown" pattern the guardrails warn reads as pressure. *Fix:* one line, "Opens at 5pm · in 1h 12m".
- **Major.** The live card truncates the privacy line ("… CBD …"), and that line is the key promise: "only friends who share it". *Fix:* 2 lines, or move the promise to the screen footer (already there) and show "Westlands 7 · Kilimani 3 · CBD 2".
- **Minor.** The "3 new from friends" pill sits on the top edge of the live card. *Fix:* 8 px more space, or place it over the scroll area under the nav.
- **Minor.** The nav level chip (ring "7" plus flame "3") is cryptic, and two avatar-like circles sit side by side with the Me button. *Fix:* keep only the flame count in the chip, and show the level on Me.
- **Minor.** `gm-count` duplicates the kit's `.cdown`.

### level: 7/10
A clean hierarchy: ring, title, ladder, week, how you earn.

- **Major.** Two scales collide: "Level 7" in the ring, and a 5-step ladder (Newcomer to Local legend) with "7" in step 3. *Fix:* the ladder shows names only, and the ring says "Regular · level 7 of 8" (the bands are in MOTION-AND-PLAY).
- **Minor.** The rainbow of icon tiles under "How you earn" (Cobalt, green, Jacaranda, amber, grey). *Fix:* one tile colour, or plain icons.
- **Minor.** The 7-day bars have no values and the shortest bars are 4 px stubs on zero days. *Fix:* no bar on zero days (a dot), and the value on the tallest bar.
- **Minor.** The ladder (`gm-ladder`) is the kit's `planSteps` again, with a lock icon. *Fix:* extend `planSteps` with `locked` and use it.

---

## Across both files

- **Major.** Touch targets under 44 pt: invite remove "x" (18), vote pills (40), chat Vote (30), chat chips (30), `gm-cheer.sm` (28), small reaction pills (30), `pl-add` and `pl-check` (24 px icons as buttons). *Fix:* 44 pt hit areas on all of them, even where the visible size stays small.
- **Major.** Type below the kit's scale: 10 px (`.org`, `gm-weeks .l`, `gm-dstreak span`, orb labels) and 11 px (`pl-steps .l`, `pl-who .s`, ticks, `gm-ladder`, bars). The kit's smallest style is caption 12. *Fix:* 12 px minimum, using `.cp`.
- **Major.** Jacaranda used as decoration (snowflake tile, rewards, drop streak, drop card, level tile). *Fix:* Cobalt or neutral.
- **Major.** Infinite decorative loops (`pl-stage` sway, `pl-conf`, `gm-stamp-ring` spin, flame flicker). The spec gives each motion a duration and a trigger. *Fix:* run once, on the trigger. The flame may flicker for 2 s on open, then stop.
- **Minor.** Many inline styles (`style="color:var(--text)"` on `<b>`, margins on almost every block). *Fix:* a `.strong` class (`color:var(--text);font-weight:600`) and spacing utilities (`.mt8`, `.mt12`, `.mt16`).
- **Minor.** Dead CSS: `.pl-ticks`, `.chip.on.pl-cap`, `.pl-fav .x`, `.gm-flame-n`.

---

## Kit drift: local class → shared component

| Local (file) | Use instead | Note |
| --- | --- | --- |
| `plSteps` / `.pl-steps` (plan) | `planSteps` / `.steps` (kit) | Two step bars in one flow. Merge, keeping the kit's smaller size. |
| `gmLadder` markup / `.gm-ladder` (game) | `planSteps` with a `locked` state | Same pattern again. |
| `plRing`, `plWho`, `.pl-ring`, `.pl-who` | `ringAv` / `.rav` | Add a small corner badge option to `ringAv` if the badge stays. |
| `.pl-count` | `.avs .more` or `.av-i` | |
| `plClock` / `.pl-clock` | `.cdown` (inline) or `factBadge(..., {k:'wn'})` | |
| `.gm-count` | `.cdown` | |
| `plStars` (orange) | `srcRating` / `starRow` | One star colour. |
| `plSeal`, `.pl-badge` | `seal()`, `vLabel('verified')`, `factBadge` | |
| `.pl-meta` | `.pc-sub` / `freshLine` | |
| `.pl-live` | `tag(…,'live')` | |
| `.pl-wait`, `.pl-tally`, `.opt-bar` | `barProgress` (add a segmented variant for the tally) | |
| `.pl-card`, `.pl-tile`, `.pl-consent`, `.pl-lock`, `.pl-why`, `.pl-vcard`, `.gm-hero`, `.gm-tip`, `.gm-live`, `.gm-dropin`, `.gm-next`, `.gm-streakcard`, `.gm-chcard`, `.gm-week`, `.gm-dropcard`, `.gm-proof`, `.pl-tcard`/`.pl-poll` | **New kit `card()`**: `.fcard` with 3 variants (plain, tinted for Tilly and info, selected) | 17 local card surfaces today. |
| `.pl-choice` + `plRadio` | **New kit `choice()`** (selectable card with radio) | Also used by New plan and Booking. |
| `.pl-slider` | **New kit `rangeSlider()`** | |
| `.pl-travel` | `.tk-chips` | |
| `.pl-stats` | `.statbar` | |
| `.pl-fav` | `pcard` shelf (`.hs`) | |
| `.pl-try` | `grp` + `li({img})` | |
| `.pl-check`, `.pl-add` | `li({right})` with a kit `checkmark` / `addBtn` | |
| `.pl-rank`, `.gm-tick` | `.pho .tl` + `tag`, `withBadge` | |
| `.pl-chathead`, `.pl-pin` | `nav()` variant with avatars and subtitle, plus a kit `pinBar` | |
| `.pl-compose`, `.gm-compose` | **New kit `compose()`** | Two composers today. |
| `.pl-sys`, `.pl-msg`, `.pl-wa` | Kit chat parts next to `.bub-in` / `.bub-out` | |
| inline `chip` with `height:30px` | `.chip.sm` (add to kit) | |
| inline 34 px icon tile (invite) | `li({icon})` / `.li .ico` | |
| `.replace('<div class="grow">', …)` hacks | `li({lead})` option | |
| `.replace('grp-h"', …)` hack | `grp({headStyle})` option | |
| `gmStamp` / `.gm-stamp` | Kit `.stamp`, plus `size` and `shine` | |
| `gmXP` / `.gm-xp` | `factBadge(…,{k:'pri sm'})`, or promote `xp()` into the kit | |
| `gmReact` / `.gm-react`, `.gm-cheer` | **New kit `reaction()`** (also replaces Seen's plain-text reactions) | |
| `gmRing` / `.gm-ring` | Promote to the kit as `ring()` | Used on Today, Level, Challenges. |
| `.gm-reward` | `vLabel` style or `.bdg.sm` | Not Jacaranda. |
| `.gm-newdot` | `tag('New','new')` inside the card | |
| `.gm-live .pulse` | `tag('Live','live')` dot | |
| `.gm-lvlchip` | `gb` with the `pill` class | |
| `gmWrapped` / `.gm-wrap`, `gmWeeks`, `gmFlame`, `.gm-podium`, `gmConfetti` | Keep as play-only parts, but move them into the kit's play section so every screen uses the same ones | |
