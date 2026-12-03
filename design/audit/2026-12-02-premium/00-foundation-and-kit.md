# Prototype v2: foundation and kit audit

2 Dec 2026. Scope: the design foundation of `design/prototype-v2/` (tokens, type, controls, components, kit). Brief for the fixer. Screen-by-screen notes are in the sibling files `02-` to `05-`.

Read for this audit: `README.md`, `tokens.css`, `styles.css`, `kit.js`, the five `styles-*.css`, every `screens-*.js`, `brand/v2/tokens.json`, `brand/v2/BRAND-V2.md`, `MOTION-AND-PLAY.md`, `index.html`. Shots looked at (light and dark mixed, 26): tonight, place, filters, vote-list, search, take, party-new, running-late, streak, crew-board, diet, allergies, admin-queue, plan-chat, invite, submit-event, settings, square-up, reviews, availability, menu, event, level, booking, profile, tonight-feed2, venue-listing, feed-live, web-place, ask.

Line numbers are for the files as of commit `59b2c21` plus today's uncommitted screens. `file:line` points at the rule or the helper.

---

## 1. Verdict

1. **About 6.5 out of 10 for premium today.** The 37 core screens (Today, Place, booking, settings, square up) are close to Apple-grade. The 53 screens added today read as five apps sharing a colour palette.
2. **Six component dialects.** There are 7 star ratings, 6 step indicators, 4 sliders, 5 radio styles, 9 badge classes and 12 ways to show "selected". Six designers rebuilt the same parts. Each one is fine alone; together they look cheap.
3. **Small type is off the scale.** The screens mostly use the type classes, but the CSS has about 100 hand-written `font:` rules at 9 to 13px, with weights 500, 700 and 800. Many also miss their letter-spacing, so they inherit the body's −0.43px and look cramped. Figtree leaks into small UI (14 to 20px).
4. **Badge overload is back, and dark mode has no surface ladder.** Place, search, event and web place show 4 to 6 badges per item, which breaks the README's "one tag per card". In dark mode a card can be `--surface`, `--surface-2`, raw `grey-800` or raw `grey-900`, depending on the file.
5. **Spacing has no system.** There are 1,000 inline `style=""` attributes, 449 of them `margin-top`, with 17 different values. Space tokens are used twice in the whole prototype. Radii are typed as numbers in 37 sizes.

---

## 2. Type

### 2.1 What the tokens say

`brand/v2/tokens.json` → `tokens.css:76–103`. These are Apple Dynamic Type "Large" defaults:

| Token | Size / line | Weight | Family |
| --- | --- | --- | --- |
| display-xl | 48/52 | 800 | Figtree |
| display | 34/40 | 800 | Figtree |
| large-title | 34/41 | 700 | ui-title (SF Pro Display) |
| title-1 | 28/34 | 700 | ui-title |
| title-2 | 22/28 | 700 | ui-title |
| title-3 | 20/25 | 600 | body (SF Pro Text) |
| headline | 17/22 | 600 | body |
| body-lg | 17/22 | 400 | body |
| callout | 16/21 | 400 | body |
| body (Subheadline) | 15/20 | 400 | body |
| label | 15/20 | 600 | body |
| footnote | 13/18 | 400 | body |
| caption | 12/16 | 400 | body |
| overline | 13/18 | 600 | body (sentence case, not caps) |

The screens follow this well: about 680 uses of the type classes (`fn` 316, `hl` 93, `sb` 87, `cp` 84 and so on). The drift is in the stylesheets.

### 2.2 Off-scale sizes, weights and families found

Exempt and not listed: device chrome (`.sbar`, `.kbd`, `.phone`), the WhatsApp mock `.wa*` (`styles-night.css:107–145`, it copies WhatsApp's look on purpose), the scanned-menu mock `.o-menu-pg` (`styles-ops.css:165–171`, Georgia on purpose), and the gallery chrome in `index.html`.

**Sizes that do not exist in the scale**

| Size | Where |
| --- | --- |
| 9px | `styles-ops.css:112` `.o-ev sup` 700 |
| 10px | `styles.css:127` `.tab` 600 (Apple's tab label, keep it as a token); `styles-discover.css:51` `.dz-date b` 700 caps; `styles-plan.css:137` `.orb .v` 700; `styles-plan.css:218` `.pl-added .org` 600; `styles-game.css:32` `.gm-weeks .l` 500; `styles-game.css:107` `.gm-dstreak span` 600 |
| 10.5px | `styles-ops.css:146` `.o-wa .o-tm` |
| 11px | `styles.css:421` `.bdg.sm` 600; `styles.css:450` `.steps .s` 500; `styles-plan.css:9` `.pl-steps .l` 600; `styles-plan.css:29` `.pl-who .s` 500; `styles-plan.css:93` `.mkl` 600; `styles-plan.css:94` `.pl-ticks` 500; `styles-plan.css:229` `.pl-slider .tk` 500; `styles-ops.css:12` `.o-sec` 600 caps; `styles-ops.css:50` `.o-kbd` 600 mono; `styles-ops.css:68` `th` 600 caps; `styles-ops.css:104` `.o-alg` 700; `styles-ops.css:147` `.o-who` 600; `styles-game.css:166` `.gm-newdot` 700; `styles-game.css:178` `.gm-ladder .s` 500; `styles-game.css:194` `.bars b` 600 |
| 11.5px | `styles-discover.css:4` `.dz-b` 600, letter-spacing −.1 |
| 14px | `styles.css:231` `.seg>div` 500; `styles.css:288` `.step .sn` 600; `styles-discover.css:109` `.chip.sm`; `styles-night.css:62` `.chip.sm`; `styles-plan.css:110` `.pl-vote` 600; `styles-plan.css:204` `.pl-poll .op` 600; `styles-ops.css:13` `.o-it` 500; `styles-ops.css:44` `.ops .btn` 600; `styles-game.css:126` `.gm-react` 600; `styles-game.css:149` `.gm-newpill` 600; `styles-game.css:153` `.gm-lvlchip` 700; `screens-ops.js:431` inline 14/19; `screens-ops.js:474` inline |
| 26px | `styles.css:303` `.code span` 600 |
| 40px | `screens-ops.js:294` `.dsp` forced to 40/44 |
| 56px | `styles-game.css:25` `.gm-hero .dsp` forced to 56/56 |

**On-scale sizes with the wrong weight or line height** (these should be a token, not a hand-written rule)

| Should be | Hand-written instead |
| --- | --- |
| caption 12, weight 600 (new "caption-em") | `styles.css:153` `.tag` 600 12/1; `:196` `.avs .more`; `:436` `.vl` 600 12/16; `:446` `.rav .n` 600 12/15; `styles-plan.css:28, 55, 72, 191, 196, 216`; `styles-ops.css:15, 34, 85, 128, 173`; `styles-game.css:79, 101`; `styles-discover.css:135` (500) |
| caption 12, weight 700 or 800 (too heavy at this size) | `styles-plan.css:7` 700, `:67` 700 with +0.2 tracking, `:125` 800; `styles-game.css:65` `.gm-xp` 700, `:89` 700 |
| footnote 13, weight 600 (the `overline` token) | `styles.css:327` `.pin .pb`; `styles-discover.css:38, 69`; `styles-plan.css:37`; `styles-game.css:172` |
| footnote 13, weight 500 or 700 | `styles.css:413` `.bdg` 500; `:479` `.tk-chips` 500; `styles-discover.css:80, 111` 500; `styles-ops.css:52` 500, `:132` 700, `:159` 700; `styles-plan.css:34` `.pl-clock` 700; `styles-discover.css:52` 700 |
| subheadline 15 | `styles.css:238` `.chip` 500 15/1 |
| headline 17 | `styles-night.css:22` `.n-eta` 600 17/1, −0.3 tracking |
| 15 to 16 bold numbers | `styles-plan.css:31` `.pl-count` 700 15; `styles-plan.css:224` `.pl-code` 700 16 with +1px tracking; `styles-discover.css:124` `.dz-step b` 600 16; `styles-game.css:97` `.gm-rank .n` 700 15 |
| a "stat number" style (does not exist yet) | `styles.css:432` `.rsrc .v` 700 20/24; `styles-night.css:34` `.n-opt b` 700 22/1; `styles-night.css:71` `.n-stats b` 700 22/26 (body family); `styles-discover.css:145` `.dz-srcs .num` 700 24/1.1; `styles-ops.css:63` `.o-stat .o-v` 700 24/30; `styles-ops.css:161` `.o-big` 700 22/26 |

**Figtree in small UI** (brand rule: "Never for body text or small UI")

`styles-game.css:20` `.gm-flame-n` 800 20px; `:107` `.gm-dstreak b` 800 20px; `:118` `.gm-wrap .lbl` 800 15px; `:142` `.gm-react .plus` 800 14px; `:162` `.gm-count` 800 15px.

**Family written by hand**

- Roboto Flex is typed into 14 rules instead of a token: `styles.css:84, 86, 347, 348, 350, 354, 358, 360, 364, 488, 491` and the `RF()` helper `screens-android.js:6`.
- Georgia in `styles-ops.css:165–171` (exempt: a photo of a paper menu).

**All caps** (brand: "v2 drops the all-caps overline")

`styles-ops.css:12` sidebar section labels; `styles-ops.css:68` table headers; `styles-discover.css:51` date tile month; `screens-discover.js:336` the event hero line is typed in capitals ("SAT 6 DEC · 4PM – 11PM").

**Letter-spacing lost**

`.scr` sets `letter-spacing:var(--ls-body-lg)` (−0.43px, `styles.css:68`). The `font:` shorthand does not reset letter-spacing. So every rule that sets a smaller size without its own tracking inherits −0.43px. At 11 to 13px that is far too tight, and it is a main reason small labels look cheap. Examples: `styles.css:150` `.dock .note`, `:153` `.tag`, `:173`, `:181` `.pcard .mt`, `:206` `.grp-h`, `:208` `.grp-f`, `:213` `.li .sub`, `:231` `.seg`, `:238` `.chip`, `:267` `.vb`, `:327` `.pin`, `:434` `.rsrc .s`, `:447` `.rav .st`, `:472` `.kv .k`, `:482` `.hrs`. All five local sheets have the same problem (for example `styles-plan.css:51` `.pl-meta`, `styles-night.css:56` `.n-scale`, `styles-ops.css:62` `.o-stat .o-k`).

**Fake weights by class**

`.semi` and `.bold` are added to type classes about 140 times (`fn semi` 22, `fn pt semi` 17, `sb semi` 7, `cp semi` 2, `t3 bold` 2). They are fine as an emphasis, but each one should be a named style so the weight is the same everywhere.

### 2.3 The type scale to enforce

**Families**

| Family | Where | Never |
| --- | --- | --- |
| System UI: SF Pro on iOS, Mac and web on Apple devices; Roboto Flex on Android; system-ui elsewhere (`--font-body`, `--font-ui-title`) | Everything that is interface: titles, lists, buttons, chips, tags, numbers in cards | Writing a family name in a component rule |
| Figtree 700/800 (`--font-display`) | Brand moments only: welcome, "Everyone's in.", "It's on.", "You're booked.", the big money number (Square up), the hero number on Streak, Level and Stamp earned, Stamp labels, marketing | Anything under 28px. Counts, chips, XP, timers, ranks |
| Mono (`--font-mono`) | Codes people read out or type: booking code, plan code, keyboard hints on the desktop | Prices, times, counts (use tabular figures instead) |

On Android, set the family once in a scope, not in each rule. `build-tokens.py` should emit a `.droid{...}` block that re-declares `--font-body`, `--font-ui-title` **and every `--t-*`**. A custom property that uses `var()` is resolved where it is declared (`:root`), so changing `--font-body` alone on `.droid` does not change `--t-body`.

**Styles** (keep the 14 tokens, add 5, ban everything else)

| Class | Token | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- | --- |
| `.dxl` | display-xl | 48/52 | 800 Figtree | −1.4 | It's on, the money number, hero numbers (Streak, Level) |
| `.dsp` | display | 34/40 | 800 Figtree | −0.8 | Onboarding headlines, celebration titles |
| `.lt` | large-title | 34/41 | 700 | +0.4 | Top of tab screens |
| `.t1` | title-1 | 28/34 | 700 | +0.36 | Page titles under a nav bar, sheet heroes |
| `.t2` | title-2 | 22/28 | 700 | +0.35 | Shelf titles, card heroes |
| `.t3` | title-3 | 20/25 | 600 | +0.38 | Section titles in a page |
| `.hl` | headline | 17/22 | 600 | −0.43 | Row titles that need weight, card titles, buttons |
| `.bd` | body-lg | 17/22 | 400 | −0.43 | List row titles, reading text, fields |
| `.co` | callout | 16/21 | 400 | −0.31 | Chat bubbles on web, quoted text |
| `.sb` | body (Subheadline) | 15/20 | 400 | −0.23 | Second lines, chips |
| `.lb` | label | 15/20 | 600 | −0.23 | Small buttons, segmented (selected) |
| `.fn` | footnote | 13/18 | 400 | −0.08 | Meta lines, group footers |
| `.fn-em` **new** (rename `overline`) | footnote-em | 13/18 | 600 | −0.08 | Group headers that need weight, pins, small links |
| `.cp` | caption | 12/16 | 400 | 0 | Freshness lines, under-avatar status |
| `.cp-em` **new** | caption-em | 12/16 | 600 | 0 | Tags, badges, under-avatar names |
| `.cp2` **new** | caption-2 | 11/13 | 400 and 600 | +0.06 | Step labels, slider ticks, table headers on desktop. Nothing smaller except the tab label |
| `.tab-l` **new** | tab | 10/12 | 600 | +0.1 | Tab bar labels only |
| `.num` **new** | stat | 22/28 | 700 ui-title, tabular | +0.35 | Every stat number in a card or tile (ratings by source, party stats, minutes late, admin stats) |
| `.num-lg` **new** | stat-lg | 28/34 | 700 ui-title, tabular | +0.36 | A single big stat in a card (level "7" in the ring, crew board points) |

Rules:

1. Weights allowed: 400, 600, 700 (titles and `.num` only), 800 (Figtree only). No 500 on iOS or web. Android may use 500 for M3 labels only.
2. Every `font:var(--t-x)` in CSS comes with `letter-spacing:var(--ls-x)`. Better: components use the classes, or a `@layer` mixin rule; add a grep check (section 6.4).
3. Numbers that change (prices, counts, times, scores) always get `.tnum`.
4. Line height `/1` is allowed only inside fixed-height controls (chips, tags, buttons).
5. Sentence case everywhere, including the desktop console.
6. Give `title-3` the display family (`--font-ui-title`). SF Pro switches from Text to Display at 20pt; on the web it has to be asked for.

---

## 3. Fields and controls

### 3.1 Inventory

| Control | Variants found (file:line) | Differences |
| --- | --- | --- |
| Text field | `.field` `styles.css:300` (52h, r12, fill); `.n-field` `styles-night.css:80` (label inside, no fixed height, padding 8 14); `.o-fld .o-val` `styles-ops.css:120` (32h, r8); `.o-in-f` `styles-ops.css:56` (36h, r10); `textarea.o-ta` `styles-ops.css:182` (r10, always-on focus ring) | 4 heights, 4 radii, 3 label patterns, only one has a focus state, none has error/disabled except `.o-fld.low` |
| Search | `.search` `styles.css:119` (40h pill); `.search.glass` `:122` (48h); `.dz-top .search` `styles-discover.css:108` (repeats 40); `.m3-search` `styles.css:348` (56h, M3, fine); `.o-in-f` used as search `screens-ops.js:40` (36h, r10, not a pill); web search `screens-web.js` (uses `.search`) | Desktop search is a different shape from the app's |
| Compose bar | `.pl-compose .fld` `styles-plan.css:209` (38h pill, surface + hairline); `.gm-compose` `styles-game.css:145` (48h pill, shadow); Tilly field in `screens-rest.js` (uses `.search`); `.wa-in-bar` (exempt) | 3 heights, 2 styles; send button 38 |
| Code entry | `.code` `styles.css:302` (48x58, 600 26px) | One, fine; font off-scale |
| Select | Settings rows with value and chevron (`li({value, chev})`); inline "best match ⌄" (`screens-discover.js`, text + caret) ; `Category: all ⌄` in ops | Fine; needs one inline "menu" style |
| Stepper | `.dz-step` `styles-discover.css:122` (34x30 cells, pill) | Only one; not in the kit |
| Slider | `.dz-slider` `styles-discover.css:119` (6px track, 28 knob); `.pl-slider` `styles-plan.css:88` and again `:228` (6px track, 24 knob, range); `.n-slider` `styles-night.css:51` (4px track, 28 knob, ticks) | 2 track heights, 2 knob sizes, 3 knob shadows, labels 11/500, 11/600, 12/400 |
| Switch | `.sw` `styles.css:225` (51x31, green); `.o-osw` `styles-ops.css:137` (40x24) | Desktop size is fine but should be `.sw.sm` |
| Segmented | `.seg` `styles.css:230` (36 total, 500 14px); `.dz-seg` `styles-discover.css:65` (13px); `.dz-mseg` `:79` (32 total, 500 13px); `.dz-tog` `:110` (32 total, 500 13px, icons); `.ptabs` `styles.css:464` (underline tabs, fine); `.m3-tabs` `:490` (Android, fine) | 3 copies of one control; thumb shadow typed 3 times |
| Chip | `.chip` `styles.css:238` (34h, 500 15); `.chip.sm` `styles-discover.css:109` (32h 14px) **and** `styles-night.css:62` (30h 14px), night wins because it loads later; inline 30h 13px `screens-plan.js:329`; `.chip.glass` `:241`; `.chip.sel` `styles-night.css:60` (primary-soft); `.chip.on.pl-cap` `styles-plan.css:104` (primary fill); `.chip.add` `styles-night.css:61` and `.chip.pl-addchip` `styles-plan.css:103` (same thing twice); `.chip.pl-x` `styles-plan.css:101` (removable); `.o-fchip` `styles-ops.css:52` (30h, 500 13); `.tk-chips` `styles.css:478` (28h, surface + hairline); `.gm-react` `styles-game.css:126` (36h/30h); `.gm-cheer` `:172` (32h/28h); `.m3-chip` `styles.css:488` (Android, r8, fine) | 5 heights (28, 30, 32, 34, 36), 3 selected colours |
| Checkbox and radio | `.pl-radio` `styles-plan.css:76` (Phosphor circle / check-circle 26px); `.n-radio` `styles-night.css:98` (22 ring, 7px inner dot: Android-style); `.o-ck .o-bx` `styles-ops.css:91` (22 round check); `.o-cbx` `styles-ops.css:162` (20 square r6); `.ck` `styles-discover.css:64` (22 badge on tiles); booking and invite use filled `check-circle` icons inline (`screens-ios.js`, `screens-plan.js`) | 5 looks for one idea; the dot radio is not iOS |
| Choice tile | `.dz-pc` `styles-discover.css:60`; `.dz-tile` `:69`; `.dz-ptile` `:84`; `.n-opt` `styles-night.css:32`; `.n-rsvp` `:76`; `.pl-choice` `styles-plan.css:78`; `.pl-tile` `:220` | 7 tiles, 4 selected looks |

### 3.2 The one spec for each

All sizes in pt/px at 1x. "Fill" is `--fill` (text at 6%), "fill-2" is text at 10%.

**Text field** `field({label, value, placeholder, helper, error, icon, trailing, multiline, disabled, focus})`

| Part | Spec |
| --- | --- |
| Height | 52 single line. Multi-line: min 96, grows, padding 14 16 |
| Shape | `--radius-md` (12), background `--fill`, no border at rest |
| Padding | 0 16; leading icon 20px `--text-muted`, gap 10 |
| Text | `bd` 17/22 `--text`; placeholder `--text-muted` |
| Label | Above the field, `fn-em` 13/18 `--text-2`, 6 below the label. Inside grouped lists use a Settings row instead (label left, value right) |
| Helper | Under the field, `fn` `--text-muted`, 6 above |
| Focus | `box-shadow: inset 0 0 0 2px var(--primary)`; caret `--primary` 2px |
| Error | `inset 0 0 0 1.5px var(--error)`, background `--error-soft`; helper turns `--error` with `warning-circle` fill 14px |
| Disabled | Text and icon `--text-muted`, background `--fill` at 60%, no ring |
| Dark | Same tokens. On a sheet, use `--fill-2` so the field still shows on the raised surface |
| Desktop | Same field at 40 high, `sb` 15/20 text, still r12 |

**Search field** `searchField({placeholder, value, size:'md'|'lg', glass, mic, clear, cancel})`

- md: 40 high, pill, `--fill`, padding 0 12, `magnifying-glass` 18, gap 8, text `bd` 17. Hit area 44.
- lg (over a map or photo): 48 high, `--glass` with `--glass-edge` hairline and `--shadow-md` (none in dark).
- With a value: text `--text`, clear button `x-circle` fill 18 `--text-muted`. When focused, a plain "Cancel" button (17, `--primary-text`) sits to the right.
- Desktop: same pill at 36 high, `sb` text, `/` key hint as `.kbd` inside on the right. Replace `.o-in-f`.

**Compose bar** `composer({placeholder, plus, send, chips})`

Glass bar at the bottom (`--glass`, hairline on top, padding 8 16 34). Field 40 high pill, `--surface` with `inset 0 0 0 .5px var(--hair)`, text `bd`. Plus 40 circle `--fill`, icon 20. Send 40 circle `--primary`, `arrow-up` bold 18. Quick-action chips above use chip sm. Replaces `.pl-compose`, `.gm-compose` and the Tilly field.

**Code entry** `otp(digits, cur)`: cells 48x58, r12, `--fill`; digit `t1` 28/34 weight 600, tabular; current cell gets the focus ring. Keep `.code`, change the font.

**Select**

- In a form: a Settings row `li({title, value, chev:true})`. The value is `bd` `--text-muted`; chevron `caret-right` bold 13 `--text-muted` at 60%.
- Inline sort or filter: `menuBtn(label)`: `fn-em` `--text-2` plus `caret-up-down` 12. One style for "best match", "Category: all", "Sort: urgency".

**Stepper** `stepper(value, {min, max})`: pill `--fill`, 36 high, padding 2. Two 32x32 buttons (`minus` / `plus` regular 16, `--text`), value `hl` tabular, min width 28. At min or max the button goes `--text-muted`.

**Slider** `slider({value | range:[a,b], min, max, ticks, marks, labels})`

| Part | Spec |
| --- | --- |
| Track | 4 high, r2, `--fill-2` |
| Active | `--primary` (both themes) |
| Thumb | 28 circle, `--knob` (white in both themes), `--shadow-knob` |
| Ticks | 2x6 marks under the track, `--fill-2` |
| Tick labels | `cp2` 11/13 `--text-muted`, tabular, 8 under the track |
| Marker ("Asked 8pm") | 2x18 line `--text-muted` plus `cp2` weight 600 label above |
| Value readout | Right of the section title, `fn-em` `--primary-text` |
| Disabled | Active and thumb at 40% |

Replaces `.dz-slider`, `.pl-slider` (both copies) and `.n-slider`.

**Switch** `toggle(on, {size:'md'|'sm', disabled})`: md 51x31, knob 27; sm (desktop) 40x24, knob 20. Off `--fill-2`, on `--success`, knob `--knob` with `--shadow-knob`. Disabled 40% opacity. `.o-osw` becomes `.sw.sm`.

**Segmented control** `seg(items, on, {size:'md'|'sm', full:true})`

- md: track 36 high, pill, `--fill`, padding 3; segment 30 high; label `sb` 15 weight 400, selected `lb` weight 600.
- sm (inline, in a row): track 32, padding 2, segment 28, label `fn` 13, selected `fn-em`.
- Selected thumb: `--seg-thumb` (light `--surface`, dark `grey-700`) and `--shadow-knob`. Icons 14.
- A coloured selected label is allowed only for the "Severe" case (`--error`).
- Replaces `.dz-seg`, `.dz-mseg`, `.dz-tog`. Keep `.ptabs` (underline page tabs) and `.m3-tabs`; they are a different control.

**Chip** `chip(t, {on, icon, count, removable, add, glass, size:'md'|'sm', go})`

| Part | Spec |
| --- | --- |
| Height | md 34, sm 30 (two sizes only) |
| Shape | Pill, padding 0 14 (md) / 0 12 (sm), gap 6 |
| Text | `sb` 15/20 weight 400, tracking −0.23. sm uses `fn` 13 |
| Icon | 16 (md), 14 (sm), regular; fill when on |
| Rest | `--fill`, `--text` |
| Selected | `--text` fill, `--bg` text, plus a `check` bold 14 for multi-select. **One selected look for every chip** (filters, categories, kinds of party, diet, review sort) |
| Count | "Filters · 2" in the label; no separate bubble |
| Removable | `x` bold 12 at 70% after the label |
| Add | Transparent with `inset 0 0 0 1px var(--hair)`, `--primary-text`, `plus` 14 |
| Glass | Over maps and photos: `--glass` + `--glass-edge`; selected stays ink |
| Disabled | `--text-muted`, no fill change |
| Dark | Same tokens; selected ink is `--text` (light grey) with `--bg` text |

`.o-fchip` becomes chip sm. `.tk-chips` (Take highlights, "Lamb chops 14") becomes chip sm with the count in `--text-muted`. Reactions (`.gm-react`) become `chip({icon, count, on})` with the `on` look as `--primary-soft` / `--primary-text` (a reaction is a toggle you made, not a filter; this is the one exception and it lives in the kit).

**Checkbox and radio** `check(on, {shape:'circle'|'square', size:24})`

- iOS and web app: circle. Off: 24 circle, `inset 0 0 0 1.5px var(--text-muted)` at 50%. On: 24 circle `--primary` with a white `check` bold 14 (dark: `--on-primary`).
- Single choice in a list: the same circle (iOS shows the check only on the chosen row; we show the ring on the others so the choice is visible).
- Desktop console checklist: square 20, r6, same colours.
- Done state in a checklist (not a control): `--success` fill with check. Partial: `--warning` ring.
- Selected badge on a tile or photo: 22 circle `--primary` with check 12, at top-right 8 in.
- Replaces `.pl-radio`, `.n-radio`, `.o-ck .o-bx`, `.o-cbx`, `.ck` and the inline check-circles.

**Choice tile** `tile({icon | emoji | value, label, sub, on, size:'sm'|'md'})`

- `--card` background, r12 under 72 high and r16 at 72 or more, no hairline at rest.
- Selected: `--primary-soft` background plus `inset 0 0 0 2px var(--primary)`, label `--primary-text`, optional check badge.
- Value tile (minutes late): value `.num` 22/28, label `cp` muted.
- Replaces `.dz-pc`, `.dz-tile`, `.n-opt`, `.n-rsvp`, `.pl-tile`. `.pl-choice` becomes `card({sel})` with a radio on the right. `.dz-ptile` (photo tile) becomes `tile` with a photo and the same selected ring.

---

## 4. Components

### 4.1 Buttons

**Inventory**

| Variant | Where | Notes |
| --- | --- | --- |
| Kit `.btn` filled / tinted / plain / sm / on-photo | `styles.css:136–145`, `kit.js:387` | 50 high, pill, headline. Good |
| Ops buttons | `styles-ops.css:44–49` override `.ops .btn` to 36 high, r10, plus `.lg` 46 r12, `.ghost` (outline), `.danger` (soft red) | Changes the kit's shape globally inside `.ops` |
| Glass circle `.gb` | `styles.css:104` (44, icon 21); inside sheets 36 (`:255`); `.gb.pill` text button (`:106`); `.pl-chathead .gb` 36 again (`styles-plan.css:188`) | Fine; icon 21 is off the icon scale |
| Round action `.act` | `styles.css:461` (50 circle + 12/500 label) | Fine |
| Send / plus / mic | `.pl-compose .send/.plus` 38 (`styles-plan.css:210`); `.n-mic` 52 with a 6px halo (`styles-night.css:57`) | Two sizes |
| Vote | `.vb` 64/76 (`styles.css:267`); `.pl-vote` 40 pill row (`styles-plan.css:109`); `.m3-vote` 56 (`styles.css:359`) | 3 builds for In / Maybe / Pass |
| RSVP | `.n-rsvp>div` 48 r12 (`styles-night.css:76`) | A button group dressed as tiles |
| Pills that act | `.gm-newpill` (`styles-game.css:149`, coloured glow), `.gm-lvlchip` (`:153`), `.gm-cheer` (`:172`) | Each a new button |
| M3 `.m3-btn` | `styles.css:354` | Android, fine |

**The one spec** `btn(t, {kind, size, tone, icon, iconAfter, full, go, disabled, loading})`

| | lg | md | sm |
| --- | --- | --- | --- |
| Height | 50 | 44 | 34 |
| Padding | 0 22 | 0 18 | 0 14 |
| Text | `hl` 17/22 600 | `hl` 17/22 600 | `lb` 15/20 600 |
| Icon | 20 | 20 | 16 |
| Use | The one main action, in the dock | Inline in cards and pages | In rows: Allow, Nudge, Add all, Edit |

- Shape: pill on every platform (the console too). Android uses `.m3-btn`.
- Kinds: **filled** (`--primary` / `--on-primary`), **tinted** (`--secondary` / `--on-secondary`), **plain** (no fill, `--primary-text`). That is all.
- Tones: `danger` (plain: `--error` text; tinted: `--error-soft` / `--error`), `on-photo` (filled white with ink text; tinted white 22% glass).
- Pressed: scale .97 over `--dur-instant`; filled goes to `--color-brand-cobalt-700` in light.
- Disabled: `--fill` background, `--text-muted` text. Never opacity on a filled blue.
- Loading: an 18 spinner replaces the icon; the label stays.
- One filled button per screen. Vote and RSVP are a separate control (below), not filled buttons.
- Ops: `.ghost` becomes `tinted`; `.danger` becomes `tinted danger`; `.lg` becomes `md`; default becomes `sm`. Keyboard hints (`.o-kbd`) stay as a kit part `kbd(k)`.

**Icon button** `iconBtn(icon, {size:44|36, glass:true, onPhoto, dot, go})`: replaces `gb()` and the 36 variants. Icon 22 at 44, 18 at 36. Dot: 8 `--primary` with a 2px surface ring.

**Vote group** `voteBtns({in, maybe, pass, mine, layout:'row'|'big'})`: one control with two layouts. Row: 40 high pills in a 1.25 : 1 : 1 grid, label `lb`, count `.tnum` at 70%. Big (full Huddle): 64 circles, In 76. Colours from `--color-vote-*` with `--on-success` text on the chosen In. RSVP (`.n-rsvp`) uses the row layout with Going / Maybe / Can't.

### 4.2 Tags and badges

**Inventory** (9 classes)

| Class | File:line | Height | Text |
| --- | --- | --- | --- |
| `.tag` | `styles.css:153` | 24 | 600 12 |
| `.bdg` / `.bdg.sm` (factBadge) | `styles.css:413, 421` | 26 / 20 | 500 13 / 600 11 |
| `.dz-b` | `styles-discover.css:4` | 20 | 600 11.5 |
| `.o-oc` | `styles-ops.css:34` | 22 | 600 12 |
| `.gm-xp` | `styles-game.css:65` | 24 | 700 12 |
| `.pl-clock` | `styles-plan.css:34` | 26 | 700 13 |
| `.pl-sys` | `styles-plan.css:191` | auto | 600 12 |
| `.dz-al span` | `styles-discover.css:135` | 22, r6 | 500 12 |
| Text-only status: `.vl`, `.pl-badge`, `.o-src`, `.dz-sig` | `styles.css:436`, `styles-plan.css:55`, `styles-ops.css:97`, `styles-discover.css:43` | none | 600 12, 600 12, 500 12, 400 13 |

Plus count badges: `.gb .dot` 9 (`styles.css:107`), `.tab .tdot` 8 (`:130`), `.udot` 9 (`:439`), `.o-n.hot` (`styles-ops.css:16`), `.gm-newdot` 18 (`styles-game.css:166`); and colour clashes: `.tag.live` vs `.dz-b.live` (same), `.tag.new` vs `.tag.buzz` (same colours).

**The one spec**

`tag(t, {tone, icon, size:'md'|'sm', live, glass})`

| | md | sm |
| --- | --- | --- |
| Height | 24 | 20 |
| Padding | 0 9 | 0 7 |
| Text | `cp-em` 12/16 600, tracking 0 | `cp2` 11/13 600 |
| Icon | 12 fill | 11 fill |

- Shape: pill. Allergen codes in a menu row are the only square tag: `--radius-xs` (6).
- Tones: `neutral` (`--fill` / `--text-2`), `pri` (`--primary-soft` / `--primary-text`, for New and buzz), `ok`, `wn`, `er` (status soft / status text), `tilly` (Jacaranda, only for Tilly and Maybe), `outline` (`inset 0 0 0 1px var(--hair)`), `age` (`inset 0 0 0 1.25px var(--text)`, bold, for 18+), `glass` (on photos: `--photo-chip`).
- `live`: a 6 dot before the label.
- Timers ("23h 18m"), XP ("+310 XP"), counts ("90+ mentions") are tags with an icon and `.tnum`. No 700 weight.
- **Limits:** cards and list rows: one tag. Page headers: three at most, in one row, the rest go into the facts list below. Status on a row goes on the right as `statusText`, not as a tag.

`statusText(t, {tone, icon})`: inline status with no fill. `cp-em` 12/16, icon 14 fill, gap 4. Tones as above. Replaces `.vl`, `.pl-badge`, `.o-src`, `.dz-sig` (the dot becomes a 8 circle icon) and the Discover `status()` helper.

`countBadge(n)`: 18 high, min width 18, pill, `--error` (or `--primary` for "new"), white `cp2` 600 tabular, 2px surface ring when on top of something. `dot({tone})`: 8 circle, same ring. Replaces all five dots.

### 4.3 Cards

**Inventory** (over 25 card classes)

| Kind | Classes and file:line | Padding | Radius | Dark background |
| --- | --- | --- | --- | --- |
| Plain card | `.fcard` `styles.css:401`; `.pl-card` `styles-plan.css:41`; `.n-card` `styles-night.css:47`; `.pl-consent` `styles-plan.css:225`; `.pl-vcard` `:107`; `.gm-week` `styles-game.css:188`; `.gm-live` `:155`; `.gm-streakcard/.gm-chcard` `:167`; `.cdown` `styles.css:484`; `.o-card` `styles-ops.css:29` | 12, 14, 12 14, 14 16 | 12 or 16 | `--surface` or `--surface-2` or `grey-800` |
| Hero card | `.gm-hero` `styles-game.css:23` (r24 + shadow); `.gm-dropcard` `:108` (r24 + large shadow); `.wpass` `styles.css:315` | 18 16 14 | 16 or 24 | `--surface-2` / `grey-800` |
| Tinted note | `.dz-note` `styles-discover.css:89`; `.pl-why` `styles-plan.css:66`; `.pl-lock` `:97`; `.gm-tip` `styles-game.css:36`; `.gm-dropin` `:160`; `.gm-proof` `:143`; `.gm-next` `:119`; menu "Allergens checked" banner | 10 12, 12 14, 14 | 12 or 16 | tints |
| Fact strip | `.n-pass` `styles-night.css:6` (with shadow); `.n-tiles/.n-tile` `:11`; `.kv` `styles.css:471` | 12 14, 10 12 | 12 or 16 | `--surface-2` |
| Stat tiles | `.rsrc` `styles.css:428`; `.dz-srcs` `styles-discover.css:142`; `.n-stats` `styles-night.css:68`; `.pl-stats` `styles-plan.css:174`; `.o-stat` `styles-ops.css:61`; `.statbar` `styles.css:476` | 10 12, 8 10, 10 8 | 12 | mixed |
| Chat cards | `.pl-tcard` `styles-plan.css:198`, `.pl-poll` `:202` (r20, fixed width 290) | 12 / 12 14 | 20 | `grey-800` |

Light theme on "plain" (white) screens: cards switch to `--color-neutral-paper` in 8 separate rules (`styles.css:205, 495`; `styles-discover.css:31, 60, 69`; `styles-plan.css:43`; `styles-night.css:49`; `styles-game.css:119`).

**The one spec** `card(inner, {tone, pad, flush, sel, hero, raised, go})`

- Background `--card`: on a grey screen it is `--surface`; on a white (`.plain`) screen it is `--surface-alt` (paper); inside a sheet it is `--card-raised`. These are new semantic tokens (section 5.1); no component writes `.theme-dark` or `.plain` rules for cards again.
- Radius `--radius-lg` (16). Hero cards (streak, drop, pass): `--radius-xl` (24).
- Padding 16. Dense lists inside a card: 12 16. `flush`: 0 with overflow hidden.
- Elevation: none in light for cards that sit in the page. `raised` (floating: pass, drop card, map card) uses `--shadow-md`. Dark: never a shadow; depth comes from the surface step.
- `sel`: `inset 0 0 0 2px var(--primary)`. `lead` (leading vote option): `inset 0 0 0 1.5px` of `--success` at 55%.
- Tones (`callout`): `pri`, `ok`, `wn`, `tilly` use the soft status backgrounds, r12, padding 12 16, leading icon 20 (or a 34 icon tile), title `hl`, body `fn` `--text-2`. One helper `callout({icon, title, body, tone, action})`.
- Inside a card: hairline divider `.hr` (0.5, `--hair`, 12 above and below). Replaces `.pl-hair`, `.o-hr`, `.n-draft` border.
- Card title: `hl`; meta: `fn` muted; a card never has more than one tag.

**Stat** `stat(value, label, {sub, icon, sel})` and `stats(cells, {cols, inCard})`: value `.num` 22/28 (or `.num-lg`), label `cp` muted, sub `cp` muted. In a strip: one card, cells split by a 0.5 hairline that stops 12 from top and bottom (the `.rsrc` look, which is the best of the five). As separate tiles: `--card`, r12, padding 10 12. Replaces `.rsrc`, `.dz-srcs`, `.n-stats`, `.pl-stats`, `.o-stat`, `.statbar`, `.kv` (as `stats` with `layout:'kv'`).

### 4.4 List rows

**Inventory**

| Row | File:line | Separator | Notes |
| --- | --- | --- | --- |
| `.li` (kit) | `styles.css:209` | inset hairline via `::before`, `--inset` per group | 44 min, padding 11 16 |
| `.li` with inline padding and top alignment | `screens-ios.js:404`, `screens-rest.js:53` | same | inline styles redo the kit |
| `.dz-row` rich row | `styles-discover.css:33` | inset at 108 / 96 | padding 12, thumb 88 |
| `.dz-list` group | `styles-discover.css:30` | | **r16**, the kit group is r12 |
| `.dz-dish`, `.dz-rev`, `.dz-sev` | `styles-discover.css:132, 148, 75` | **full-width border-top** | |
| `.pl-try`, `.pl-checks`, `.pl-tcard .rw`, `.o-ck`, `.o-qi`, `.o-rv` | `styles-plan.css:181, 146, 200`; `styles-ops.css:89, 124, 177` | full-width border | |
| `.gm-rank` | `styles-game.css:97` | kit `.li` plus a rank number | |
| `.step` | `styles.css:286` | inset 58 | numbered rows |
| Activity tile row | `screens-ios.js:403` | | icon tile 40 round, r20, inline |

**The one spec** `li({lead, title, sub, meta, value, right, chev, sw, check, tag, go, align:'center'|'top', size})`

| Part | Spec |
| --- | --- |
| Height | min 44; padding 12 16 (not 11) |
| Lead sizes | icon tile 30 (r8, white glyph 18) · plain icon 22 `--primary-text` · avatar 40 · thumb 44 (r12) · rich thumb 72 or 88 (r12, top-aligned) · number 28 circle (`.step`) · rank number 20 wide `hl` tabular |
| Gap | 12 |
| Title | `bd` 17/22; `hl` when the row is a place or person in a list of options |
| Sub | `fn` 13/18 `--text-muted`, up to 2 lines |
| Meta lines (rich rows) | `fn` `--text-2`, 4 between lines, then `freshLine` |
| Value | `bd` `--text-muted`, tabular for numbers |
| Chevron | `caret-right` bold 13, `--text-muted` at 60% |
| Right side | one of: value, switch, check, small button, status text, save icon |
| Separator | always the inset hairline (`::before`), starting at the title's left edge. Never a full-width `border-top` inside a group |
| Pressed | `--fill` background |
| Danger | title `--error` |

Groups `grp(rows, {head, foot, big})`: `--card` background, r12 (rich photo lists too: drop `.dz-list`'s 16), margin 0 16. Header `fn` muted at 16+16 inset, 28 above, 7 below; big header `t3` at the gutter. Footer `fn` muted, 7 above.

Section headers (one helper, three levels) `sectionHead(t, {level, see, go, count})`:

- `shelf`: `t2` 22 + "See all" `bd` `--primary-text`; 32 above, 12 below.
- `section`: `t3` 20; 28 above, 10 below. Replaces `placeSecH` (`screens-ios.js:151`, uses `hl`), `.dz-q`, `.dz-fh`, `.dz-day`.
- `group`: `fn` muted, aligned with row text. Never at the gutter on one screen and at gutter+16 on the next (party-new shows both: "What kind?" at 16, "Options" at 32).

### 4.5 Sheets and headers

**Inventory**

- `.sheet` + `.grab` + `.sheet-h` (`styles.css:247–255`). Built by hand in 12 places; `top` typed inline (64, 56, 120-something, 250, 452: `screens-ios.js:95, 114, 136, 225, 237, 246, 345`; `screens-plan.js:93`; `screens-rest.js:101`; `screens-night.js:62, 257`; `screens-discover.js:173`).
- The "screen behind" is written twice: `sheetBehind` `screens-ios.js:219` and `nBehind` `screens-night.js:8` (same code, inline radius 44).
- Header patterns: close left + title + 36 spacer (most); Reset left + title + close right (`screens-discover.js:175`); no grabber (`screens-plan.js:93`).
- Dock inside a sheet: `styles-discover.css:125–126` overrides `.sheet .dock` for every sheet in the prototype from a local file.
- Dark sheet colour typed as `grey-900` / `grey-800` (`styles.css:249–251`).
- Custom headers: `.pl-chathead` (`styles-plan.css:186`, its own glass and blur), onboarding `obNav` (`screens-discover.js:30`), `mwebTop` (`screens-web.js:72`, inline), `.dz-top` (`styles-discover.css:107`).

**The one spec** `sheet({detent:'large'|'medium'|'small'|number, title, left, right, grouped, behind, body, dock})`

- Detents: large top 64, medium top 452, small (auto height); a number only for a measured exception.
- Grabber always: 36x5, `--fill-2`, 6 from the top.
- Header 52 high: **left** = close (`x`) or back (`caret-left`) as a 36 icon button; **centre** = `hl` title; **right** = one plain action (Done, Reset, Skip) or a 36 spacer. Close is always on the left (Filters must move its X).
- Background: `--sheet` (grouped: light `--bg`, dark `grey-900`); cards inside use `--card-raised`.
- Radius `--radius-xl` top corners. Shadow `--elev-lg`.
- Dock inside a sheet fades into `--sheet`, defined once in the kit.
- `behind` renders the shrunk screen (scale .93, r44 = the device radius minus 8, dim `--dim`). One helper, replaces both copies.

Nav headers: keep `nav()`, `largeTitle()`. Add `navTitle({title, sub, avatars, right})` for the plan chat header (glass bar, 60 high). Onboarding header becomes `nav({back, right: progress + Skip})`.

### 4.6 Avatars and rings

**Inventory**

- `av`, `av-i`, `avStack` (kit). Good.
- Status rings, four builds: `.rav` (`styles.css:440`, border 2 + 2 padding, label under), `.pl-ring` + `.pl-who` (`styles-plan.css:18–30`, inset shadow ring, badge 18 at the corner), `stAv` (`screens-night.js:7`, same as kit `withBadge` `kit.js:462`), podium rings (`styles-game.css:86–88`, 3+2 and 3+3).
- Count circle `.pl-count` 46 (`styles-plan.css:31`) and `.avs .more`.
- Removable avatar `.pl-added .p` (`styles-plan.css:216`).
- Inline avatar sizes seen: 18, 20, 22, 26, 28, 32, 34, 36, 40, 44, 46, 56, 96.

**The one spec**

- Sizes: 20, 24, 28, 32, 40, 48, 64, 96. Nothing else.
- Stack overlap: −8 at 28 and up, −6 below; ring 2px in `--ring` (the surface under it). "+N" uses the same circle, `cp-em`, `--surface-2`.
- Fallback initials: `--fill-2`, `--text-2`, 600 at 40% of the size.
- `ringAv(name, {state, size, badge, label, sub})`: ring 2px with a 2px gap (outer size = size + 8). States: in `--success`, maybe `--accent`, wait dashed `--text-muted`, out `--fill-2` with grayscale photo. Optional corner badge 18 (icon 11 bold, `--on-status` text, 2px ring of the surface). Name `cp-em`, status `cp` in the state colour. Replaces `.rav`, `plRing`, `plWho`, `stAv`, `withBadge`.
- Podium (crew board) uses `ringAv` sizes 64 and 80 with the rank as the badge.

### 4.7 Progress

**Inventory**

| Kind | Builds |
| --- | --- |
| Bar | `.bar` 4 (`styles.css:282`), `.opt-bar` 4 (`:486`, success), `.pl-wait` 6 (`styles-plan.css:166`), `.n-bar` 8 (`styles-night.css:73`), `.o-bar` 6/5/4 (`styles-ops.css:82–86`, `:134`), `.gm-ch .bar` 6 (`styles-game.css:78`), `.gm-tip .bar` (tinted track) |
| Segmented | `.dz-steps` 4 (`styles-discover.css:55`), `.n-week` 8 (`styles-night.css:102`) |
| Tally | `.pl-tally` 6 (`styles-plan.css:120`) |
| Ring | `gmRing` (`screens-game.js:8`), with a coloured glow (`styles-game.css:12`) |
| Steps | `.steps` (kit, 20 dots, `styles.css:449`), `.pl-steps` (24 numbered, `styles-plan.css:4`), `.n-steps` (18 rings, `styles-night.css:86`), `.gm-ladder` (28/32, `styles-game.css:177`), `.pl-track` (vertical tracker, `styles-plan.css:153`), `.o-tl2` (vertical timeline, `styles-ops.css:185`) |
| Spinner | `.pl-spin` 18 (`styles-plan.css:143`), `.sp-dot` 14 (`styles.css:475`) |

**The one spec**

- `bar(f, {tone:'pri'|'ok'|'wn'|'er'|'tilly', size:'sm'|'md'})`: sm 4, md 6; pill; track `--fill-2`; fill in the tone. Inside a tinted card the track is the tone at 18%.
- `barSeg(n, of, {size})`: segments with 6 gaps, same heights and colours.
- `tally([in, maybe, pass])`: 6 high, 2 gaps, `--color-vote-*`.
- `ring(f, {size, stroke, tone, inner})`: stroke 8 (size up to 96) or 10 (bigger); track `--fill-2`; round caps; **no glow**.
- `steps(labels, cur, {sub, icons, numbered})`: dot 24; done = `--success` with `check` bold 12; now = `--primary` with a 4px `--primary-soft` halo; next = `--fill-2` ring 1.5. Connector 2. Label `cp2` 11/13 600; now `--text`, done `--text-2`, next `--text-muted`. Optional sub line `cp2` 400. Replaces all four horizontal builds; `.gm-ladder` is `steps` with icons.
- `timeline(items)`: vertical. Dot 28 for big trackers (booking tracker), 10 for log timelines; line 2; same colours as `steps`. Replaces `.pl-track` and `.o-tl2`.
- `spinner(size=18)`: ring 2, track `--fill-2`, top `--primary`, 0.9s linear. Replaces both spinners.

### 4.8 Ratings

**Inventory: 7 star builds, 2 colours**

| Build | File:line | Colour |
| --- | --- | --- |
| `starRow` (kit) | `kit.js:445`, `.pstars` `styles.css:423` | `--primary-text` |
| `srcRating`, `ratingCells` (kit) | `kit.js:447, 449` | `--primary-text` |
| `stars` (night) | `screens-night.js:10`, inline style | `--primary` |
| `stars` (discover) | `screens-discover.js:27`, `.dz-stars` `styles-discover.css:26` | `--primary-text` |
| `stars` (ops) | `screens-ops.js:9`, `.o-stars` `styles-ops.css:150` | `--warning` (amber) |
| `plStars` | `screens-plan.js:22`, `.pl-meta .star` `styles-plan.css:53` | `--warning` (amber) |
| Inline stars | `screens-ios.js:30` (15px), `screens-rest.js:104` (40px, the Take input) | `--primary` |
| Rating cells | `.rsrc` (kit) vs `.dz-srcs` (`styles-discover.css:142`, selectable) | |
| Criteria bars | `.dz-crit` (`styles-discover.css:146`) vs Take criteria rows with stars (`screens-rest.js`) | |

The vote list shows amber stars, the place page shows blue stars, the profile shows blue stars. Blue also breaks the brand rule "blue means tap here": a rating is not a button.

**The one spec**

- Display: `stars(n, {size})` in **`--rating`** = `--text` (ink, the Airbnb and App Store look). Halves supported. Empty stars `--fill-2`. Sizes 11, 13, 15 only.
- Input (Take composer): `starInput(n, {size:40})` in `--primary` (it is tappable), empty `--fill-2`, gap 8, label under it `hl`.
- Inline rating with source: `rating(val, src, count)`: star 12 ink, value `fn-em` `--text`, source `fn` `--text-2`, count `fn` muted in brackets. Never blended (docs/product/06).
- By source: `ratingCells(cells, {sel})` (the `.rsrc` look); selectable version adds `card({sel})` per cell.
- Criteria: `criteria([[label, value]], {mode:'bars'|'stars'})`: bars use `bar` sm in `--text` at 80% (not blue) with the value `fn-em` tabular.

### 4.9 Empty and loading states

**Inventory:** `.pho.none` "No photo yet" (`styles.css:172`), the first-run home "Nothing planned. Yet." (`screens-rest.js:44`), ad hoc text ("No picks yet" `screens-ios.js:266`, "No allergen info yet" `screens-plan.js:140`, "No menu yet" and "No details yet" in ops). Two spinners. **No skeleton loading anywhere, no error state, no offline state.**

**The one spec**

- `empty({icon, title, body, action})`: centred, padding 32 24. Icon 32 `--text-muted` in a 64 circle `--fill`. Title `t3`. Body `sb` `--text-2`, max 2 lines, 6 under the title. One `btn` md (tinted, or filled if it is the screen's main action), 16 above. Copy in the brand voice ("Nothing planned. Yet.").
- Inline empty (inside a card or row): `fn` muted with an icon 14, one plain link.
- `skeleton(kind)`: blocks in `--fill` with a 1.2s shimmer (off under Reduce Motion and in shots): `card` (photo 5:4 + 2 lines), `row` (44 thumb + 2 lines), `text` (3 lines at 100/92/60%). Line heights match the type they stand for.
- `errorState({title, body, retry})`: same layout as empty, icon `wifi-slash` or `warning-circle` in `--warning`.
- Photo missing: keep `.pho.none`.

### 4.10 Other shared parts that need one build

- **Plan or booking code:** `.pl-code` (body 700 16 with +1 tracking, `styles-plan.css:224`), booking code (`.hl.mono`, `screens-ios.js:366`), running late "PLN-48K2" (mono bold inline). One `codeText(t)`: mono 600 15/20, +0.5 tracking, `--text`, optional copy icon.
- **Quote:** `.n-quote` (`styles-night.css:40`) uses a 3px left stripe; `.o-qi.sel` and `.o-otb tr.sel` (`styles-ops.css:76, 127`) use a 3px left bar. Side stripes read as a template look. Use a `callout` with a quote icon, and full-row `--primary-soft` for selected rows.
- **Countdown:** `.cdown` (kit), `.o-cd` (ops), `.gm-count` (game, Figtree), `pl-clock`. One `timer(t, {tone, frac})` = tag with a timer icon, plus an optional `bar` sm under it.
- **Chat bubbles:** `.bub-in/.bub-out` (kit) and `.pl-msg` (plan) agree; the plan's Tilly card and poll (`.pl-tcard`, `.pl-poll`) should be `card` with `--radius-bubble`.
- **Map pin:** `.pin` and the smaller `.dz-mapbox .pin` (`styles-discover.css:99`). One `pin({photo, label, on, size})`.

---

## 5. Colour, spacing, radius, elevation, icons

### 5.1 Colour

The brand palette itself is clean: no screen file writes a brand hex. The problems are missing semantic tokens, so files reach for raw greys.

**Raw palette tokens used as roles** (should be semantic)

| Raw token | Uses | Should be |
| --- | --- | --- |
| `--color-neutral-grey-950` | 27, mostly as text on green or blue in dark (`styles.css:274, 290, 397, 455, 470`; `styles-plan.css:11, 23, 116, 138, 149, 160`; `styles-ops.css:17, 42, 93, 113`; `styles-game.css:72, 90, 171`) | `--on-success`, `--on-status` (light white, dark grey-950) |
| `--color-neutral-white` | 26 (`styles.css:144, 216, 273, 289, 362, 453`; `styles-plan.css:10, 22, 115, 137, 148, 159`; `styles-night.css:92`; `styles-game.css:20, 29, 71, 117, 118`) | `--on-success` / `--on-photo` / `--knob` |
| `--color-neutral-paper` | 10 (`styles.css:205, 394, 495`; `styles-discover.css:31, 60, 69`; `styles-plan.css:43`; `styles-night.css:49`; `styles-game.css:119`) | `--surface-alt` (card on a white screen) |
| `--color-neutral-grey-800` / `-900` / `-700` | 21 (`styles.css:233, 249–251, 263, 311, 316`; `styles-discover.css:83, 113, 126`; `styles-plan.css:46, 199, 203, 231`; `styles-night.css:33, 41`; `styles-ops.css:7, 23, 156`; `styles-game.css:109`) | `--sheet`, `--card-raised`, `--seg-thumb`, `--key` |
| `--color-status-warning-300` | 6 (`styles-ops.css:151`; `styles-game.css:6, 140`) | `--flame-1` in tokens.json; ops stars move to `--rating` |
| `--color-brand-cobalt-700` | `styles-game.css:111` (peel) | `--primary-pressed` |

**Hard-coded colours** (outside exempt mocks)

- `#fff`: switch knob `styles.css:226`; `.dots` `:279–280`; `.me-dot` ring `:330`; `--glass-edge` `:15, 26`; slider knobs `styles-discover.css:121`, `styles-plan.css:91`, `styles-night.css:54`; `styles-ops.css:16, 41, 92, 112, 138`; `styles-game.css:48, 113`; `.btn.tinted.on-photo` `styles.css:145`; `.m3-ib.on-photo` `:346`.
- `#000` and alpha blacks in shadows: `styles.css:27, 29, 226, 232, 310`; `styles-discover.css:81, 112, 121`; `styles-plan.css:91`; `styles-night.css:54`; `styles-ops.css:138, 144`; `styles-game.css:20, 111, 117`.
- Gallery chrome `index.html` (`#0B0B0DF2`, `#F5F5F7`, `#A1A1A6`, `#2C2C30`, `#E9EAEE`): exempt, but move to tokens if the board ships to the founder again.

**Colour rules broken**

- **Jacaranda outside Tilly and Maybe:** the 5pm drop card (`.gm-dropin` `styles-game.css:160`, `.gm-dstreak` `:106`, `.gm-wrap .rib` `:114`, `.gm-count` `:162`), `.gm-reward` (`:79`), the plan chat card border (`styles-plan.css:198`), the WhatsApp sender name (`styles-night.css:126`), ops "AI" source (`styles-ops.css:100`, acceptable: AI is Tilly). Fix: drop and rewards use Cobalt tints; Jacaranda only where Tilly speaks or for Maybe.
- **Blue as status:** rating stars (4.8), "Verified number" seal as text (`.pl-badge` default `--primary-text`), buzz/New tags. Stars move to ink. "Found" stays blue (it is a link).
- **Glows and gradients** (brand: "Don't: gradients on buttons, stacks of badges, confetti, glows"; decision 43 allows motion, not glows): `.gm-ring.big .arc` drop-shadow glow (`styles-game.css:12`), `.gm-newpill` coloured shadow (`:149`), `.gm-stamp.prim` gradient + double ring (`:43`), `.gm-wrap` gradient (`:112`), `.pl-stage .c.w` green halo (`styles-plan.css:132`), `.n-mic` 6px halo (`styles-night.css:57`). Keep the confetti and stamp moments (decided), remove the glows and halos.
- **Dark surface ladder is ad hoc.** Same component, different files: cards on `--bg` use `--surface` (`.grp`, `.pl-card`, `.n-card`, `.rsrc`) or `--surface-2` (`.fcard`, `.n-pass`, `.n-tile`, `.n-stats`, `.gm-hero`, `.gm-live`, `.gm-week`, `.act .c`). Redundant rules restate the default (`styles.css:203, 429, 485`; `styles-plan.css:42`; `styles-night.css:48`).

**Tokens to add** (in `brand/v2/tokens.json` → `build-tokens.py`, both themes)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--card` | `--surface` | `--surface` (#202227) | Cards and groups on `--bg` |
| `--surface-alt` | paper #F5F6F8 | `--surface` | Cards on white (`.plain`) screens |
| `--sheet` | `--bg` | grey-900 | Grouped sheets |
| `--card-raised` | `--surface` | grey-800 | Cards and groups inside sheets, chat cards |
| `--seg-thumb` | `--surface` | grey-700 | Segmented thumb, keyboard keys |
| `--knob` | #FFFFFF | #FFFFFF | Switch and slider thumbs |
| `--on-success`, `--on-status` | white | grey-950 | Text and icons on filled status colours |
| `--rating` | `--text` | `--text` | Display stars |
| `--primary-pressed` | cobalt-700 | cobalt-200 | Pressed filled buttons |
| `--photo-chip` | grey-950 45% | grey-950 45% | Glass tags and icons on photos (`.tag.glass`, `.gm-xp.glass`, `.dz-ci`) |
| `--flame-1`, `--flame-2`, `--flame-soft` | from status 300s | same | Streak only (move out of `styles-game.css:6`) |

Move the derived roles in `styles.css:5–31` (`--fill`, `--hair`, `--glass`, `--dim`, `--*-soft`) into `build-tokens.py` output so tokens live in one file. Remove the unused legacy aliases from the build: `--color-brand-ember*`, `-dusk*`, `-glow*`, `-flare*`, `--gradient-ember*`, `--gradient-moon*` (`tokens.css:14–33, 62–67`; zero uses).

### 5.2 Spacing

- Space tokens (`--space-*`) are used twice in all CSS and JS. Every gap, margin and padding is a typed number.
- 1,000 inline `style=""` attributes across the screen files (ios 217, ops 157, plan 121, game 103, discover 94, night 93, rest 89, android 63, web 63). 449 are `margin-top`, with values 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 30.
- Off the 4-point grid in CSS: `.row` default gap 10 (`styles.css:55`, used everywhere), `.li` padding 11 (`:209`), `.btn` padding 22 (`:136`), card padding 14 (`.fcard`, `.pl-card`, `.pl-choice`, `.gm-tip`, `.dz-rev`), gaps 3, 5, 7, 9, 18, 22, 26.

**The scale to enforce:** 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (add `--space-0-5: 2px`). 6 is allowed only for gaps inside chips, tags and badges.

**Rhythm:**

| Between | Space |
| --- | --- |
| Sections on a page | 32 (`--space-section`) |
| Section title and its content | 12 |
| Group header and group | 8 |
| Related items in a stack (cards in a list) | 12 |
| Lines inside a card (title → meta → tag) | 4 |
| Card padding | 16 |
| Screen gutter | 16 (`--space-gutter`) |
| Dock top fade | 32; bottom 34 |

**Utilities to add** to `styles.css`, then replace inline margins: `.mt-1` … `.mt-8` (4 to 32 on the scale), `.stack-1/2/3/4` (flex column with gap 4/8/12/16), `.row` gap default 8 with `.gap-12`, `.gap-16`. Target: under 150 inline styles across all screen files, and none for margin, gap, font or colour.

### 5.3 Radius

Tokens: xs 6, sm 10, md 12, lg 16, xl 24, pill. README: "radii 12, 16, 24, capsule". Brand: "6, 10, 12 (buttons, inputs, inset lists), 16, 24, pill".

- Tokens used 90 times; numbers typed 120+ times in 37 different sizes. Off-system values that are not "half a circle": 8 (`styles.css:216, 310, 370, 488`; `styles-ops.css:120, 173`; inline `screens-ops.js:138, 139, 383, 414, 446`), 9 (`styles-discover.css:50`; `styles-ops.css:13`), 10 (`styles-ops.css:11, 44, 56, 181, 182, 193, 200`; `styles-game.css:37`; `styles-plan.css:221`; inline `screens-plan.js:43`, `screens-ops.js:332`), 14 (`styles-game.css:112`), 18 (`:111`), 20 (bubbles `styles.css:261–262`; `styles-plan.css:198, 202`), 4/18 (`styles-plan.css:170`), 12/12/4/4 (`styles-game.css:92`), 7/0/12/0 (`:77`), 999px typed instead of the token (`styles-ops.css:16, 34, 52`).
- Circles are written as half the size in px (`border-radius:22px` on a 44 box). Use `50%`.
- **Conflict to settle:** the brand doc says buttons are 12; the kit and the approved prototype use capsules. Recommendation: keep the capsule (iOS 26) and fix `BRAND-V2.md` line 178.

**The rule to enforce:**

| Radius | For |
| --- | --- |
| 6 (`xs`) | Tiny parts: square allergen tags, keyboard hints, inner icon tiles 24 or less |
| 8 (new `--radius-tile-sm`, or 0.27 × size in the helper) | Settings icon tiles 30 to 34 |
| 12 (`md`) | Fields, list groups (all), thumbnails up to 64, small tiles, callouts, stat tiles, icon tiles 40 |
| 16 (`lg`) | Cards, photos, large tiles |
| 20 (new `--radius-bubble`) | Chat bubbles and chat cards |
| 24 (`xl`) | Sheets, hero cards |
| pill | Buttons, chips, tags, search, segmented, compose fields |
| 50% | Avatars, round buttons, dots |

Drop `--radius-sm` (10) from use; desktop console moves to the same set.

### 5.4 Elevation

- Tokens: `--shadow-sm`, `-md`, `-lg`; kit roles `--elev`, `--elev-lg` (dark: hairline, no shadow). Good model.
- Typed shadows: segmented thumb `styles.css:232`, `styles-discover.css:81, 112`; switch knob `styles.css:226`; slider knobs `styles-discover.css:121`, `styles-plan.css:91`, `styles-night.css:54`; `.o-osw` `styles-ops.css:138`; keys `styles.css:310`; `.o-wa .o-b` `styles-ops.css:144`; `.gm-dropcard .peel` `styles-game.css:111`; `.gm-newpill` coloured `:149`; `.n-pass` uses `--elev` on an in-page card (`styles-night.css:6`); `.gm-hero` `--elev` (`styles-game.css:23`); `.o-card` `--shadow-sm` + hairline (`styles-ops.css:29`).
- **Rule:** in-page cards have no shadow. Floating things (tab bar, glass buttons, pills over content, sheets, raised cards over photos or maps) use `--elev` or `--elev-lg`. Controls use one new `--shadow-knob` (`0 3px 8px #0000001F, 0 0 0 .5px #0000000F`). No coloured shadows.

### 5.5 Icons

- Phosphor (iOS and web) and Material Symbols (Android): right split.
- Weights mixed without a rule: regular `I()`, fill `IF()`, bold `IB()` in similar places (for example ring badges use bold, `withBadge` uses fill, steps use bold).
- Sizes seen: 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 30, 32, 34, 40. Inline icon sizes in `screens-ios.js:240, 266, 303, 335, 336, 356, 403, 420, 476`; `screens-plan.js:40, 43`; `screens-night.js:70, 208, 210`; `screens-rest.js:45, 106, 136`; `screens-ops.js:76, 195, 344`; `screens-game.js:158, 214`; `screens-android.js:41`.
- Emoji as icons: allergen tiles and dish tags (`.dz-tile .em`, `.dz-sev .em`, `screens-discover.js` diet and menu), the event caption. They render in Apple's emoji style next to line icons, and differently on Android. Known stand-in (STATUS.md), but the kit needs a decision: draw a small allergen icon set (14 icons) in the Phosphor style, or use text tags.

**The rule to enforce:**

| Size | Use |
| --- | --- |
| 12 | Inside tags, freshness lines |
| 14 | Inside badges, status text, meta lines |
| 16 | Chips, small buttons, row accessories |
| 20 | Buttons, plain list icons, tiles, fields |
| 22 | Icon buttons (44) |
| 24 | Tab bar, Android |
| 32+ | Empty states and heroes only |

Weights: regular by default; fill for selected, on and status glyphs; bold only at 12 or less (checks in badges and steps).

---

## 6. Kit plan

Goal: every screen file draws only from `kit.js`, `styles.css` and `tokens.css`. Screen files keep only content and layout. Local stylesheets shrink to true one-offs (the WhatsApp mock, the paper menu, the stamp drop, confetti, the podium blocks, the ops shell layout).

### 6.1 tokens.css (from `brand/v2/tokens.json` via `build-tokens.py`)

1. Add the type tokens: `--t-footnote-em` (rename overline), `--t-caption-em`, `--t-caption-2`, `--t-tab`, `--t-num`, `--t-num-lg`, each with its `--ls-*`.
2. Give `title-3` the `ui-title` family.
3. Emit a `.droid` block that re-declares the families and every `--t-*` with Roboto Flex.
4. Add the semantic colours in 5.1 and move the derived roles (`--fill`, `--fill-2`, `--hair`, `--glass`, `--glass-edge`, `--dim`, `--*-soft`, `--on-photo*`, `--elev*`) from `styles.css:5–31`.
5. Add `--space-0-5`, `--radius-bubble`, `--radius-tile-sm`, `--shadow-knob`.
6. Remove the legacy aliases (ember, dusk, glow, flare, moon).

### 6.2 kit.js helpers (exact list)

Keep: `I`, `IF`, `IB`, `MS`, `wordmark`, `appIcon`, `markImg`, `ph`, `av`, `avStack`, `tillyAv`, `seal`, `sbar`, `hbar`, `tabbar`, `nav`, `largeTitle`, `dock`, `grp`, `pcard`, `mapArt`, `freshLine`, `actionRow`, `pageTabs`, `unreadDot` (rename `dot`).

Change or add:

```
// type and text
codeText(t, {copy})                        // booking and plan codes
statusText(t, {tone, icon})                // replaces vLabel, plSeal, src(), status()
timer(t, {tone, frac})                     // countdowns: tag + optional bar

// buttons
btn(t, {kind:'filled'|'tinted'|'plain', size:'lg'|'md'|'sm', tone:'danger'|'on-photo', icon, iconAfter, full, go, disabled, loading})
iconBtn(icon, {size:44|36, glass, onPhoto, dot, fill, go})   // replaces gb(), meBtn keeps its own
voteBtns({inN, maybeN, passN, mine, layout:'row'|'big'})
kbd(k)                                     // desktop key hint

// fields and controls
field({label, value, placeholder, helper, error, icon, trailing, multiline, disabled, focus})
searchField({placeholder, value, size:'md'|'lg', glass, mic, clear, cancel, desk})
composer({placeholder, plus, send, chips})
otp(digits, cur)
menuBtn(label)                             // inline "best match ⌄"
stepper(value, {min, max})
slider({value, range, min, max, ticks, marks, labels, readout})
toggle(on, {size:'md'|'sm', disabled})     // li({sw}) calls it
seg(items, on, {size:'md'|'sm', full, icons})
chip(t, {on, icon, count, removable, add, glass, size, go}); chips(items, {wrap, size})
check(on, {shape:'circle'|'square', size})
tile({icon, emoji, photo, value, label, sub, on, size})

// badges
tag(t, {tone, icon, size:'md'|'sm', live, glass})    // replaces factBadge, bd, oc, gmXP, plClock
tags(items)                                           // replaces factBadges; enforces max 3
countBadge(n, {tone}); dot({tone})

// containers
card(inner, {tone, pad, flush, sel, lead, hero, raised, go})
callout({icon, title, body, tone, action})
stat(value, label, {sub, icon, sel}); stats(cells, {cols, layout:'strip'|'tiles'|'kv'})
li({lead, title, sub, meta, value, right, chev, sw, check, tag, go, align, size, danger})
sectionHead(t, {level:'shelf'|'section'|'group', see, go, count})
sheet({detent, title, left, right, grouped, behind, body, dock})
sheetBehind(photo, {time})
navTitle({title, sub, avatars, right})

// people
ringAv(name, {state, size, badge, label, sub, ring})   // replaces rav, plRing, plWho, stAv, withBadge

// progress
bar(f, {tone, size}); barSeg(n, of, {size}); tally(counts)
ring(f, {size, stroke, tone, inner})                   // replaces gmRing
steps(labels, cur, {sub, icons, numbered})             // replaces planSteps, plSteps, n-steps, gm-ladder
timeline(items, {size})                                // replaces pl-track, o-tl2
spinner(size)

// ratings
stars(n, {size}); starInput(n, {size}); rating(val, src, count)
ratingCells(cells, {sel}); criteria(rows, {mode})

// states
empty({icon, title, body, action}); skeleton(kind, {n}); errorState({title, body, retry})
```

Rules for the kit:

1. Helpers never take a free `style` string for looks. They may take layout (`width`, `flex`). Today 14 kit helpers take `style` and screens pass looks through it.
2. Each helper renders one class family (`.k-btn`, `.k-field` …) or the existing short class. No screen file defines a class that styles a kit part.
3. Local helpers in screen files are allowed only for content (data, copy, one-off art).

### 6.3 styles.css: classes the kit provides

Type: `.lt .t1 .t2 .t3 .hl .bd .co .sb .lb .fn .fn-em .cp .cp-em .cp2 .tab-l .num .num-lg .dsp .dxl .mono .tnum` and colour helpers (`.mu .t-2 .pt .at .ok .wn .er`). Spacing: `.mt-1…8`, `.stack-1…4`, `.gap-*`. Components: `.btn(.filled/.tinted/.plain/.lg/.md/.sm/.danger/.on-photo)`, `.ib`, `.vote`, `.field`, `.search`, `.composer`, `.code`, `.menu-btn`, `.stepper`, `.slider`, `.sw(.sm)`, `.seg(.sm)`, `.chip(.sm/.on/.add/.glass)`, `.check(.sq)`, `.tile`, `.tag(.sm + tones)`, `.stx`, `.count`, `.dot`, `.card(+ tones/.sel/.lead/.hero/.raised/.flush)`, `.callout`, `.stat`, `.stats`, `.hr`, `.grp`, `.li` (+ lead sizes), `.sec-h`, `.sheet`, `.grab`, `.sheet-h`, `.behind`, `.ring-av`, `.bar(.sm/.md)`, `.bar-seg`, `.tally`, `.ring`, `.steps`, `.timeline`, `.spin`, `.stars`, `.rating`, `.rsrc`, `.crit`, `.empty`, `.skel`, `.pin`, `.code-t`, `.kbd-h`.

### 6.4 Guard rails (so the drift does not come back)

A `check-kit.sh` in the prototype folder that fails when, in `styles-*.css` or `screens-*.js`:

- a `font:` or `font-size:` has a px number (outside the exempt mocks);
- a `#hex` colour appears (outside `.wa` and `.o-menu-pg`);
- `border-radius:` has a px number other than the tokens;
- `--color-neutral-*` or `--color-status-*` is used directly;
- `style="` contains `margin`, `font`, `color` or `background`;
- a local file styles a kit class (`.chip`, `.tag`, `.btn`, `.sheet`, `.dock`, `.li`, `.av-wrap` …) without a local prefix.

### 6.5 Local class → kit component

| Local class or helper (file) | Kit component |
| --- | --- |
| `.dz-b`, `bd()` (discover) | `tag({size:'sm'})` |
| `.dz-badges` | `tags()` |
| `.dz-rate`, `.dz-stars`, `stars()` (discover) | `rating()`, `stars()` |
| `.dz-fresh`, `fresh()` | `freshLine()` |
| `.dz-fr`, `friends()` | `li` meta line with `avStack` (kit `socialLine(names, t)`) |
| `.dz-save`, `save()` | `iconBtn('bookmark-simple', {size:36, fill:on})` without glass |
| `.dz-why` | `li` meta line with icon (`statusText` neutral) |
| `.dz-list`, `.dz-row`, `rrow()`, `erow()`, `nrow()` | `grp` + `li({lead: thumb 88, align:'top'})` |
| `.dz-eta`, `.n-eta` | `li` value with `.tnum` |
| `.dz-day`, `.dz-q`, `.dz-fh`, `placeSecH` (ios) | `sectionHead({level:'section'})` |
| `.dz-sig`, `sig()` | `statusText` with a dot |
| `.dz-date` | `dateTile(d)` (kit, for event posters) |
| `.dz-steps`, `steps()` (discover), `.n-week` | `barSeg()` |
| `.dz-cards`, `.dz-pc`, `.dz-tiles`, `.dz-tile`, `.dz-ptile`, `.ck` | `tile()`, `check()` badge |
| `.dz-sev` | `li` with emoji or icon lead |
| `.dz-seg`, `.dz-mseg`, `.dz-tog` | `seg({size:'sm'})` |
| `.dz-count` | `menuBtn` or plain `btn` sm |
| `.dz-note` | `callout()` |
| `.dz-mapbox`, `.dz-maptag` | `card({flush})` + `mapArt()` + `tag({glass})` |
| `.dz-top` | `nav` with `searchField` |
| `.chip.sm` (discover and night, conflicting) | `chip({size:'sm'})` |
| `.dz-slider` | `slider()` |
| `.dz-step` | `stepper()` |
| `.sheet .dock` override (discover) | kit sheet dock |
| `.dz-dish`, `dish()` | `li({align:'top', right: thumb})` + `tag` sm |
| `.dz-al span` | `tag({size:'sm', square})` |
| `.dz-srcs` | `ratingCells({sel})` |
| `.dz-crit` | `criteria({mode:'bars'})` |
| `.dz-rev`, `review()`, `.dz-reply` | `card` + `callout` (owner reply) |
| `.dz-coll`, `.coll` | kit `.coll` grid (keep one) |
| `.dz-ci` | `iconBtn({size:28, onPhoto})` |
| `.pl-steps`, `plSteps()` | `steps({numbered:true})` |
| `.pl-ring`, `.pl-who`, `plRing()`, `plWho()`, `.pl-count` | `ringAv()`; "+N" circle |
| `.pl-clock`, `plClock()` | `timer()` |
| `.pl-live` | `tag({tone:'ok', live:true})` |
| `.pl-card`, `.pl-card.flush`, `.pl-hair` | `card()`, `.hr` |
| `.pl-meta`, `plStars()` | `li` meta line, `rating()` |
| `.pl-badge`, `plSeal()` | `statusText()` |
| `.pl-fit`, `plFitLine()` | `checkList(items)` (kit: icon 16 + `fn`) |
| `.pl-why`, `.pl-lock` | `callout({tone:'tilly'})` |
| `.pl-travel`, `plTravel()` | `chips` of avatar chips (kit `personChip(name, t)`) |
| `.pl-radio`, `plRadio()`, `.pl-check`, `.pl-add` | `check()` |
| `.pl-choice` | `card({sel})` + `check()` |
| `.pl-slider` (twice) | `slider({range})` |
| `.chip.pl-x`, `.chip.pl-addchip`, `.chip.on.pl-cap` | `chip({removable})`, `chip({add})`, `chip({on})` |
| `.pl-vcard`, `plVoteCard()`, `.pl-vote`, `.pl-tally`, `.pl-voters`, `.pl-rank` | `card({lead})` + `voteBtns({layout:'row'})` + `tally()` + `avStack` line + `countBadge` |
| `.pl-stage`, `.pl-conf` | stays local (decide moment) |
| `.pl-spin`, `.sp-dot` | `spinner()` |
| `.pl-checks` | `li` with `check` done state |
| `.pl-track`, `.pl-wait` | `timeline()`, `bar()` |
| `.pl-wa` | kit `.bub-in` with a WhatsApp tone |
| `.pl-stats` | `stats({layout:'tiles'})` |
| `.pl-fav`, `.pl-try` | `pcard` row, `li` |
| `.pl-chathead`, `.pl-pin` | `navTitle()`, `card` strip under the nav |
| `.pl-sys` | `tag()` centred |
| `.pl-msg`, `.pl-tcard`, `.pl-poll` | kit bubbles + `card({bubble})` |
| `.pl-compose` | `composer()` |
| `.pl-added` | `ringAv` with a remove badge |
| `.pl-tiles`, `.pl-tile` | `tile()` |
| `.pl-code` | `codeText()` |
| `.pl-consent` | `card` + `li` |
| `.n-pass`, `.kv` | `stats({layout:'kv'})` |
| `.n-tiles`, `.n-tile` | `tile({size:'sm'})` |
| `stAv()`, `.av-wrap` dup | `ringAv({badge})` or kit `withBadge` (one) |
| `.tag.maybe`, `.tag.er`, `.tag i` (night, global) | `tag` tones in the kit |
| `.n-opts`, `.n-opt` | `tile({value})` |
| `.n-quote` | `callout({icon:'quotes'})` |
| `.n-disc` | `empty` icon circle (64) |
| `.n-card` | `card()` |
| `.n-slider`, `.n-scale` | `slider({ticks, labels})` |
| `.n-mic` | `iconBtn({size:52, filled})` without halo |
| `.n-trans` | `fn` muted |
| `.chip.sel`, `.chip.add` | `chip({on})`, `chip({add})` |
| `.n-ph .add` | `tile({icon:'plus', size:'sm'})` |
| `.n-stats` | `stats({layout:'tiles'})` |
| `.n-bar` | `bar({size:'md'})` |
| `.n-rsvp` | `voteBtns({layout:'row'})` |
| `.n-field` | `field()` (label above) |
| `.n-steps` | `steps({sub:true})` |
| `.n-radio`, `radio()` | `check()` |
| `stars()` (night) | `stars()` |
| `nBehind()`, `sheetBehind()` (ios) | `sheetBehind()` |
| `nbar()` (night) | `sbar({time})` |
| `.o-oc`, `oc()` | `tag()` |
| `ob()`, `.ops .btn` overrides | `btn({size})` |
| `.o-kbd` | `kbd()` |
| `.o-fchip` | `chip({size:'sm'})` |
| `.o-in-f` | `searchField({desk:true})` |
| `card()` (ops), `.o-card`, `.o-ch`, `.o-cb` | `card({flush})` with a `sectionHead` inside (keep the ops header as a kit "card header" `cardHead(t, right)`) |
| `.o-stat` | `stat()` |
| `.o-bar`, `.o-meter`, `meter()` | `bar()` with a tabular value |
| `.o-ck`, `.o-bx`, `.o-cbx` | `check()` |
| `.o-src`, `src()` | `statusText()` |
| `.o-osw` | `toggle({size:'sm'})` |
| `.o-stars`, `stars()` (ops) | `stars()` |
| `.o-cd`, `cdown()` | `timer({frac})` |
| `.o-tl2` | `timeline({size:'sm'})` |
| `.o-qi`, `.o-rv` | `li` (desktop density) |
| `.o-script`, `.o-muted-box`, `.o-note` | `callout({tone:'neutral'})` |
| `.o-step .o-no` | `steps` dot (numbered) |
| `.o-terms` | `callout({tone:'pri'})` with `.num` |
| `.ops textarea.o-ta` | `field({multiline, focus})` |
| `.o-pgs` | `seg({size:'sm'})` or pager |
| `.o-otb` | stays local (admin table) but uses `.cp2` headers in sentence case |
| `.o-side`, `.o-top`, `.o-ctop` | stays local (console shell), type from tokens |
| `.gm-ring`, `gmRing()` | `ring()` |
| `.gm-hero` | `card({hero})` |
| `.gm-weeks`, `gmWeeks()` | stays local (streak calendar) but uses `steps` colours and `cp2` |
| `.gm-tip` | `callout({tone:'pri'})` |
| `.gm-stamp`, `gmStamp()` | merge with kit `.stamp` (one stamp, finishes prim/ink/out/lock) |
| `.gm-xp`, `gmXP()` | `tag({tone:'pri', icon:'lightning'})` |
| `.gm-tick` | `check()` badge (success) |
| `.gm-ch-ic`, `.gm-reward` | `withBadge`, `statusText({tone:'pri'})` |
| `.gm-rank`, `.gm-mv`, `gmMove()` | `li` with rank lead, `statusText` arrows |
| `.gm-dstreak`, `.gm-count` | `tag` + `timer()` (no Figtree, no Jacaranda) |
| `.gm-dropcard`, `.gm-next`, `.gm-live`, `.gm-streakcard`, `.gm-chcard`, `.gm-week`, `.gm-dropin`, `.gm-proof` | `card()` / `callout()` |
| `.gm-react`, `gmReact()`, `.gm-cheer` | `chip({icon, count, on})` (reaction tone) |
| `.gm-compose` | `composer()` |
| `.gm-newpill`, `.gm-lvlchip`, `.gm-newdot` | `btn({size:'sm', kind:'filled'})` floating with `--elev`; `chip({glass})`; `countBadge` |
| `.gm-ladder` | `steps({icons:true})` |
| `.gm-confetti`, `.gm-flame`, `.gm-wrap`, `.gm-podium`, `.gm-stamp-stage` | stay local (celebration art) |
| `.bdg`, `factBadge()` (kit) | `tag()` |
| `.vl`, `vLabel()` (kit) | `statusText()` |
| `.rav`, `ringAv()` (kit) | new `ringAv()` |
| `.steps`, `planSteps()` (kit) | new `steps()` |
| `.tk-chips` (kit) | `chip({size:'sm', count})` |
| `.cdown`, `.opt-bar` (kit) | `timer()`, `bar()` |
| `.fcard` (kit) | `card()` |
| `.step` (kit) | `li({lead: number})` |
| `RF()` (android) | `.droid` token scope |
| Activity `tile()` (`screens-ios.js:403`), rest `row()` (`screens-rest.js:53`) | `li({lead, align:'top'})` |

---

## 7. Findings

Severity: **blocker** = blocks "one kit, premium" sign-off; **major** = visible inconsistency on several screens; **minor** = clean-up.

| # | Sev | Where | Finding | Fix |
| --- | --- | --- | --- | --- |
| F1 | blocker | `kit.js:445`; `screens-night.js:10`; `screens-discover.js:27`; `screens-ops.js:9`; `screens-plan.js:22`; `screens-ios.js:30`; `screens-rest.js:104` | 7 star builds in 2 colours (blue and amber). Vote list amber, place blue | One `stars()` in `--rating` (ink); `starInput()` in primary for the Take composer only |
| F2 | blocker | `styles.css:240`; `styles-night.css:60`; `styles-plan.css:79, 104`; `styles-discover.css:63, 72, 86`; `styles-night.css:36, 78`; `styles-ops.css:54`; `styles-game.css:129` | 12 "selected" looks. Party kinds (primary-soft) vs diet chips (ink) vs caps (primary fill) | Chips: ink fill + check. Cards and tiles: `--primary-soft` + 2px primary ring. Reactions: the one documented exception |
| F3 | blocker | `styles.css:449`; `styles-plan.css:4`; `styles-night.css:86`; `styles-game.css:177`; `styles-discover.css:55`; `styles-night.css:102` | 6 step and progress-segment builds (dots 18, 20, 24, 28, 32) | `steps()` and `barSeg()` per 4.7 |
| F4 | blocker | `styles.css:153, 413, 421`; `styles-discover.css:4`; `styles-ops.css:34`; `styles-game.css:65`; `styles-plan.css:34, 191`; `styles-discover.css:135` | 9 badge classes; heights 20 to 26; text 11 to 13 at 500 to 700 | `tag()` with 2 sizes and 9 tones; `statusText()` for text-only status |
| F5 | blocker | place, search, event, web-place shots; `screens-ios.js` place header, `screens-discover.js` search rows and event hero | 4 to 6 badges per item (Claimed, Open, Halal, Walk-in, Night Safe, mentions). Breaks README "at most one tag per card" | Cards and rows: 1 tag. Page header: 3 max; the rest become facts rows. `tags()` enforces the cap |
| F6 | blocker | `styles.css:203, 249–251, 263, 316, 402`; `styles-plan.css:42, 46`; `styles-night.css:7, 13, 33, 41, 48, 70`; `styles-game.css:24, 109, 156, 168, 189` | Dark surfaces chosen per file: `--surface`, `--surface-2`, raw grey-800/900 | `--card`, `--card-raised`, `--sheet`, `--surface-alt` tokens; delete every per-component `.theme-dark` background rule |
| F7 | blocker | `styles-night.css:28, 62`; `styles-discover.css:109, 125–126`; `styles-ops.css:44–49`; `styles-night.css:19–21` | Local files restyle kit classes globally: `.chip.sm` is defined twice with different sizes (night wins by load order), `.tag i`, `.sheet .dock`, `.ops .btn` reshapes buttons, `.av-wrap .st` | Move each into the kit as a named variant; local files may not style kit classes (guard rail 6.4) |
| F8 | major | `styles.css:68` and every `font:` rule without tracking (section 2.2) | Small text inherits −0.43px letter-spacing; labels at 11 to 13px look cramped | Pair every `--t-*` with its `--ls-*`; reset tracking in the type classes; grep check |
| F9 | major | Section 2.2 table (about 100 rules) | Hand-written font sizes 9, 10, 10.5, 11, 11.5, 14, 26, 40, 56 and weights 500/700/800 at small sizes | Map to the 19-style scale in 2.3; add caption-em, caption-2, tab, num, num-lg |
| F10 | major | `styles-game.css:20, 107, 118, 142, 162` | Figtree at 14 to 20px (XP pop, countdown, drop label, streak count) | System font; Figtree only at 28 and up |
| F11 | major | `styles.css:432`; `styles-night.css:34, 71`; `styles-discover.css:145`; `styles-ops.css:63, 161` | 6 different stat-number styles (20 to 24px, body or title family) | `.num` / `.num-lg` and `stat()` |
| F12 | major | `screens-*.js` (1,000 inline styles; 449 `margin-top` in 17 values) | Spacing has no system; space tokens used twice | Spacing utilities (5.2); target under 150 inline styles, none for margin/font/colour |
| F13 | major | Section 5.3 list | Radii typed in 37 sizes; 8, 9, 10, 14, 18, 20 used outside the set; `999px` instead of the token | Radius rule in 5.3; `50%` for circles |
| F14 | major | `styles.css:300`; `styles-night.css:80`; `styles-ops.css:56, 120, 182` | 5 text-field builds; no shared focus, error or disabled state | `field()` per 3.2 |
| F15 | major | `styles-discover.css:119`; `styles-plan.css:88, 228`; `styles-night.css:51` | 3 sliders (tracks 4 and 6, knobs 24 and 28, 3 shadows) | `slider()` per 3.2 |
| F16 | major | `styles-plan.css:76`; `styles-night.css:98`; `styles-ops.css:91, 162`; `styles-discover.css:64`; inline check-circles in `screens-ios.js`, `screens-plan.js` | 5 radio and checkbox looks; the dot radio is Android's | `check()` per 3.2 |
| F17 | major | `styles.css:230`; `styles-discover.css:65, 79, 110` | Segmented control built 4 times; thumb shadow typed 3 times; 500 weight | `seg({size})` |
| F18 | major | `styles.css:238`; `styles-discover.css:109`; `styles-night.css:62`; `screens-plan.js:329`; `styles-ops.css:52`; `styles.css:478`; `styles-game.css:126, 172` | Chips at 28, 30, 32, 34 and 36 high | Two sizes, 34 and 30 |
| F19 | major | `styles.css:440`; `styles-plan.css:18–31`; `screens-night.js:7`; `kit.js:462`; `styles-game.css:86–88` | 4 status-ring avatar builds; sizes in 13 values | `ringAv()`; avatar sizes 20, 24, 28, 32, 40, 48, 64, 96 |
| F20 | major | Section 4.7 list | Progress bars at 4, 5, 6 and 8 high in 8 classes; two spinners | `bar()` sm/md, `spinner()` |
| F21 | major | `screens-ios.js:95–345`; `screens-night.js:62, 257`; `screens-discover.js:173–175`; `screens-plan.js:93`; `screens-rest.js:101` | Sheets built by hand 12 times; `top` typed inline; Filters puts close on the right; one sheet has no grabber; "behind" written twice | `sheet()` and `sheetBehind()`; close always left |
| F22 | major | `styles-ops.css:44–49`; `screens-ops.js:7` | Console buttons are r10 rectangles with an outline "ghost" style: a fourth button style | `btn` sizes on desktop, pill, tinted instead of ghost |
| F23 | major | `styles.css:267`; `styles-plan.css:109`; `styles.css:359`; `styles-night.css:76` | In / Maybe / Pass and RSVP built 4 ways | `voteBtns()` with row and big layouts |
| F24 | major | `styles-game.css:79, 106, 114, 160, 162`; `styles-plan.css:198` | Jacaranda used for the drop, rewards and card borders (rule: Tilly and Maybe only) | Cobalt tints for the drop and rewards |
| F25 | major | `styles-game.css:12, 43, 112, 149`; `styles-plan.css:132`; `styles-night.css:57` | Glows, coloured shadows and gradients that the brand says not to use | Remove glows and halos; keep only the decided celebration moments |
| F26 | major | Section 5.1 raw-token list (27 + 26 + 10 + 21 uses) | Raw palette tokens used as roles, mostly for "text on green" and "card on white" | `--on-success`, `--on-status`, `--surface-alt`, `--knob`, `--seg-thumb` |
| F27 | major | Section 4.4 list | List rows built 12 ways; some use full-width `border-top` separators; `.dz-list` is r16 while `.grp` is r12 | `li()` with lead sizes; inset hairlines only; groups r12 |
| F28 | major | `screens-ios.js:151`; `styles-discover.css:39, 58, 118`; party-new shot | Section headers in 6 styles and 2 insets | `sectionHead()` with 3 levels |
| F29 | major | `styles.css:401`; `styles-plan.css:41`; `styles-night.css:6, 47`; `styles-game.css:23, 36, 155`; `styles-discover.css:89`; `styles-plan.css:66, 97` | Over 25 card classes; padding 12, 14, 16 and 18; some in-page cards have shadows | `card()` and `callout()` per 4.3 |
| F30 | major | Whole prototype | No skeleton, error or offline state; empty states are ad hoc text | `empty()`, `skeleton()`, `errorState()`; add one loading and one error shot per main tab |
| F31 | major | `styles-ops.css:12, 68`; `styles-discover.css:51`; `screens-discover.js:336` | All caps labels (brand: sentence case) | Sentence case, `cp2` 600 or `fn-em` |
| F32 | major | `styles-night.css:40`; `styles-ops.css:76, 127` | 3px side stripes for quotes and selected rows | `callout` with a quote icon; full-row `--primary-soft` |
| F33 | major | `styles.css:84–364` (11 rules); `screens-android.js:6` | Roboto Flex typed into rules | `.droid` scope re-declaring families and `--t-*` |
| F34 | major | `.dz-tile .em`, `.dz-sev .em`, menu dish tags (`screens-discover.js`) | Emoji as icons next to Phosphor line icons | Decide: a 14-icon allergen set in Phosphor style, or text tags |
| F35 | minor | Section 5.5 | Icon sizes in 22 values; regular/fill/bold mixed without a rule | Icon scale 12/14/16/20/22/24/32 and the weight rule |
| F36 | minor | `styles-plan.css:224`; `screens-ios.js:366`; running-late code | Plan and booking codes in 3 styles | `codeText()` |
| F37 | minor | `styles.css:216, 226, 232, 310`; slider and knob rules in 3 local files | Hard-coded `#fff` and black shadows | `--knob`, `--shadow-knob` |
| F38 | minor | `tokens.css:14–33, 62–67` | Legacy aliases (ember, dusk, glow, flare, moon) with zero uses | Remove from `build-tokens.py` |
| F39 | minor | `styles.css:203, 429, 485`; `styles-plan.css:42`; `styles-night.css:48`; `styles-ops.css:4` | Dark rules that restate the default | Delete |
| F40 | minor | `styles-plan.css:88` and `:228`; `styles-ops.css:106–107`; `styles.css:469` and `styles-night.css:19` | Same selector defined twice | Merge |
| F41 | minor | `tokens.css:85` (`--t-title-3`) | Title 3 uses the Text family; SF switches to Display at 20 | Use `--font-ui-title` |
| F42 | minor | `styles.css:104` (`.gb` icon 21), `styles.css:55` (`.row` gap 10), `styles.css:209` (`.li` padding 11), `styles.css:136` (`.btn` padding 22) | Small off-grid values in the kit itself | Icon 22, `.row` gap 8, `.li` padding 12 16; button padding per size in 4.1 |
| F43 | minor | `brand/v2/BRAND-V2.md:178` | Brand says buttons are r12; kit and approved prototype use capsules | Keep capsule; update the brand doc |
| F44 | minor | `kit.js` (14 helpers take `style`) | Helpers accept a free `style` string, so screens pass looks through them | Allow only layout props |
| F45 | minor | `index.html:20–60` | Gallery chrome uses its own hex colours | Tokens if the board is shown again |
| F46 | minor | `styles-ops.css:150–151` | Ops star colour has its own dark rule (`warning-300`) | Goes away with F1 |

---

## Order of work for the fixer

1. Tokens first (6.1): semantic colours, type additions, `.droid` scope, radius and shadow additions. Rebuild `tokens.css`.
2. Kit type and spacing utilities; fix letter-spacing (F8). Re-shoot 5 screens to check nothing jumps.
3. Kit controls: `btn`, `chip`, `seg`, `check`, `toggle`, `field`, `searchField`, `slider`, `stepper`, `tag`, `statusText`.
4. Kit containers: `card`, `callout`, `stat`, `li`, `sectionHead`, `sheet`.
5. Kit people, progress, ratings, states.
6. Migrate screen files using table 6.5, one file per commit, re-shooting that group in light and dark.
7. Add `check-kit.sh` (6.4) and run it before every push.
8. Delete the emptied local stylesheets or cut them to the one-offs.
