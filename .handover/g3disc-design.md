Status: finished
Model and effort I ran as: Opus, medium

What I did: Rebuilt all 14 G3 discover screens on the shared kit. Persona, allergies, diet and taste are now an optional "Tune Tilly" flow with no step counter. Drew a 12-icon allergen set into ALLERGEN_ICONS, fixed the menu allergy blocker, cut list rows to 4 lines with one tag, and added empty, loading and error screens for the 8 main screens (24 new ids).

Files changed: design/prototype-v2/screens-discover.js, design/prototype-v2/styles-discover.css, .handover/g3disc-design.md

Tests run and result:
- shoot.py on all 38 discover ids (14 asked + 24 state ids): pass, 76 shots. I looked at every shot, light and dark, plus scrolled shots of menu and allergies. Shots not committed.
- check-kit.sh, counts for my files (rules 1 to 8):
  - before: styles-discover.css 28 px fonts · 3 hex · 10 px radii · 7 palette tokens · 5 kit restyles · 3 under 12px; screens-discover.js 60 inline styles
  - after: 0 on every rule for both files (`check-kit.sh --list | grep -c discover` → 0). Totals went 152→124, 17→14, 95→85, 65→58, 540→480, 31→26, 27→24.
- Board: `google-chrome --headless=new … --dump-dom index.html | grep -c 'class="fr '` → 228 = 2 × 114 screens, no script error. (`chromium` is not on PATH in this container; same command with google-chrome.)

Self-check against the brief:
- Every blocker and major fixed (finding → change → screen id):
  | Finding | Change | Screen |
  | --- | --- | --- |
  | Blocker: unconfirmed dish shows "No major allergens" | Unconfirmed dish shows no allergen chips, only "Allergens not confirmed · Ask the venue". "No major allergens · venue confirmed" only on a confirmed dish (Kachumbari) | menu |
  | Three "selected" looks | Kit language: tiles = Cobalt ring + tint + check; chips = ink (kit rule); single-select chips have no tick | persona |
  | Flow contradicts README | Recast as optional "Tune Tilly" (close → Me), no step counter; Skip = skip this step | persona, allergies, diet, taste |
  | Price control differs from filters | Same chips and labels as filters | persona, filters |
  | Emoji as icons | Drawn line icon set (12) registered in ALLERGEN_ICONS; no emoji left | allergies, menu |
  | "None" looks like an allergen | Full-width `choice` "No allergies · Clears the list above" | allergies |
  | Local severity segment 28pt | kit `seg` sm; "Severe" as a red word by the name | allergies |
  | Halal and alcohol follow-ups built two ways | One pattern: chip on → group with kit seg | diet |
  | Hand-built halal card | `grp` + kit seg | diet |
  | Map pin over label, label cut | Pins moved, map shifted, tag moved under the map; no text covered | perm-location |
  | Rows of 7–9 lines, 2–3 badges | One rich row: 72 square thumb, max 4 lines, one tag | search, weekend, saves |
  | Loud ink filter chips / "Filters · 2" | Filters is an outlined chip with a count; kit chips | search |
  | Save target 20px | Save glyph with a 44pt hit area in the title line | search, weekend, saves; glass gb on collection photos |
  | Filter headers fight the lists | One header style (`grp-h`); chips and slider inside `grp` cards | filters |
  | Hand-built slider and stepper | kit `slider()` and `stepper()` | filters |
  | Collection card overload | Full-width `pcard`: one tag, name, one meta line with rating, one "why" line | collection |
  | Weekend date tile overflow | Date tile removed: day is in the section header, time on line 2 | weekend |
  | Same fact three times | One line per fact; "Free entry" badge gone | weekend |
  | Weekend rows too dense | 4-line rich row | weekend |
  | Prices misaligned | Price on its own line, always left; photo in the right column | menu |
  | `.pop` class collision | Removed; "most ordered" is text on the safety line | menu |
  | Three filter layers | Static `ratingCells`; the segment is the one scope; "Most helpful" menu + 2 chips | reviews |
  | Local source cells | kit `ratingCells`; data-partner note in the footnote | reviews |
  | Badge pile under the venue | One tag "Selling fast · 80% sold"; Live DJ in the meta line; 18+ and halal stay in the info list | event |
  | Want to go row is a 9-line search row | Compact rich row with the "saved" line as the one extra | saves |
  Cheap minors also done: Tap 1/2/3 removed; 13px segment gone; text-only diet chips; Westlands note moved to a Tilly line at the top; taste photos swapped (Italian dining room → Fine dining plate, near-black rooftop → Kanzi); one settings icon colour on perm-location; DPA line in the dock note; Kileleshwa label clear; kit search field with `clear`; srcRating everywhere; "Or open at" dimmed while "Open now" is on; slider ticks at real stops; no orange tile; `.sheet .dock` override deleted; COLLECTION overline removed; sort is a `menuBtn`; hero avatar ring; Weekly is a neutral repeat tag; Instagram freshness shortened; right-now rating via srcRating; "Walk-ins welcome" dropped; call is a trailing 44pt button; menu header is `largeTitle`; allergen tags are kit square tags; stars are `starRow`; Yummy and Helpful are 44pt chips; owner reply is one callout "Reply from Saffron Yard"; "Write a Take" is a kit button; friends line shortened; ticket sub-line split; `.coll` and `pcard` used; collection-tile icons dropped, avatars only on shared lists.
- check-kit counts lower, no kit class restyled: pasted above; rule 6 shows 0 for styles-discover.css.
- Every screen renders, light and dark, no clipping or overlap: looked at all 76 shots. Content under the dock on allergies, diet, taste and filters is scroll content, not clipping (checked with scrolled shots).
- Empty, loading and error states: search-empty, search-loading, search-error · collection-empty, -loading, -error · weekend-empty, -loading, -error · right-now-empty, -loading, -error (location off) · menu-empty, -loading, -error (offline: allergens never shown from an old copy) · reviews-empty, -loading, -error · event-empty (sold out, waitlist), event-loading, event-error (cancelled by organiser) · saves-empty, -loading, -error (offline).
- No dead links: every data-go, back and go in the file checked against the screen ids: allergies collection diet event explore filters me menu new-plan perm-location persona place right-now search take taste tonight weekend. All exist.
- Scores (mine):
  | Screen | Score | Why |
  | --- | --- | --- |
  | persona | 9 | One selected language, kit tiles and chips, calm, no counter |
  | allergies | 9 | Drawn icon set, "No allergies" apart, kit segments, clear privacy line |
  | diet | 9 | One follow-up pattern, text chips, Tilly fact at the top |
  | taste | 9 | Real food photos, white labels on chosen tiles, one button |
  | perm-location | 9 | Clean map, one icon colour, honest promises, DPA in the note |
  | search | 9 | 4-line rows, one tag, 44pt saves, kit header controls |
  | filters | 9 | One header style, every section in a group, kit slider and stepper |
  | collection | 9 | Editorial hero, full-width photo cards with one line of why |
  | weekend | 9 | Day sections, no date tile, rows read in one glance |
  | right-now | 9 | ETA on the right, one live signal, unconfirmed last with a call button |
  | menu | 9 | Safety copy is now right, prices aligned, drawn allergen tags |
  | reviews | 9 | One scope control, sources apart, cards with 44pt reactions |
  | event | 9 | One tag, friends line on one row, info list with source |
  | saves | 9 | Lists as tiles, compact Want to go rows |
- No file outside the list changed: `git diff --stat origin/main` (shots excluded, they are not committed): .handover/g3disc-design.md, screens-discover.js, styles-discover.css only.
- Hand-over says finished and is pushed: this file.

KIT REQUEST:
- `index.html` solo view hides `.wrap` and `.top` (`body.solo .top, … .wrap {display:none}`). So `chips({wrap:true})` and `li({top:true})` vanish in every shot. I used local `.dz-wrap` and `.dz-top`. Fix: scope those index.html rules (e.g. `body.solo > .top`) or rename the kit modifiers.
- `.tile.photo.on .lab` turns Cobalt on a photo and is unreadable. Keep `--on-photo` for photo tiles (I built photo tiles from kit classes with a local `.dz-plab`).
- `saveBtn(on)`: plain bookmark glyph with a 44pt hit area for list rows (local `.dz-save`).
- `richRow()`: 72 thumb, max 4 lines, save in the title line (local `richRow`, `.dz-rt`, `.dz-l`).
- `friendLine(names, text)` (local `.dz-fr`).
- `ph(…, {top:'strong'})`: a firmer top scrim under glass buttons on bright posters (local `.dz-topscrim`).
- Wrapping `grp(…, {cls:'mt-5'})` does not work (the `.grp` margin shorthand wins); I wrapped groups in `<div class="mt-5">`. Consider a `grp` `gap` option.
- Allergen icons: the 12 drawn icons (peanut, treenut, gluten, dairy, egg, shellfish, mollusc, fish, soy, sesame, mustard, other) are registered from screens-discover.js. Move them into kit.js so kit.html and G7 (venue menu) show them without loading my file.
- Links into Tune Tilly: G1/G2 should link `persona` from Me › Preferences and a Today "Tune Tilly" card. I could not add these (not my files).

Known limits:
- Tune Tilly has no entry link yet from Me or Today (other groups' files; see KIT REQUEST).
- On the event poster the glass buttons still pick up some orange from the sky; my local top scrim helps but the kit glass mix is fixed.
- Date tile retired instead of added to the kit; day headers carry the date.
- Some state screens reuse the same parent screen as their retry target (e.g. menu-empty "Clear search" → menu); that is the right destination, not a dead end.

What is left or risky: review 1. The two index.html solo-view collisions affect other groups using `chips({wrap})` or `li({top})` too.

## Founder said
nothing
