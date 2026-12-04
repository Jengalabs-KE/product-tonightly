Round: 1
Findings: 17
Blockers: 0
Majors: 3

Reviewed: `origin/oracle/pbp54` at `b8ea03e4867e283dd0b1df96b43a5f1947cc3c91` against `origin/main`; the build forked at `e5260c04`. Diff: 14 files, 3,566 lines added. Read against plan section 4c, doc 21 parts 4, 5 and 7, and the builder's hand-over `.handover/pbp54-build.md`.

## Was round 1 earned?

Yes.
- The build's "Done when" is in the hand-over, with a self-check line for each part.
- The builder ran lint, typecheck and both kits' tests through `pnpm --filter`, because turbo would not start. It quoted the result lines (162 and 168 new tests passed). That is a summary, not the full output, but it is enough.
- Known limits and the differences between the plan and doc 21 are listed.

## Findings

1. [major] `packages/ui-native/src/v2/goodForSheets.tsx:211-222,242` and `packages/ui-web/src/v2/goodForSheets.tsx:200-211` **"Not right" says "Thanks" even when the send fails.** The tap sets the sheet's own `sentTag` before the app knows whether the report was sent. A failed send (offline, a server error, a rate limit) still greys the button and says "Thanks. We'll check this." The report is lost and the person cannot try again. The app cannot clear the state: `reported` can only grey the button, never ungrey it. The brief asks for "sends once, also under … a failed send". **Fix:** let the app control the state. Use a `reportState: "idle" | "sending" | "sent" | "failed"` prop, or let `onNotRight` return a promise and grey the button only when it resolves. Keep the double-tap guard while a send is running. On failure, show "Couldn't send. Try again." Add a test per kit: a failed send leaves the button usable, and a second tap sends again exactly once.

2. [major] `packages/ui-native/src/v2/goodForSheets.tsx:231,237` and `packages/ui-web/src/v2/goodForSheets.tsx:220,226` **A Likely tag gets the title "Why good for quiet talk?"** The sheet supports `level="likely"`, and the story `GoodForWhySheet-likely` shows it. For a Likely tag the title still says "good for", even though the body says "May suit". Doc 21 says Likely is only ever "May suit {tag}" (part 4, `goodfor.may_suit`). Part 7 and part 4d say we never turn likely into "good for". The brief says `goodfor.may_suit` wording is never on a sheet as a good-for claim. Once pbp56 opens this sheet from "People also say", it will tell people a Likely tag is "good for". **Fix:** for `likely`, make the title "Why it may suit {tag}?". Or remove `likely` from the sheet if Nilay rules that Likely tags get no evidence sheet. Add a test that a Likely sheet never shows the words "good for".

3. [major] `packages/ui-native/src/v2/trendRules.ts:221-229` (the same in web) **The why-line does not keep one reason per group.** Doc 21 part 4 says: "At most 2 reasons on a card, one per group (doc 20)". `lineReasons` only cuts the list to 2. `GET /trending` gives each item all its reasons, so the sheet needs no extra route (doc 21 part 10). The easy wiring is to pass that same list to `TrendRow`. The row then shows two Trend reasons. Doc 21's worked example T1 (signed out, Tonight) expects "Booked out last Saturday. Book ahead." · "Open till 03:00". With the item's reasons in trending order, the kit shows "Booked out last Saturday. Book ahead." · "6 crews booked here this week". The builder lists this as a known limit, but in normal use the row gives the wrong result. **Fix:** give reasons a group. Either add a code-to-group map from doc 20 part 4 in `trendRules.ts`, or take a `group` field on each reason. Keep the first reason of each group, then cut to 2. Add a test that copies example T1.

4. [minor] `packages/ui-native/src/v2/goodForSheets.tsx:212-218` (the same in web) **The "Not right" guard is keyed by tag, not by place.** If a screen keeps one mounted sheet and moves it to a second place with the same tag, the button already shows "Thanks. We'll check this." and the person cannot report the second place. Doc 21 part 7 says one report per person, place and tag. **Fix:** add an `itemId` prop and key the guard on item and tag. Or say in the props that the screen must key the sheet by item, and test it.

5. [minor] `packages/ui-native/src/v2/goodForSheets.tsx:68-89` (the same in web) **The match count is not tied to the picks it was counted for.** After a tap, the button keeps the old "Show 12 matches" until the app clears `matchCount`. Apply then sends the new picks under the old number. **Fix:** add a `countFor` prop (the picks and the "Include likely" setting the count belongs to). When it does not match, show "Counting…". Add a test.

6. [minor] `packages/ui-native/src/v2/trendRules.ts:117-118,140-144` (the same in web) **The good-for pill takes any text.** Under "Include likely" an app could pass the Likely chip ("May suit quiet talk"), and the kit would draw it as the pill. Doc 21 part 4 says `goodfor.may_suit` is never a pill. **Fix:** take `{ key, level }` instead of text. Build the words from `goodForLabel`, and return no good-for pill for `likely`.

7. [minor] `packages/ui-native/src/v2/trendStories.tsx:23` and `packages/ui-native/src/v2/trendRules.ts:142` (the same in web) **The good-for pill words differ from doc 21.** The stories pass a bare label as the pill ("Big groups"), and the spoken default adds "Good for". Doc 21 part 4 gives the sentence of `goodfor.tag` as "Good for {tag}", and its examples show the pill as "Good for big groups". **Fix:** build the pill text as `Good for ${label.toLowerCase()}` (this follows from finding 6), and update the stories and tests.

8. [minor] `packages/ui-native/src/v2/trend.tsx:23-32,45-51` and `packages/ui-web/src/v2/trend.tsx:19-47` **The buzz pill is redrawn instead of reusing `BuzzPill`.** `OnePillTag` draws a buzz label as a `pri` tag with a fire icon for every label. `BuzzPill` (pui04) draws the `new` tag with the label's own icon: flame, ticket or bookmark. So the same label looks different on a card and on a Trending row, and "Saved by 60+" gets a fire. The brief asked for the buzz parts to be reused. **Fix:** for the `buzz` and `selling-fast` sources, draw `BuzzPill`, or carry the buzz `icon` through `OnePillInput`.

9. [minor] `packages/ui-native/src/v2/goodForSheets.tsx:161-162` and `packages/ui-native/src/v2/trendRules.ts:235-237` (the same in web) **The "Why it's trending" sheet ignores warnings and keeps `trend.on_list`.** Doc 21 part 4 says the trending order does not use `trend.on_list` ("the list already says it"), and that Sold out, Cancelled and Not re-checked yet switch off trend reasons. `sheetReasons` keeps both. Sold-out items leave the lists within the hour, but a page's trend line can open the sheet before then. **Fix:** in the trending sheet, drop `trend.on_list`, and take a `warning` prop that applies `warnsOffReasons`. Add tests.

10. [minor] `packages/ui-native/test/trend.test.tsx:747-763` **The phone tap-size test can pass a target that is too small.** It passes when any one of `minHeight`, `height` or `width` is 44 or more. A target 44 wide and 20 tall passes. **Fix:** require height (`minHeight` or `height`) of 44 or more **and** width (`minWidth`, `width` or `hitSlop`) of 44 or more. Leave out only the kit's own text buttons, by name.

11. [minor] `packages/ui-native/test/trend.test.tsx:444-451` and `packages/ui-web/test/trend.test.tsx` (the story loop) **Light and dark run the same checks, and those checks do not look at colour.** Each story renders in both themes, but the checks only look at text. Only the pill colours are checked per theme. Dark mode of the rows, sheets, picker and list states is checked only for rendering. The "light and dark" part of "Done when" is met in form only. **Fix:** in each theme, check a few token colours per part (text, muted, the selected chip, the offline bar), as the pill test does.

12. [low] `packages/ui-native/src/v2/trend.tsx:244` (the same in web) **The thin list's heading reads awkwardly for two windows.** `On ${words}` gives "On now" and "On this weekend". The plan gives only "On tonight". **Fix:** use per-window words (for example "On now" becomes "Open now"), and ask Nilay to confirm them.

13. [low] `packages/ui-web/src/v2/trend.tsx:136,148` **A `<div>` sits inside a `<button>`.** `Photo` renders a `<div>` inside `button.tr-main`. HTML allows only phrasing content inside a button. **Fix:** render the photo as a span in this place, or lay the row out so the photo is not inside the button.

14. [low] `packages/ui-native/src/v2/goodForSheets.tsx:16-17` **A comment is wrong.** It says the web sheets take "onClick there, onPress here". The props are the same in both kits; only the inner web `Button` uses `onClick`. **Fix:** correct the comment.

15. [low] `packages/ui-native/src/v2/index.ts:37` and `packages/ui-web/src/v2/index.ts:40` **The kit now exports two good-for tag sets.** `GOOD_FOR` (pui04: Dates, Groups, Kids, After work, Sundowners, Birthdays, Outdoors, On a budget) and `GOOD_FOR_TAGS` (the ten of decision 20). A screen could pick up the old eight. The builder flagged this. **Fix:** mark `GOOD_FOR` as old in its doc comment, and have the pbp56 and pbp58 briefs name `GOOD_FOR_TAGS`. Which set stays is Nilay's call.

16. [low] `packages/ui-native/src/v2/trendStories.tsx:23-31,47` (the same in web) **Two issues in the sample data.** First, the meta lines use real Nairobi neighbourhoods (Westlands, Kilimani, Lavington, Karen). The places are made up and no city is named, but it ties kit samples to one city. Second, the evidence line "Our team checked the venue's page, 2 Dec" with `when: "2 Dec"` shows the date twice. **Fix:** use made-up area names, and leave out `when` where the sentence already carries the date.

17. [low] `.handover/pbp54-build.md:5` **Process.** The build ran on Sonnet. Repo rule 4 says Opus for feature builds. This is noted for the orchestrator; the code was judged on its merits.

## The build's "Done when", judged

- **"A story and a test per state in section 4c, light and dark": met, weakly.** There are 49 stories per kit, covering loading, full, thin, empty, filter finds nothing, error, offline, and signed out or personalisation off. Each story is rendered in both themes with a check of what it must show. The dark checks only look at text (finding 11), and the why-line misses the one-per-group rule (finding 3).
- **"The helper never returns two pills": met.** `onePill` returns one object or null. The test runs 432 mixes of the inputs and checks the first that applies. The order matches plan 4c, with Unconfirmed after the warnings. An unknown warning gives no pill. `skipTrend` works. Selling fast is read from the exact buzz word ("Selling fast", `packages/ranking/src/buzz.ts:93`). Not covered: the good-for input is not checked for level (findings 6 and 7).
- **"Taps meet the kit's minimum size": met in the code, weakly tested.** Every new pressable sets 44 (`tokens.space["cell-min"]`, or `--space-cell-min` on web). The kit's `sm` button has a 44 minimum height in both kits. The phone test's OR rule is weak (finding 10).

## Other checks from the brief

- **Reuse:** the picker uses the kit's `Chip`, `ChipRow`, `Switch`, `Segmented` and `OfflineBar`. The buzz pill is not reused (finding 8).
- **Privacy:** friend, taste and unknown codes fail closed. Without `shared={false}` and `personalised`, they are dropped on rows, lists and the trending sheet. `goodfor.may_suit` and `goodfor.venue_says` are dropped everywhere, whatever their case or padding. Links open only for `http` and `https` (`safeHref`, with `noopener noreferrer` on web). Counts: the kit prints only `wholeCount(matchCount)`; everything else is text it was handed.
- **Warnings:** a row's why-line drops trend, good-for and buzz reasons for Sold out, Cancelled, Not re-checked yet and any unknown warning. "Hours may be out of date" keeps them, as doc 21 part 4 says. The trending sheet does not apply this rule (finding 9).
- **Picker:** a third pick greys out and does nothing. Deselect works. "Include likely" and "Ask Tilly" show when nothing matches. Counting, failed and zero counts behave correctly. The state on reopen is controlled by the app. Staleness is finding 5.
- **Words:** the ten tags and their keys match doc 21 part 5 word for word. Both footers match the plan and doc 21 word for word. The window words match ("Now · Tonight · Weekend"; "Trending now / tonight / this weekend"). The thin and empty lines match, with the city passed in.
- **Two kits:** `trendRules.ts` is the same byte for byte (checked with `diff`). Exports and prop names match, and a test checks both.
- **v2.css:** the new block uses `.p2 .tr-*` and `.p2 .gp-*` only. Two rules touch `.btn.full` and `.sw-row`, but only inside `.gp-pad`. No existing part is restyled.
- **The builder's differences from the plan:** (a) any doc 20 flag can be the warning pill: right, because doc 21 owns this and part 7 calls "Hours may be out of date" a doc 20 flag. (b) Only three warnings switch the reasons off: right, the same rule as `buzzAllowedWith`. (c) Extra files: fine. (d) The old chip row is kept: acceptable, see finding 15. (e) The count words "Show 12 matches", "No matches yet" and "Counting…", and the third-tap line, need Nilay's check of the wording.
- **Rules:** no secrets, no hard-coded paths, and no "Nairobi" in any part file (a test checks this). The sample data is made up (see finding 16). Commit messages carry no vendor name.

## Checks run (on this review's branch, which holds `b8ea03e`)

`pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.

`timeout 900 pnpm --filter @tonightly/ui-native exec vitest run test/trend.test.tsx`
```
 Test Files  1 passed (1)
      Tests  162 passed (162)
   Duration  25.98s
```

`timeout 900 pnpm --filter @tonightly/ui-web exec vitest run test/trend.test.tsx`
```
 Test Files  1 passed (1)
      Tests  168 passed (168)
   Duration  2.91s
```

`timeout 900 pnpm --filter @tonightly/ui-native --filter @tonightly/ui-web run lint`
```
Scope: 2 of 24 workspace projects
packages/ui-native lint$ eslint .
packages/ui-web lint$ eslint .
packages/ui-web lint: Done
packages/ui-native lint: Done
```

`timeout 900 pnpm --filter @tonightly/ui-native --filter @tonightly/ui-web run typecheck`
```
Scope: 2 of 24 workspace projects
packages/ui-native typecheck$ tsc --noEmit
packages/ui-web typecheck$ tsc --noEmit
packages/ui-native typecheck: Done
packages/ui-web typecheck: Done
```

Not run: the full suites (not asked for), turbo, and screenshots at 390 and 1440 (no preview server was started).

Tests: pass
Verdict: fix needed
