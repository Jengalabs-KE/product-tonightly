# Design review 02: Discover screens

2 Dec 2026. Prototype v2, `screens-discover.js` and `styles-discover.css`. 14 screens, each checked in light and dark (`shots/<id>-light.png`, `shots/<id>-dark.png`) against `README.md`, `tokens.css`, `styles.css`, `kit.js` and `docs/product/11-screens-and-flows.md`.

## Verdict

**Average score: 6.3 out of 10.** The structure is right. Every screen has a clear job, the copy is honest, and dark mode holds up. The onboarding steps and the location ask are close to premium.

It does not yet feel like one app. This file has its own small design system (`dz-*`). It has its own badges, ratings, freshness lines, stars, rows, section headers, segmented controls, tiles and notes, even where `kit.js` already has the part. That drift is what makes the list screens (Search, This weekend, Collection, Saves) look busy and slightly off-brand:

- Every result row carries 7 to 9 lines and 2 to 3 coloured badges. That breaks the README's own "at most one tag per card" rule (audit issues 4 and 5, marked closed).
- The onboarding screens use three different "selected" looks on one screen.
- Emoji stand in for icons on the allergy screens.

Fix the kit drift first. Most of the per-screen findings below then fall away.

**Counts:** 1 blocker, 26 major, 46 minor.

---

## persona: 7/10

The 2×2 persona cards, the budget segment and the area chips read well. The single Continue button is clear.

- **Major: three "selected" looks on one screen.** The cards show selection with a Cobalt ring and tint, the budget uses a white segment thumb, and the area chips use solid ink (black, or white in dark). **Fix:** use one language for "chosen" in onboarding: a Cobalt ring and tint with a check. Apply it to cards and chips. Keep `.seg` only where it is a true segmented control.
- **Major: the flow contradicts the README.** README issue 11 and "Still open 2" say persona, diet and budget were *removed* from onboarding (welcome, phone, code), yet this screen shows "1 of 4" after `code`. **Fix:** the founder decides. Either drop the 4-step extra flow, or relabel it as an optional "Tune Tilly" flow opened from Today or Me. If the latter, remove the onboarding step counter.
- **Major: the same field uses a different control elsewhere.** Budget here is a segmented control; on `filters` the same "Price a head" question uses chips with an extra "Any". **Fix:** use one control for price everywhere. Chips suit filters; use the same chips with the same labels here.
- **Minor:** the "Somewhere else" chip sits half under the dock fade in the first view. Add 16pt more bottom padding, or turn "Somewhere else" into a plain text link under the chips.
- **Minor:** "Skip" in the nav jumps straight to Tonight, skipping all four steps, while the subtitle says "Skip any of them". **Fix:** make Skip mean "skip this step". Put "Skip setup" in the dock as a plain button if needed.
- **Minor:** "Tap 1 / Tap 2 / Tap 3" on the right of each question is noise. Drop it; the progress bar already counts.
- **Minor:** the budget segment drops to 13px (`.dz-seg>div`), below the kit's 14px segment and off the type scale.

## allergies: 6/10

A good idea, clearly explained, with a strong privacy line in the dock. It is let down by emoji and by a hand-built segment.

- **Major: emoji used as icons.** 🥜🌰🌾🥛🥚🦐🐟🫘🥯🌭➕✋ render differently on every platform. They break the Phosphor / SF Symbols system and look toy-like. Some are wrong: a hot dog for mustard, a bagel for sesame, a raised hand for "None". **Fix:** use a drawn allergen icon set (one line weight, Cobalt when selected), or text-only tiles with a small kit icon. The spec's "animated allergen tiles" need a vector set anyway.
- **Major: "None" is just another tile.** It sits in the grid next to "Other" and looks the same, so it reads as one more allergen. **Fix:** make "None" a full-width plain choice below the grid ("No allergies"). Choosing it clears the grid.
- **Major: the severity control is built locally.** `.dz-mseg` is 28pt tall (under the 44pt target), uses 13px type and puts red text in a white thumb. **Fix:** use a kit `.seg` small variant (add it to the kit), at least 32pt tall with a 44pt hit area. Show "Severe" as a red word next to the name, not inside the control.
- **Minor:** the severity rows (`.dz-sev` inside `.dz-list`) are a hand-built inset grouped list. Use `grp` + `li` with a `right` slot for the segment.
- **Minor:** the tile labels are 13px/1.1 semibold, which is off the type scale and has tight leading. Use footnote (13/18) at weight 600.

## diet: 6/10

The content is right, and the halal-strictness follow-up is a good touch. The layout is a stack of chip clouds with uneven logic.

- **Major: the same kind of follow-up is built two ways.** Halal strictness is a nested card with a segment. Alcohol strictness is a second chip ("Alcohol-free places only") that can be on at the same time as "No alcohol". **Fix:** give both the same pattern: chip on → a small segment below ("Certified only / Options are fine"; "Places with alcohol are fine / Alcohol-free places only").
- **Major: the halal card is a hand-built list.** It is a `dz-sev` row plus a `.seg` with inline margins inside `.dz-list`. **Fix:** use `grp` + `li` + the kit seg in the footer.
- **Minor:** the Westlands note (`dz-note pr`) is cut in half by the dock on first view, and it is the most persuasive line on the screen. **Fix:** move it into the dock note, or above the Food section.
- **Minor:** the icons do not read. `moon-stars` stands for Halal (it is also "The night owl" on persona), and Pescatarian's `fish` looks like a pepper. **Fix:** use text-only chips for faith and diet, with a check when selected; the icons add nothing.
- **Minor:** the section heads (`dz-q`, headline weight) differ from the kit's `grp-h` and `shelfHead`. Use one onboarding section header (see the kit drift list).

## taste: 8/10

The best screen in the file. Real photos, a clear count ("3 picked"), one button, calm in both themes.

- **Minor:** "Nyama choma" wraps to two lines and pushes into the photo. Use a 3:4 tile or shorten the label to "Nyama".
- **Minor:** the Italian tile shows a dining room, not food, and the Rooftops tile is nearly black in both themes. Swap them per `PHOTO-DIRECTION.md` (food shots for food; dusk, not night, for rooftops).
- **Minor:** the selected state uses a check badge plus a 2.5pt offset ring. That is close to persona's ring but not the same token. Unify it with the onboarding selected style.

## perm-location: 7/10

A strong in-context ask. The reasons are given as a Settings-style list, there is one filled button plus a plain "Not now", and the DPA line is plain English.

- **Major: the map illustration is visibly broken.** The pin at (70,140) sits under the "You tapped Near me" label, and the "KILELESHWA" label is cut by the 12 min pin. **Fix:** move the pin to around (120,130) and place the label so no text is covered.
- **Minor:** `.dz-mapbox` duplicates the kit `.minimap` (radius 24 vs 12, different height). Use `.minimap` with a `.tall` modifier.
- **Minor:** four icon tiles in three colours (Cobalt, grey, green). Settings-style is fine, but in dark mode the grey `--text-2` tiles become light-grey squares, the loudest thing on the screen. **Fix:** use plain icons (`plainIcon`) in Cobalt for all four, or keep one colour.
- **Minor:** "Your right to say no" mixes a legal reference into a promise list. Move the Kenya DPA sentence to the dock note.

## search: 5/10

All the data is here, but the result list is the densest screen in the prototype, and it does not look like the calm Explore it opens from.

- **Major: rows are walls of detail.** Each row has name, kind, price and travel, status, ratings, 2 to 3 badges, friends and freshness: up to 9 lines next to an 84×132 portrait thumbnail. It breaks "at most one tag per card" and turns audit issue 5 back on. **Fix:** cap a result row at 4 lines: name (+ seal); kind · area · price; status · travel · one rating with its source; friends *or* freshness. Allow one tag. Move the remaining badges to the place page. Use a square 72pt thumbnail, like `right-now`.
- **Major: the selected filter chips are too loud.** Three solid-ink pills ("Filters · 2", "Open now", "Under KSh 2,500") are the heaviest things on screen, and "Filters · 2" sits next to two filters already shown as on. **Fix:** make "Filters" a glass or outlined chip with a count badge, and show active filters as tinted chips (`--primary-soft`), not ink.
- **Major: the save target is too small.** `.dz-save` is a 20px glyph with no padding (under 44pt). **Fix:** use a 44pt hit area (the kit `gb` without glass, or a new kit `saveBtn`).
- **Minor:** List / Map is a local `.dz-tog` (28pt). Use the kit `.seg` small variant.
- **Minor:** `.dz-top` paints a solid `--bg` header over scrolling content with no hairline or glass. Use the kit's collapsing glass nav pattern.
- **Minor:** ratings are shown inconsistently: Google has no count but Plansy does ("4.6 Google · 4.8 Plansy (32 Takes)"). Show both the same way via `srcRating`.
- **Minor:** the clear button inside the search field reuses the class `mic`. Name it `clear`.

## filters: 6/10

Complete and honest. "Safe for my crew" is a standout feature. It mixes three layout grammars (grouped lists, chip clouds, a slider) with bold headers that are not kit headers.

- **Major: the section headers fight the grouped lists.** "Price a head", "Distance" and the others use 17pt headline (`dz-fh`), while the grouped lists right below follow iOS's footnote-header convention. **Fix:** use one header style for the sheet, `grp-h` (footnote, muted). Wrap the chip rows and the slider in `grp` cards too, so every section sits in the same surface.
- **Major: the price control differs from persona** (chips here, a segment there). See persona. Pick one.
- **Major: hand-built slider and stepper.** `.dz-slider` and `.dz-step` (34×30 targets) are not in the kit. **Fix:** add `slider()` and `stepper()` to `kit.js` with 44pt targets, and use them here and in booking (party size).
- **Minor:** "Open now" on and "Or open at Fri 8:00pm" active at the same time is contradictory. Disable or dim "Or open at" while "Open now" is on, or make it a two-option segment.
- **Minor:** the distance labels use `space-between`, so "10 min" and "20 min" do not sit over their real track positions. Place them at the actual stops.
- **Minor:** the warning-orange tile on "Hide places that can't confirm" adds a third tile colour. Use a plain icon.
- **Minor:** `.sheet .dock` is overridden in this file. That rule reaches every sheet in the prototype, not just this one. Move it to `styles.css`.

## collection: 6/10

A good editorial hero (photo, overline, title, social proof) and good glass nav buttons on the photo. The cards under it carry too much.

- **Major: card overload.** Each card has a photo tag, rank, name, seal, save, meta, status, two ratings, three badges, a quote, friends and freshness: 8 lines under a 184pt photo. **Fix:** use the kit `pcard` full width. Keep the photo tag, then name, one meta line and "why" in one line. Drop the badges and keep the freshness line (the spec requires it on listing cards).
- **Minor:** "COLLECTION" is typed in capitals and uses `.sh` (13 semibold, no tracking). Use the kit overline with real `text-transform` and tracking, or drop it; the title says it.
- **Minor:** sort ("Top rated", "Nearest") and filters ("Open now", "Halal") share one chip row with the same look. Move sort into a "Sort: Top rated ▾" menu at the left, followed by the filter chips.
- **Minor:** the hero avatars use `ring:transparent`, so the faces merge on the dark photo. Use a 1.5pt `--on-photo` ring, at 40% opacity.

## weekend: 5/10

The right structure (large title, day chips, grouped by day), but the rows have the same overload as search, and one part is broken.

- **Major: the date tile overflows.** "7:30pm" runs past the 38px `.dz-date` tile on Jazz on the Terrace, in both themes. **Fix:** show only the day and date (FRI / 5), never the time. The time is already on line 2. Use a 44px tile.
- **Major: the same fact appears up to three times.** The day shows in the section header, the date tile and the row line. "Free entry" is both the price line and a green badge. **Fix:** drop the tile time and the "Free entry" badge, and keep one line per fact.
- **Major: rows are too dense** (same fix as search: 4 lines, one tag).
- **Minor:** "Weekly" uses the `live` badge (pulsing-dot style), which reads as "live now". Use a neutral badge with a repeat icon.
- **Minor:** the freshness line truncates ("from the venue's Instagram, …"). Shorten the copy ("Instagram · 1 day ago").
- **Minor:** the closing trust note is only visible behind the tab bar. Keep it, but end the list with 24pt more space.

## right-now: 7/10

The best list in the file. A square 72pt thumbnail, the ETA on the right, one live signal ("Space now", "Wait about 10 min"), and "Hours not confirmed" set apart with a call action. This is the row pattern the other lists should copy.

- **Minor:** the rating is typed as text "★ 4.4 Google (620)" instead of `srcRating`, so the star glyph and colour differ from every other screen.
- **Minor:** "Walk-ins welcome" on Kiko's repeats the section title ("walk right in"). Drop it.
- **Minor:** `.dz-sig`, `.dz-eta` and the `status()` helper are good parts but local. Move them to the kit as `liveSignal()` and `eta()`.
- **Minor:** "Call 0700 000 000" is a text link inside a row that is itself a link (nested targets). Make the call a trailing `gb('phone')` button.

## menu: 6/10

Useful and careful: a venue-checked banner, "Safe for you" per dish, and hidden dishes with "Show them". Some safety copy and alignment need work.

- **Blocker: contradictory allergy copy.** Chicken malai kebab says "No major allergens" *and* "Allergens not confirmed". On an allergy screen, the first chip reads as a safety claim. **Fix:** when a dish is not confirmed, show no allergen chips at all, only "Allergens not confirmed · Ask the venue". Show "No major allergens" only when the venue confirmed it.
- **Major: emoji as allergen icons** (🥛🌾🥯🥜). Same fix as allergies: one drawn icon set, or text-only chips.
- **Major: prices do not line up.** Rows with a photo put the price before the thumbnail; rows without one push it to the far right. **Fix:** fixed layout: name and price on the first line at the right edge of the text column, the thumbnail in its own column (reserve the space or drop thumbnails from the list).
- **Major: a local class collides with the kit.** "Most ordered" uses `<span class="pop">`, and `.pop` is the kit's celebration animation (`styles.css` line 385), so the chip will bounce in. **Fix:** rename it to `dz-al .top`, or better, use `factBadge(..., {k:'pri'})` with `.bdg.sm`.
- **Minor:** the allergen chips use `--radius-xs` (6px), a fifth radius outside the README's four. Use capsule `.bdg.sm`.
- **Minor:** "halal certified kitchen" in lower case inside the meta line. Make it a seal row or capitalise it.
- **Minor:** the header is a hand-placed `t2` under the nav, not `largeTitle`. On scroll the nav title shows "Menu" while the page shows "Saffron Yard". Use `largeTitle('Menu', subt 'Saffron Yard · 42 dishes')`.

## reviews: 6/10

Good honesty (sources apart, never blended; verified visits; owner reply) and a lovely first review. Too many ways to filter.

- **Major: three filter layers stacked.** Source cards (the Friends card looks selectable), then the Network / Everyone segment, then five sort/filter chips. The user cannot tell which one scopes the list. **Fix:** make the source cards static (kit `ratingCells`, no selected border). Keep the segment as the one scope control, and turn the chips into a single "Most helpful ▾" sort plus at most two filter chips.
- **Major: the source cells are built locally.** `.dz-srcs` duplicates the kit's `ratingCells` / `.rsrc` with different type (24 vs 20) and uneven heights: the Google cell wraps to three lines. **Fix:** use `ratingCells`, and move "via data partner, 12 Nov" to the footnote.
- **Minor:** the stars are the local `stars()` / `.dz-stars`, duplicating the kit `starRow`.
- **Minor:** the "⋯" more button is a 13px glyph, and Yummy / Helpful are footnote text with no hit area. Give them 44pt targets.
- **Minor:** the owner reply has a black square storefront tile (`.ri`) and a "Claimed" badge, plus "Owner reply". One label is enough: "Reply from Saffron Yard" with the seal.
- **Minor:** the nav pill "Write a Take" is built with inline styles on `gb pill`. Use `gb.pill` as is.

## event: 7/10

The closest to premium in the group: full-bleed poster, clear date over title, friends going, a grouped info list with source and checked time, and one filled "Plan this with friends" with tickets as plain.

- **Major: badge pile under the venue.** A photo tag ("120+ mentions") plus four badges ("Selling fast", "18+", "Live DJ", "Halal certified"), wrapping to two lines. **Fix:** keep "Selling fast · 80% sold" as the one tag. "18+" and "Halal" are already in the info list (ID row), and "Live DJ" belongs in the title meta.
- **Minor:** the glass buttons on the bright sunset tint orange-brown and lose their edge. Use the kit `gb.on-photo` with a stronger dark mix (45%) on bright posters, or add a top scrim (`top:true` is set, but the scrim is weak at 40% height).
- **Minor:** "Kamau, Zara and 3 friends are going" wraps to two lines. Use "Kamau, Zara +3 going", or callout size.
- **Minor:** the ticket row's sub-line has three facts joined with a `<br>`. Split it: put the price tiers in `sub`, and move the source to the group footnote, which already says it.

## saves: 6/10

Collections as photo tiles is the right idea, and the large title with counts is clear. The list below repeats the search-row overload.

- **Major: the Want to go row is a 9-line search row** with "Saved 3 days ago · Zara loved it" added. **Fix:** use the compact row (square thumb, 3 lines) and keep the "saved" line as the one extra.
- **Minor:** `.dz-coll` duplicates the kit `.coll` grid from the Today feed. Use `.coll`.
- **Minor:** the tile titles sit on bright photo areas ("Want to go", "Favourites"). Raise the scrim to the kit's 62% height on 112pt tiles, or put the labels under the tile, as `pcard` does.
- **Minor:** the icon badge (`.dz-ci`) and avatar stack on each tile both crowd the top corners. Keep the avatars for shared lists only, and drop the icon (the title says it).

---

## Kit drift: local part → the shared part it should be

| Local (screens-discover / styles-discover) | Use instead | Note |
| --- | --- | --- |
| `bd()`, `B.*`, `.dz-b` (+ `.pr .ok .wn .er .ink .live`) | `factBadge()` / `.bdg.sm` (`pri ok wn age`), `tag('…','live')` | 11.5px type is off the scale; add `.bdg.er` to the kit if needed |
| `badges()`, `.dz-badges` | `factBadges()` / `.bdgs` | and follow the one-tag rule on cards |
| `rate()`, `.dz-rate` | `srcRating()` | right-now even types "★" by hand |
| `fresh()`, `.dz-fresh` (+ `.wn`) | `freshLine()` / `.fresh` | add a `wn` variant to the kit |
| `stars()`, `.dz-stars` | `starRow()` / `.pstars` | |
| `.dz-srcs` | `ratingCells()` / `.rsrc` | |
| `.dz-list`, `.dz-row`, `.dz-row.sm`, `.dz-sev`, `.dz-dish`, `.dz-rev` | `grp()` + `li()` (`img-rows`); a new kit `richRow()` for photo rows | 6 local row types, 4 separator insets |
| `.dz-day`, `.dz-q`, `.dz-fh` | `shelfHead()` / `grp-h` / `grp-h.big` | 3 local section headers |
| `.dz-mseg`, `.dz-tog`, `.dz-seg` | `.seg` + a new kit `.seg.sm` | 28pt targets today |
| `.dz-steps`, `obNav()` | `barProgress()` / `.dots.ink`, and `nav({right})` | |
| `.dz-pc`, `.dz-tile`, `.dz-ptile`, `.ck` | a new kit `choiceTile()` with one selected style | `.ck` is a global class name declared in a local file |
| `.chip.sm` (defined in styles-discover) | move to `styles.css` | already used by other files |
| `.dz-slider`, `.dz-step` | new kit `slider()`, `stepper()` | |
| `.dz-note` (`pr`, `ok`) | a new kit `note()` callout | also needed by booking and settings |
| `.dz-mapbox` | `.minimap` | |
| `.dz-maptag`, `.dz-ci` | `chip.glass` / `tag('…','glass')` | |
| `.dz-coll` | `.coll` | an exact duplicate |
| `.dz-card` + `ccard()` | `pcard()` (full width) | |
| `.dz-save` | `gb()` (plain) or a new kit `saveBtn()` with a 44pt hit area | |
| `.dz-date` | the Today feed date tag | one date tile across the app |
| `.dz-al` (+ `.pop`, `.veg`) | `.bdg.sm` | `.pop` collides with the kit animation |
| `.dz-sig`, `.dz-eta`, `status()`, `friends()`/`.dz-fr`, `.dz-why` | promote to the kit (`liveSignal`, `eta`, `openStatus`, `friendLine`, `whyLine`) | good parts other screens need |
| `.dz-reply` / `.ri` | `.fcard` or `bub-in` styling | |
| `.dz-top` | the glass collapsing nav pattern | |
| `.sheet .dock` override | `styles.css` | it changes every sheet, not only Filters |
| emoji in `ALG` and `AL` | a drawn allergen icon set | |
| inline `style=` (94 uses) | modifier classes | e.g. the `gb pill` on reviews, the spacer divs `height:52px` |
