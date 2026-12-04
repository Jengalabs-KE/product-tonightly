# pbp54-build hand-over (attempt 1)

Status: finished

Model: sonnet. Effort: high.

Branch: `claude/pbp54-build-a1-9zrzha` (base `e5260c0`). No earlier attempt's branch was merged or copied.

## What I did

Built the trending and good-for kit parts in both kits, on the v2 look, with the same names and the same props. The phone kit takes taps with `onPress`, the web kit with `onPress` too, so the props match one for one (a test checks it).

- **The one-tag rule as a helper:** `onePill(input, { skipTrend })`. It returns one pill or nothing, never two. Order: a warning (or Unconfirmed), Selling fast, the good-for chip that matches the filter, the trend pill, the buzz pill.
- **Pills and line:** `OnePillTag` (draws the pill), `TrendPill` ("Trending now / tonight / this weekend"), `TrendLine` (the page line that opens the sheet).
- **Window switch:** `TrendWindowSwitch` (Now · Tonight · Weekend), on the kit's segmented control.
- **Ranked row:** `TrendRow` (number, photo, name, one pill, the why-line; at most 2 reasons; a "Why" button).
- **List and its states:** `TrendList` (loading, full, thin, empty, error; offline marks the saved list with its time; signed out drops friend reasons). The screen tells it the state. It does not guess from the row count.
- **Good-for picker sheet:** `GoodForPicker`. 10 tags, up to 2 (the rest grey out; a third tap does nothing), "Include likely" switch, the match count shown on the button before it closes ("Show 12 matches"), counting, error and no-match states. No match shows the line with both buttons, "Include likely" and "Ask Tilly".
- **The two "why" sheets:** `TrendWhySheet` ("Why it's trending": every reason with its count, source link and check time, and the exact footer) and `GoodForWhySheet` ("Why good for…": one line per proof with links, the exact footer, and "Not right", which sends once and then greys out).
- **Rules in one file:** `trendRules.ts` holds the words and rules (window words, the 10 tags, the pick limit, the one-tag helper, the why-line filter). It is the same file, byte for byte, in both kits (a test checks it).

Rules I kept, from doc 21 part 4:
- The trend pill is skipped on the Trending tab, and so is the `trend.on_list` reason.
- A reason that the pill already says is not repeated in the why-line.
- `goodfor.may_suit` and `goodfor.venue_says` are page-only: never drawn on a row, a card or these sheets, whoever looks.
- Sold out, Cancelled and Not re-checked yet (and a warning the kit has no words for) switch the trend, good-for and buzz reasons off. "Hours may be out of date" is a pill but does not.
- Friend and other personal reasons need a screen that is not shared and personalisation on. The trend and "Good for" codes are public.
- Links open only if they are http or https.
- The kit prints a count only if it is a stored whole number it was handed. No part names a city (the empty line uses the `city` the screen passes).

## Files changed

New, in each of `packages/ui-native/src/v2/` and `packages/ui-web/src/v2/`: `trendRules.ts`, `trend.tsx`, `goodForSheets.tsx`, `trendStories.tsx`.
Changed: `packages/ui-native/src/v2/index.ts`, `packages/ui-web/src/v2/index.ts` (new export lines), `packages/ui-web/src/v2/v2.css` (one new block, `.tr-` and `.gp-` classes only, placed before the Explore card block so that block stays last).
Tests: `packages/ui-native/test/trend.test.tsx`, `packages/ui-web/test/trend.test.tsx`.
Hand-over: `.handover/pbp54-build.md`.
Nothing outside the allowed list was touched.

## Tests run

`pnpm install --frozen-lockfile --config.strict-dep-builds=false` ran once. The `pnpm turbo run lint typecheck test --filter=...` command could not start in this container ("Exec format error" when turbo spawns a child process). I ran the same three checks per package with `pnpm --filter @tonightly/ui-native --filter @tonightly/ui-web run lint | typecheck | test` instead.

- lint: ui-native Done, ui-web Done (no findings).
- typecheck: ui-native Done, ui-web Done (no errors).
- test, ui-native: `Test Files  15 passed (15)`, `Tests  1369 passed (1369)`.
- test, ui-web: `Test Files  14 passed (14)`, `Tests  1393 passed (1393)`.
- The new test files alone: ui-native `trend.test.tsx` 162 tests, ui-web `trend.test.tsx` 168 tests, all passed.
- No database test applies to this part. None run.

## Self-check against "Done when"

- **"A story and a test per state in section 4c, light and dark":** 49 stories per kit. Each is rendered in light and dark with a check of what it must show (a test fails if a story has no check). States covered:
  - loading: list, both "why" sheets; the picker's counting state.
  - full: list.
  - thin: "That's all that's trending tonight." and "On tonight".
  - empty: "Nothing is trending in {city} yet" and "New this week".
  - filter finds nothing: picker no-match with "Include likely" and "Ask Tilly".
  - error: list, both sheets, the picker's count.
  - offline: list and both sheets, marked with the saved time.
  - signed out or personalisation off: a row, the list and the trending sheet (no friend reasons).
  - Also: every one-tag outcome, each window, each window-switch state, each picker state, each evidence level, reported.
  - Phone size 390 and web at 1440 and 390 are screen-level checks for pbp55/pbp56/pbp57. The parts have no fixed width. I did not take screenshots.
- **"The helper never returns two pills":** it returns one object or null. A test runs every mix of 6 warnings (incl. an unknown one), Unconfirmed, 3 buzz values, 3 chip values and 4 trend values (432 mixes) and checks the one it gives is the first that applies.
- **"Taps meet the kit's minimum size":** phone kit: every button, link, tab and switch in every story is checked for 44 by 44 (the sheet's own Close button belongs to the kit's Sheet and is skipped). Web kit: the row button, the Why button, the trend line and the source link have 44 min size in `v2.css` (a test reads the rules), and every control in every story is one of the kit's own sized controls or one of those four.

## Where the plan and doc 21 differ, and what I did

- The plan (4c) says the warning pill is "Sold out, Cancelled". Doc 21 part 4 says "a warning flag (doc 20's flags)", which also has Not re-checked yet and Hours may be out of date. I follow doc 21 and the existing `cardTag` (any flag is the pill; Unconfirmed comes right after).
- Doc 21 says only Sold out, Cancelled and Not re-checked yet switch off trend and good-for reasons. The plan only says "warnings". I follow doc 21 for reasons (a pill for any flag, reasons off for those three).
- The plan row names `trend.tsx` and `goodForSheets.tsx`. I added `trendRules.ts` and `trendStories.tsx` beside them.
- The old pui04 chip row (`GoodForChips`, 8 occasions) stays. The new picker has the 10 tags of decision 20. Which one the Explore screen uses is for pbp56. They have different names (`GOOD_FOR` and `GOOD_FOR_TAGS`).
- The plan does not give the words for the match count. I used "Show 12 matches / 1 match", "No matches yet", "Counting…". Please check the wording.
- The plan does not give the picker's wording for the 3rd tap. I grey out the free chips once 2 are chosen and say "You've picked 2. Tap one to take it off."

## Known limits

- The kit does not group or sort reasons ("one per group", the trending order). The app passes them in order; the kit keeps the order and cuts the row to 2.
- `ExploreCard` and `cardTag` are unchanged. The Explore card still uses the older tag rule (no Selling fast, good-for or trend pill). Moving it onto `onePill` is a small follow-up for pbp56 or a card fix.
- `TREND_SAMPLE_ROWS` and the stories use made-up places, counts and sources only. No real names or places.
- `onePill` reads Selling fast from the buzz pill's words ("Selling fast"). If the buzz words change, this needs the same change.
- The match count and every sentence are passed in. The kit never counts.
- I have not run the gallery or taken screenshots (no preview server was started).

## What is left

- pbp55, pbp56, pbp57, pbp58 and pbp70 can now build on these parts.
- Review round 1 (decision 144) follows.
- The turbo command could not start in this container, so the lean check ran through `pnpm --filter`. If Nilay's Mac runs turbo fine, nothing more is needed.

## Founder said

(Nothing typed by Nilay in this session. No change was made because of his words.)
