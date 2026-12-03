# Plansy prototype v2: the kit (v3)

2 Dec 2026, session G0. One kit for every screen, so the app reads as one product. Sessions G1 to G7 fix their own screen files and draw only from this kit.

- **Files:** `tokens.css` (generated), `styles.css` (components), `kit.js` (helpers), `check-kit.sh` (guard), `kit.html` (every component on one page, light and dark).
- **See it:** open `kit.html` or `kit.html?theme=dark`. Shots: `shots/kit-light.png`, `shots/kit-dark.png`.
- **Based on:** the six audits in `design/audit/2026-12-02-premium/` (00 is the spec this follows), `README.md`, `MOTION-AND-PLAY.md`, `brand/v2/`.

## The five rules

1. **Screens draw from the kit.** A screen file holds content and layout. It does not invent a button, chip, tag, field, card, star or step bar.
2. **Local stylesheets never restyle a kit class.** `styles-*.css` may add prefixed one-offs (`.pl-stage`, `.gm-confetti`, `.wa-*`). They must not write rules for `.chip`, `.tag`, `.btn`, `.sheet`, `.dock`, `.li`, `.grp`, `.seg`, `.sw`, `.field`, `.card` and the rest. If a variant is missing, add it here.
3. **One of each.** One filled button per screen. One tag per card, row or photo. One selected look per kind of control (see "Selected").
4. **Tokens only.** No hex, no raw palette token (`--color-neutral-*`, `--color-status-*`), no px font size, no px radius in a screen file or local stylesheet.
5. **Run the guard before you push:** `bash design/prototype-v2/check-kit.sh`. It counts drift per file. Your file should go down, never up.

## Tokens

`tokens.css` is built by `python3 design/prototype-v2/build-tokens.py` from `brand/v2/tokens.json` plus the kit roles at the bottom of the script (`KIT_ROOT`, `KIT_THEME`). Never edit `tokens.css` by hand. The kit roles move into `tokens.json` when the app kits adopt them.

### Colour roles

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `--primary-fill` / `--on-primary-fill` | Cobalt #2457F5 / white | **same** | Every filled button, outgoing bubble, selected pin, slider, progress, step "now". New: dark mode no longer has pastel buttons |
| `--primary-pressed` | #1B46D1 | #1B46D1 | Pressed filled button |
| `--primary` | #2457F5 | #93B2FF | Rings, focus, selected tile ring, waveform. Not for filled buttons |
| `--primary-text` | #1B46D1 | #93B2FF | Links, ticks, See all, plain buttons |
| `--primary-soft` | #DFE8FF | #1D2747 | Selected tiles and cards, `pri` tags, reactions you made |
| `--success-text` `--warning-text` `--error-text` | #136B3A, #8A4600, #B01E2A | #4CD483, #FFB547, #FF6B70 | Text on soft status fills. All at least 4.5:1 (light was 4.2:1) |
| `--success-soft` `--warning-soft` `--error-soft` | status at 12 to 14% | same | Tag, callout and danger button fills |
| `--control-edge` | #8A8D94 (3.3:1 on white) | #7A7D85 (3.9:1) | Off switch, empty checkbox and radio, next step dot, ghost button. Meets 3:1 |
| `--switch-on` | #1F9D55 | #2FBF68 | Switch on (lighter than the old heavy green) |
| `--focus` | #2457F5 | #93B2FF | Field focus ring, code cell |
| `--card` | surface (white) | surface #202227 | Cards and groups on the page |
| `--surface-alt` | paper #F5F6F8 | surface | Cards and groups on a white (`.plain`) screen |
| `--sheet` | bg | #202227 | Grouped sheets, dark sheets |
| `--card-raised` | white | #2A2C32 | Cards and groups inside a sheet, incoming bubbles |
| `--seg-track` / `--seg-thumb` | ink 9% / white | ink 12% / #4A4D55 | Segmented control |
| `--knob` | white | white | Switch and slider thumbs |
| `--on-success` `--on-status` | white | #17181C | Glyphs on filled status colours |
| `--rating` | ink | ink | Display stars. A rating is not a button, so it is not blue |
| `--photo-chip` | ink 45% | ink 45% | Glass tags and icons on photos |
| `--accent` family (Jacaranda) | | | **Tilly and Maybe only.** Never rewards, drops, borders or decoration |

**Container rule:** a container is always one surface step from its parent, in both themes. The kit does this for you: `.grp`, `.card`, `.tile`, `.choice`, `.stats`, `.rsrc` pick `--card`, `--surface-alt` or `--card-raised` from where they sit. Never write `.theme-dark .x{background:…}` for a card again.

### Type (one scale)

Apple text styles. The system font for all interface; Figtree only for the big moments.

| Class | Size / line, weight | Use |
| --- | --- | --- |
| `.dxl` | 48/52 800 Figtree | It's on, You're booked, hero numbers (Streak, Level) |
| `.money` | 48/52 800 Figtree, tabular | The big money number (Square up) |
| `.dsp` | 34/40 800 Figtree | Celebration and onboarding headlines. Never under 28px |
| `.lt` | 34/41 700 | Large title at the top of tab screens |
| `.t1` | 28/34 700 | Page title under a nav bar, sheet hero |
| `.t2` | 22/28 700 | Shelf and section titles, card heroes |
| `.t3` | 20/25 600 (display face) | Empty-state titles, a title inside a card |
| `.hl` | 17/22 600 | Card titles, row titles that need weight, buttons |
| `.bd` | 17/22 400 | Row titles, reading text, fields |
| `.co` | 16/21 400 | Quoted text, web chat |
| `.sb` | 15/20 400 | Second lines, chips, Tilly's line |
| `.lb` | 15/20 600 | Small buttons, selected segment |
| `.fn` | 13/18 400 | Meta lines, group headers and footers |
| `.fn-em` (`.sh` old name) | 13/18 600 | Field labels, pins, inline menus |
| `.cp` | 12/16 400 | Freshness lines, status under avatars, tick labels |
| `.cp-em` | 12/16 600 | Tags, step labels, names under avatars |
| `.num` / `.num-lg` | 22/28 or 28/34 700, tabular | Every stat number in a card or tile |
| `.tab-l` | 10/12 600 | Tab bar labels only (Apple's own size; the one exception to the floor) |

- **Caption 12 is the floor.** Nothing smaller except the tab label.
- Weights: 400, 600; 700 for titles and numbers; 800 Figtree only. No 500 on iOS or web.
- Every class sets its own letter-spacing, so small text no longer inherits the body's −0.43px. If you write `font:var(--t-x)`, also write `letter-spacing:var(--ls-x)`.
- Numbers that change (prices, counts, times, scores) get `.tnum`.
- Sentence case everywhere. No all-caps labels.
- Android: the `.droid` frame re-declares every `--t-*` with Roboto Flex. Do not type a font family in a rule.
- Colour helpers: `.mu` muted, `.t-2` secondary, `.pt` link blue, `.at` Tilly, `.ok .wn .er` status text, `.strong` (ink 600, replaces `style="color:var(--text)"` on `<b>`).

### Spacing

Scale: 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (`--space-*`, `--space-0-5` = 2). 6 only inside chips and tags.

| Between | Space |
| --- | --- |
| Sections on a page | 32 (`.sec`, `--space-section`) |
| Section title and content | 12 |
| Group header and group | 8 |
| Cards in a stack | 12 |
| Lines inside a card | 4 |
| Card padding | 16 |
| Screen gutter | 16 (`.pad`) |

Utilities, instead of inline margins: `.mt-1` 4, `.mt-2` 8, `.mt-3` 12, `.mt-4` 16, `.mt-5` 20, `.mt-6` 24, `.mt-8` 32 (and `.mb-*`), `.stack-1` to `.stack-4` (column with gap 4/8/12/16), `.row` (gap 8), `.gap-1` to `.gap-6`. Old `.gap4 .gap8 .gap12` still work.

### Radius

| Radius | For |
| --- | --- |
| 6 `--radius-xs` | Tiny parts: square allergen tags, key hints, checkboxes |
| 8 `--radius-tile-sm` | Settings icon tiles (30) |
| 12 `--radius-md` | Fields, all list groups, thumbnails, choice tiles, callouts, stat tiles |
| 16 `--radius-lg` | Cards, photos, large tiles, choice cards |
| 20 `--radius-bubble` | Chat bubbles and chat cards |
| 24 `--radius-xl` | Sheets, hero cards (pass, poster) |
| pill `--radius-pill` | Buttons, chips, tags, search, segmented, composer |
| 50% | Avatars, round buttons, dots |

**Buttons are capsules on every platform, the console too.** The brand note (BRAND-V2.md "buttons 12") is out of date: the approved prototype and iOS 26 use capsules. Keep the capsule.

### Elevation

- In-page cards: no shadow. Depth comes from the surface step.
- Floating things (tab bar, glass buttons, pills over content, pins, a card over a photo or map): `--elev`; sheets and the tab bar `--elev-lg`. Dark mode: a hairline, never a shadow.
- Controls (switch knob, slider thumb, segment thumb): `--shadow-knob`.
- No glows, halos or coloured shadows.

### Photos and scrims

`ph(key, {scrim, pos, top})`:

| Option | Use |
| --- | --- |
| `scrim:true` | Eased bottom scrim at 62%. One or two lines of text |
| `scrim:'strong'` | 0 to 88% over 78%. **Any photo with 3 or more lines of text** (home hero, plan cards, posters) |
| `scrim:'full'` | Whole-photo scrim for small tiles with a title (collection tiles) |
| `scrim:'side', both:true` | Wide web heroes: left-to-right gradient plus the strong bottom one |
| `pos:'center 30%'` | Lift the subject away from the text |
| `top:true` | Top scrim under glass buttons and the status bar |

Text on photos gets a soft shadow from `.pho .ov`. Each stand-in photo at most once per screen.

## Components

Every helper is a global in `kit.js`. Older signatures still work, so nothing broke when the kit changed.

### Buttons

`btn(label, {kind, size, icon, iconAfter, full, go, disabled, loading})` · class `.btn`

| kind | Looks | When |
| --- | --- | --- |
| `''` filled | Cobalt, white text, both themes | The one main action on the screen |
| `tinted` | Grey fill, ink text | Second actions, row actions (Nudge, Review) |
| `plain` | Blue text only | Third actions, "Not now", "Skip" |
| `ghost` | Hairline edge (3:1), ink text | Desktop toolbars (Export, Set a closure) |
| `danger` / `plain danger` | Soft red / red text | Cancel booking, Delete, Purge |
| `on-photo`, `tinted on-photo` | White / white glass | On a photo |

Sizes: lg 50 (default, the dock), `md` 44 (inline in cards and pages), `sm` 34 drawn with a 44pt hit area (in rows). `full:false` for inline. `btnRow(a, b)` puts two side by side. Disabled is a grey fill, never a faded blue. Loading puts a spinner in place of the icon.

- Do: one filled button per screen; name the outcome ("Book a table for 5").
- Don't: two filled buttons; square corners; a second plain text link styled by hand.

Glass icon buttons: `gb(icon, go, {onPhoto, dot, fill, size:'sm', pill})` (alias `iconBtn`). 44pt; 36 in sheets. **Light mode is fixed:** glass buttons now have a grey body and a hairline, so they show on white (its-on, booked, tilly, phone, code, settings, home-safe).

### Fields

| Helper | Class | Notes |
| --- | --- | --- |
| `field({label, value, placeholder, helper, error, icon, trailing, focus, disabled, float, multiline, size})` | `.tf` > `.tf-l` + `.field` + `.tf-h` | Label above (13 semibold), field 52, helper under. `focus` 2px ring. `error:'text'` red ring, soft red fill, red helper with icon. `disabled` greyed. `float:true` label inside, 56 high. `multiline` 96+. `size:'sm'` 36 (console values), `'desk'` 40 |
| `phoneField({label, value, helper, error, focus})` | `.field.phone` | +254 with a KE code chip. Use in onboarding, party guest and booking. Never mask the user's own number |
| `searchField({placeholder, value, size, glass, mic, clear, cancel, go})` | `.search` | 40 pill; `size:'lg'` + `glass` 48 over maps and photos; `size:'desk'` 36. With a value: clear button. `cancel:true` adds Cancel |
| `otp(digits, cur)` | `.code` | 6 cells, 48×58, current cell ringed |
| `selectRow(title, value, {go})` | `.li` | A form row that opens a picker (value + up-down chevron) |
| `menuBtn(label)` | `.menu-btn` | Inline sort or filter ("Best match ⌃⌄") with a 44pt hit area |

Inside grouped lists, use a Settings row (`li` with a value) rather than a boxed field.

### Selection controls

| Helper | Class | Spec |
| --- | --- | --- |
| `seg(items, on, {size:'sm', inline})` | `.seg` | md track 36, sm 32. White thumb on a grey track (dark: lighter grey thumb) with a knob shadow, so the selection is always visible. Items may be `[label, icon]`. A red word for "Severe" goes inside as `<span class="sev">` |
| `chip(label, {on, check, icon, count, x, add, out, glass, size:'sm', react, go})`, `chips(items, {wrap})` | `.chip` | md 34, sm 30, 44pt hit area. Count in the label ("Filters 2") |
| `toggle(on, {size:'sm', disabled})` | `.sw` | 51×31, sm 40×24 for desktop. Off state has a 3:1 edge. `li({sw:true})` uses it |
| `check(on, {shape:'square', done})` | `.check` | Circle 24 in the app, square 20 on desktop. Off ring at 3:1. Done = green |
| `li({check:true})` | `.li .ckm` | iOS single choice in a grouped list: a trailing Cobalt tick on the chosen row |
| `tile({label, sub, icon, value, photo, allergen, on, lg, center})`, `tiles(items, cols)` | `.tile` | Choice tile, min 56. `value` for "10 min" tiles. `photo` for taste tiles |
| `choice({title, sub, lead, on, multi})` | `.choice` | Selectable row card with a radio on the right (Re-plan, booking method) |
| `slider({value})`, `slider({range:[a,b]})`, `ticks`, `on` | `.sld` | Track 4, Cobalt fill, white 28 thumb, tick labels 12 |
| `stepper(v, {min, max})` | `.stp` | Pill 36, 32 buttons with 44 hit, value tabular |

**Selected: one language.**

- **Chips:** ink fill with light text (`chip({on:true})`), plus a tick for multi-select (`check:true`). Filters, categories, kinds of party, diet, review sort: all the same.
- **Tiles and cards:** soft Cobalt fill plus a 2px Cobalt ring (`tile({on})`, `choice({on})`, `kitCard(…, {sel:true})`), with a check badge on tiles.
- **Lists:** a trailing Cobalt tick (`li({check:true})`).
- **Segments:** the white thumb.
- **The one exception:** a reaction you made is a soft Cobalt chip (`chip(…, {react:true, on:true})`).
- `.chip.sel` now means the same as `.chip.on` in the kit. (`styles-night.css` still overrides it; G4 removes that.)

**Allergen icons:** `tile({allergen:'peanut'})` and `allergenIcon(key)` read from `ALLERGEN_ICONS`. G3 draws the set and registers it (`ALLERGEN_ICONS.peanut = '<svg…>'`). Until then a neutral glyph shows. **No emoji as icons.**

### Tags and status

| Helper | Class | Spec |
| --- | --- | --- |
| `tag(t, tone)` or `tag(t, {tone, icon, size:'sm', live, glass})` | `.tag` | One family. md 24, sm 20, caption 12 semibold. Tones: neutral, `pri` (new, buzz), `live` (dot), `ok`, `wn`, `er`, `tilly` (Tilly and Maybe only), `line`, `age` (18+), `glass` (on photos), `square` (allergen codes) |
| `tags(items, max=3)` | `.tags` | A page header row. Cuts to three |
| `statusText(t, {tone, icon, dot})` | `.stx` | Status with no fill: "Open till 11pm", "Hours not confirmed", "Verified number". Use on rows instead of a tag |
| `countBadge(n, tone)` | `.cnt` | Red count; `pri` for new, `neutral` for to-do counts (C5: red only when late) |
| `kbd('A')`, `codeText('PLN-48K2')` | `.kbd-h`, `.code-t` | Desktop key hint; booking and plan codes |
| `factBadge`, `vLabel` | `.bdg`, `.vl` | Old names, now drawn as `.tag` and `.stx`. Migrate to `tag` and `statusText` |

**Limits:** one tag on a card, row or photo. Three at most in a page header; the rest go into the facts list. Contrast: every tone is at least 4.5:1.

### Lists and headers

`li({…})` · `.li`. Options: `lead` (raw HTML for the leading slot, e.g. `withBadge(av('Brian', 40), 'car')`), `icon` + `iconBg` (Settings tile; `iconNeutral:true` for the single-colour style), `plainIcon`, `img` (44 thumb; `imgLg:true` for 72), `avatar` (40; `avatarBadge` for a corner icon), `title`, `sub`, `value`, `value2:[big, small]` (two-line trailing value like "6 / min"), `rank`, `chev`, `sw`, `check`, `right`, `top:true` (top-aligned), `danger`, `go`.

- Padding 12 16, min 44, inset hairline separators only (`.img-rows`, `.av-rows`, `.ico-rows`, `.thumb-rows` set the inset).
- **No more `li(...).replace('<div class="grow">', …)`.** Use `lead`.
- Icon tiles: one colour per list. Prefer `plainIcon` or `iconNeutral`; no rainbow.

`grp(rows, {head, foot, cls, bigHead, style})` · `.grp`: r12 on `--card` / `--surface-alt` / `--card-raised`. `style` is for margins only.

**Section headers, two styles only:**

1. **Section** (Title 2): `shelfHead(t, see, go)` or `secHead(t, {see, go, sub})`, and `grp(…, {head, bigHead:true})`. Feed shelves and page sections.
2. **Group** (Footnote, muted): `grp(…, {head})` or `secHead(t, {level:'group'})`. Above grouped lists.

Retire `placeSecH`, `.dz-q`, `.dz-fh`, `.dz-day`, `obNav` headings and hand-placed `hl` headers.

### Cards (three kinds)

| Kind | Helper | Class | Use |
| --- | --- | --- | --- |
| Plain | `kitCard(inner, {pad:'dense'\|'flush', sel, lead, go})` | `.card` (`.fcard` is the same) | Feed cards, plan cards, chip-in, pinned bar. r16, padding 16, no shadow |
| Tinted (callout) | `callout({icon, title, body, tone, action})`; `tillyLine(t, {card:true})` | `.callout` | Notes, privacy locks, Tilly's why. Tones `pri ok wn er tilly` or neutral. r12 |
| Hero | `kitCard(inner, {hero:true, raised:true})`, `.wpass` | `.card.hero` | Booking pass, drop card, poster card over a photo. r24 |

Inside a card: `hr()` for a divider. `lead:true` outlines the leading vote option. Stats: `stats([[v, label, icon], …], {tiles})` (`.stats`, `.stat`), one number style. (The kit helper is `kitCard` because `screens-ops.js` already has a `card()`; G5 renames it.)

### Sheets

`sheetHead({title, sub, left:'close'|'back'|'', back, right, rightGo})`: grabber, close **always on the left**, centred title, one plain action or a spacer on the right. `.sheet` (`.grouped` for list sheets) picks its colour from `--sheet`, and the dock inside a sheet fades into it (defined once here; remove the override in `styles-discover.css`).

### People

| Helper | Use |
| --- | --- |
| `av(name, size)` | Photo avatar. Sizes 20, 24, 28, 32, 40, 48, 64, 96 |
| `avStack(names, size, {max, out, ring, more})` | Faces in a row, "+N" in the same circle |
| `ringAv(name, state, size, label)` | Ring status: `in` green, `wait` dashed. `maybe` and `out` only on your own private view |
| `ringCount(n, label, size)` | "+1 · Waiting" bubble in the same row (counts, no names) |
| `withBadge(lead, icon, bg)` | Corner icon on an avatar or tile (one place: replaces `stAv`) |
| `crewIn(stage)`, `crewCounts(stage)` | Faces of who is In, "4 in · 1 waiting", the In names. Reads `FRIDAY` |

**Privacy rule (spec 11 and GD-10):** on shared screens only In is shown by name. Maybe, Pass, Can't and No reply are counts only. No down arrows or "last place" for anyone but yourself (MOTION-AND-PLAY "No shame").

### Progress, steps and time

| Helper | Use |
| --- | --- |
| `barProgress(f, style, {tone, size:'md'})` | Bar 4 (6 for md); tones `ok wn er ink` |
| `barSeg(n, of, {tone, size})` | Segments: onboarding steps, weekly cap |
| `tally([in, maybe, pass])` | Vote tally, counts only |
| `ringProgress(f, {size, stroke, tone, inner})` | Ring (Level, Challenges). No glow |
| `stepBar(cur, {steps, locked})` | **The one step bar.** Default `PLAN_STEPS` = Picks, It's on, Booked (Simple mode). Full Huddle: `PLAN_STEPS_FULL` = Time, Suggest, Vote, Decided, Book. Steps may be `[label, sub]`. `locked` for the level ladder. Organiser screens only; friends don't see a pipeline |
| `planSteps(steps, cur)` | Old name, same component |
| `countdown('Picks close 6pm', '2h 18m', {tone})` | One inline line. Never boxed digits |
| `spinner(size)` | One spinner |

### Ratings and freshness

- `starRow(n, size)`: display stars in **ink**, halves supported. Sizes 11, 13, 15.
- `starInput(n)`: the tappable Take input, Cobalt, 40.
- `srcRating(val, src, count)`: "★ 4.6 Google (1.2k)". Never blended.
- `ratingCells([[v, src, count], …])`: ratings by source as cells.
- `freshLine(when, src, {tone:'wn', onPhoto})`: freshness and source in one small line. **Only on Place, Ask and Trending.** A card has a name, one meta line and one social or rating line.

### Tilly

`tillyLine(text, {card})`: the one Tilly line. 28 avatar, Subheadline 15 in `--text-2`; bold words in ink. `card:true` puts it on the soft Jacaranda note. Replaces the 13, 15 and 17px versions on It's on, Booking, Ask and first-run home. Chat: `.bub-in`, `.bub-out` (Cobalt in both themes), `composer({placeholder, chips})` (replaces `.pl-compose` and `.gm-compose`).

### States

| Helper | Use |
| --- | --- |
| `emptyState({icon, title, body, action})` | Centred: 64 icon disc, Title 3, one line, one button. Brand voice ("Nothing planned. Yet.") |
| `inlineEmpty(t, {icon, link})` | Empty inside a card or list |
| `errorState({title, body, retry})` | Same layout, amber disc, "Try again" |
| `offlineBar(t)` | "You're offline. Showing what was saved at 6:12pm. Retry" |
| `skeleton('row'|'card'|'shelf'|'text', {n})` | Loading blocks with a shimmer (off in shots and under Reduce Motion) |
| `toast(t, {icon, action, top})` | Dark pill above the tab bar: "Saved to Want to go · Undo" |
| `ph(null)` | "No photo yet" tile |

Each main tab should show one loading and one empty or error state somewhere in the board.

### Desktop

- `table({cols:[[label, 'n'?], …], rows, sel})` · `.tbl`: cells 14px, first cell semibold, rows 48 (56 with a sub-line `.s`), headers 12 semibold sentence case, numeric columns right-aligned and tabular, selected row soft Cobalt (no side stripe).
- Buttons: the same capsules (`size:'sm'` in tables and toolbars, `kind:'ghost'` for quiet actions). Search: `searchField({size:'desk'})` with `kbd('/')`. Switch: `toggle(on, {size:'sm'})`. Checkbox: `check(on, {shape:'square'})`.

## The Friday dinner storyline (`FRIDAY` in kit.js)

One source of truth, so screens stop contradicting each other. Read from it; don't retype it.

| Fact | Value |
| --- | --- |
| Plan | Friday dinner, Amani's crew, organiser Amani (the app user) |
| Place | Saffron Yard (runner-up Lantern House), Fri 5 Dec, 8:00pm, table for 5, table 12, code PLN-48K2, no deposit, free cancellation until 4pm Fri |
| Crew | Amani, Wanjiru, Kamau, Brian, Achieng |
| Picks open (before 6pm) | 4 in: Amani, Wanjiru, Kamau, Achieng. 1 waiting (count only). Picks: Saffron Yard 3, Lantern House 1. Closes 6pm, 2h 18m left |
| Full Huddle | 4 of 5 voted. Saffron Yard: In Amani, Wanjiru, Kamau; 1 maybe, 0 pass. Lantern House: In Achieng; 1 maybe, 2 pass |
| It's on (6pm) | Brian said In at 5:40pm, so all 5 are in. "Everyone's in." Why: most In picks, fits all 5 diets |
| Square up | Bill KSh 14,600, paid by Wanjiru, split by 5 = **KSh 2,920 each**; she gets back KSh 11,680. Paid: Kamau (M-Pesa 10:42pm), Brian (10:51pm). Achieng: waiting for her PIN. You: not paid yet |

## Guard rails

`check-kit.sh` counts, per file: px font sizes, hex colours, px radii, raw palette tokens, inline styles for margin/font/colour/background, local rules that restyle kit classes, type under 12px, and screen files that redeclare a kit name (which would stop the page loading). `--list` prints every line; `--strict` fails. Baseline at G0 (2 Dec): 152 · 17 · 95 · 65 · 540 · 31 · 27 · 0.

## Migration: local class → kit component

Built from the drift tables in audits 00 to 05. Find your file, swap, delete the local rule, re-shoot light and dark.

### screens-ios.js, screens-rest.js, screens-android.js, screens-web.js (G1, G2)

| Local | Kit |
| --- | --- |
| `<div class="ov">` inside `.seg` (plans, square-up) | `seg(['Plans','Crews'], 0)` (the `.ov` class is the photo overlay; this is why no segment showed) |
| `whoIn()`, `ringAv(…, 'maybe' / 'wait')` on shared screens | `crewIn(stage)`, `ringAv` In only + `ringCount` |
| Square-up people and amounts | `FRIDAY.bill` |
| `placeSecH`, `grp-h` + shelf title on one page | `secHead()` / `grp(…, {head})` |
| `sheetBehind`, `stepHead` | keep `sheetBehind` (move to kit later); `sheetHead({title, left, back})` |
| Hero photos with 3+ lines | `ph(…, {scrim:'strong'})`; web heroes `{scrim:'side', both:true}` |
| Inline 15px stars (`screens-ios.js:30`), Take's 40px stars | `starRow()`, `starInput()` |
| Activity `tile()` / rest `row()` with `withBadge` | `li({lead, top:true})` |
| Rainbow icon tiles (Me, Settings, streak, level) | `li({icon, iconNeutral:true})` or `plainIcon` |
| `li(...).replace('<div class="grow">', …)` | `li({lead})` |
| `grp-h"` replace hack | `grp(…, {style})` |
| Booking code `.hl.mono` | `codeText()` |
| Tilly text at 13/15/17 | `tillyLine()` |
| Phone screen field | `phoneField()`; code screen `otp()` |
| `.m3-*` | stays (Android). `RF()` → not needed, `.droid` sets the family |
| `.safari` | kit fixed (solid base) |

### screens-discover.js / styles-discover.css (G3)

| Local | Kit |
| --- | --- |
| `bd()`, `B.*`, `.dz-b` (+ tones) | `tag(t, {tone, size:'sm'})` |
| `badges()`, `.dz-badges` | `tags()`, one tag per row |
| `rate()`, `.dz-rate` | `srcRating()` |
| `fresh()`, `.dz-fresh` | `freshLine(…, {tone:'wn'})` |
| `stars()`, `.dz-stars` | `starRow()` |
| `.dz-srcs` | `ratingCells()` |
| `.dz-list`, `.dz-row(.sm)`, `.dz-sev`, `.dz-dish`, `.dz-rev`, `rrow/erow/nrow` | `grp()` + `li({img, imgLg, top, right})`; reviews in `kitCard` |
| `.dz-day`, `.dz-q`, `.dz-fh` | `secHead()` / `grp(…, {head})` |
| `.dz-mseg`, `.dz-tog`, `.dz-seg` | `seg(…, {size:'sm'})` |
| `.dz-steps`, `obNav()` | `barSeg(n, of)` in `nav({right})` |
| `.dz-pc`, `.dz-tile`, `.dz-ptile`, `.ck` | `tile()` / `tiles()` (`.ck` is now the kit's select badge) |
| emoji in `ALG` / `AL` | `tile({allergen})`, `allergenIcon()` + the drawn set |
| `.chip.sm` (defined here and in night) | kit `chip(…, {size:'sm'})`; delete the local rule |
| `.dz-slider`, `.dz-step` | `slider()`, `stepper()` |
| `.dz-note` | `callout()` |
| `.dz-mapbox` | `.minimap.tall` |
| `.dz-maptag`, `.dz-ci` | `tag(…, 'glass')`, `gb(…, {onPhoto, size:'sm'})` |
| `.dz-coll` | `.coll` |
| `.dz-card`, `ccard()` | `pcard()` |
| `.dz-save` | `gb('bookmark-simple', '', {size:'sm'})` (44 hit) |
| `.dz-date` | one date tile (add to kit when G3 settles it) |
| `.dz-al` (+ `.pop` collision) | `tag(…, {size:'sm', square:true})`; never use the class `pop` |
| `.dz-sig`, `status()`, `.dz-why`, `friends()` | `statusText(…, {dot})`, `li` sub line |
| `.dz-reply` | `callout()` |
| `.dz-top` | `nav()` + `searchField()` |
| `.sheet .dock` override | delete (kit does it) |
| `.dock .note i` | delete (kit does it) |

### screens-plan.js / styles-plan.css (G4 plan)

| Local | Kit |
| --- | --- |
| `plSteps`, `.pl-steps` | `stepBar(cur, {steps})` |
| `plRing`, `plWho`, `.pl-ring`, `.pl-who`, `.pl-count` | `ringAv` (In) + `ringCount` |
| `plClock`, `.pl-clock` | `countdown()` |
| `plStars` (amber) | `srcRating()` / `starRow()` (ink) |
| `plSeal`, `.pl-badge` | `seal()`, `statusText()` |
| `.pl-meta` | `li` sub / `.pc-sub` |
| `.pl-live` | `tag(…, 'live')` |
| `.pl-wait`, `.pl-tally`, `.opt-bar` | `barProgress()`, `tally()` |
| `.pl-card`, `.pl-consent`, `.pl-vcard`, `.pl-tcard`, `.pl-poll` | `kitCard()` (`lead:true` for the leader) |
| `.pl-why`, `.pl-lock` | `callout({tone:'tilly'})` / `callout({tone:'pri', icon:'lock-simple'})` |
| `.pl-choice` + `plRadio` | `choice()` |
| `.pl-tiles`, `.pl-tile` | `tile()` |
| `.pl-slider` (twice) | `slider({range})` |
| `.pl-travel` | `chips` sm |
| `.pl-stats` | `stats()` |
| `.pl-fav`, `.pl-try` | `pcard` shelf, `li({img})` |
| `.pl-check`, `.pl-add` | `check()`, `li({right: btn(…, {size:'sm'})})` |
| `.pl-chathead`, `.pl-pin` | `nav()` + `kitCard` strip |
| `.pl-compose` | `composer()` |
| `.pl-sys` | `tag()` centred, grey, colour only on the icon |
| `.pl-code` | `codeText()` |
| `.pl-added` remove x | `withBadge` with a 44pt hit area |
| `.chip.pl-x`, `.chip.pl-addchip`, `.chip.on.pl-cap` | `chip({x})`, `chip({add})`, `chip({on})` |
| inline `chip` `height:30px` | `chip(…, {size:'sm'})` |
| `.pl-spin`, `.sp-dot` | `spinner()` |
| `.pl-stage`, `.pl-conf` | stay local (decide moment). No confetti here (twice-only rule) |

### screens-game.js / styles-game.css (G4 play or G6)

| Local | Kit |
| --- | --- |
| `gmRing`, `.gm-ring` | `ringProgress()` (no glow) |
| `.gm-hero`, `.gm-dropcard` | `kitCard(…, {hero:true})` |
| `.gm-tip`, `.gm-dropin`, `.gm-proof`, `.gm-next` | `callout()` (Cobalt or neutral, never Jacaranda) |
| `.gm-live`, `.gm-streakcard`, `.gm-chcard`, `.gm-week` | `kitCard()` |
| `gmXP`, `.gm-xp` | `tag('+120 XP', {tone:'pri', icon:'lightning'})` |
| `.gm-reward` | `statusText(…, {tone:'pri'})` |
| `gmStamp`, `.gm-stamp` | kit `.stamp` (earned / not yet) |
| `.gm-tick` | `check(true, {done:true})` |
| `.gm-rank`, `gmMove` | `li({rank})`; arrows only on your own row, only up |
| `.gm-count`, `.gm-dstreak` | `countdown()`, `tag()` (no Figtree, no boxed digits) |
| `gmReact`, `.gm-react`, `.gm-cheer` | `chip(…, {react:true, icon, count, on})` |
| `.gm-compose` | `composer()` |
| `.gm-newpill`, `.gm-lvlchip`, `.gm-newdot` | `btn(…, {size:'sm'})` floating, `gb(…, {pill})`, `countBadge()` |
| `.gm-ladder` | `stepBar(cur, {steps, locked})` |
| `.gm-confetti`, `.gm-flame`, `.gm-wrap`, `.gm-podium`, `.gm-stamp-stage` | stay local; no infinite loops, run once on the trigger |

### screens-night.js / styles-night.css (G4 night or G6)

| Local | Kit |
| --- | --- |
| `chip.sel` | `chip({on})`; delete the local `.chip.sel`, `.chip.add`, `.chip.sm` |
| `.tag.maybe`, `.tag.er`, `.tag i` | in the kit now; delete the local rules |
| `.av-wrap .st` rules | in the kit now; delete |
| `.n-field` | `field()` / `phoneField()` |
| `.n-steps` | `stepBar(cur, {steps:[[label, sub], …]})` |
| `.n-opts`, `.n-opt`, `.n-rsvp` | `tiles()` with `tile({value, label})` |
| `.n-radio`, `radio()` | `li({check:true})` |
| `.n-week`, `.n-bar` | `barSeg()`, `barProgress(…, {size:'md'})` |
| `stAv()` + `li().replace` | `li({lead: withBadge(...)})` |
| `stars()` (unused) | delete; `starRow()` |
| `.n-eta` | `li({value2:['6','min']})` |
| `.n-card`, `.n-pass`, `.n-stats`, `.n-tiles`, `.n-tile` | `kitCard()`, `.wpass` / `kitCard({hero})`, `stats()` |
| `.n-quote` | `callout({icon:'quotes'})` (no side stripe) |
| `.n-disc` | `emptyState` disc |
| `.n-slider`, `.n-scale` | `slider({ticks})` |
| `.n-mic` | `btn('', {icon:'microphone'})` (no halo) |
| `nbar()` | `sbar(onPhoto, time)` |
| `nBehind()` | `sheetBehind()` |
| `.wa*` | stays (WhatsApp mock, exempt) |

### screens-ops.js / styles-ops.css (G5)

| Local | Kit |
| --- | --- |
| `.ops .btn` (36, r10), `.btn.lg`, inline claim CTA | delete; `btn(…, {size:'sm'})`, `{size:'md'}`, `.btn.full`. Ghost and danger are kit variants now |
| `ob()` | `btn()` |
| `.o-oc`, `oc()` | `tag()` (`.in` → `pri`, `.ti` → `tilly`) |
| `.o-kbd` | `kbd()` |
| `.o-fchip` | `chip(…, {size:'sm', count})` |
| `.o-in-f` | `searchField({size:'desk'})` |
| `card()`, `.o-card`, `.o-ch`, `.o-cb` | `kitCard(…, {pad:'flush'})` with a header row; rename the local `card()` |
| `.o-stat` | `stats({tiles:true})` |
| `.o-bar`, `.o-meter`, `meter()` | `barProgress()` + `.tnum` value |
| `.o-ck .o-bx`, `.o-cbx` | `check(…, {shape:'square'})` |
| `.o-src`, `src()` | `statusText()` |
| `.o-osw` | `toggle(on, {size:'sm'})` |
| `.o-stars`, `stars()` | `starRow()` |
| `.o-cd`, `cdown()` | `countdown()` |
| `.o-otb` | `table()` / `.tbl` (sentence-case 12px headers, 48/56 rows) |
| `.o-fld .o-val` | `field({size:'sm'})` |
| `textarea.o-ta` | `field({multiline:true, focus})` |
| `.o-muted-box`, `.o-note`, `.o-script` | `callout()` |
| `.o-qi.sel`, `.o-otb tr.sel` side stripes | full-row `--primary-soft` |
| `.o-n.hot` red counts | `countBadge(n, 'neutral')` unless late |
| grey initials (Ravi, Faith) | `av(name)` with a stand-in portrait |
| `.o-side`, `.o-top` shell, `.o-menu-pg` | stay local (console shell, paper menu) |

### Kit's own retired parts

| Old | New |
| --- | --- |
| `factBadge()`, `.bdg` | `tag()` |
| `vLabel()`, `.vl` | `statusText()` (vLabel stays for Ask's three labels) |
| `.tk-chips` | `chip(…, {size:'sm', count})` |
| `.cdown` box | `countdown()` |
| `.opt-bar` | `barProgress(…, {tone:'ok'})` |
| `.fcard` | `kitCard()` |
| `.step` numbered rows | `li({lead})` |
| `planSteps()` | `stepBar()` |

## Known screen issues left for the groups

The kit does not fix these; they live in screen files.

- `plans` and `square-up`: the segment uses `class="ov"`. Use `seg()`.
- Privacy leaks: plan-home, its-on, booked (`whoIn`), square-up, huddle, vote-list, deciding show Maybe or Can't by name. Use `crewIn()` and `FRIDAY`.
- Crew board ranks everyone with down arrows (MOTION-AND-PLAY "No shame").
- Web hero text over white tablecloths: pass `scrim:'side', both:true`.
- `.chip.sm`, `.chip.sel`, `.sheet .dock`, `.tag.er/.maybe`, `.av-wrap` are still restyled by local sheets; delete those rules when migrating (guard rule 6).
