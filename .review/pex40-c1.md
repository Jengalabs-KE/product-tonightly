# Check: pex40, check 1 of the fix

Checked: `git diff f31c33a5 3b9fa2a` on `origin/oracle/pex40-fix1-mac`. The tip is still 3b9fa2a (looked again at the end).
Reviewer: a fresh session that did not write this code. Model fable, effort high. Report only; nothing fixed.

Short answer: all four fixes hold. A kind chip is now 44 high to tap, measured in a browser. Both kits' tests, typecheck and lint pass. The fix brought one new problem that needs a fix or a decision: the filter now also hides "9 minutes from you" when personalisation is off, and the spec says that one reason depends on location, not on personalisation. Two smaller ones: the chip row's new padding takes 2px from the chips above it on three web app pages, and a link that is not text makes the source line crash.

Check: 1
Fixed: 4
Still open: 0
1. [major] reason filter fails open: fixed. `packages/ui-web/src/explore/model.ts:58` to `:78` (same bytes in ui-native). I ran 34 personal, unknown, odd-case and forged reasons (29 in the native kit) through 11 "not mine" settings: none is shown. All of them show to the person with `shared: false, personalised: true`. `PUBLIC_REASON_CODES` is the spec's 19 "No" codes, one for one; none of the 8 "Yes" codes is in it.
2. [major] web kind chips 36 high: fixed. `packages/ui-web/src/styles/kit.css:124`. Measured height: 44 (36 before the fix), for all 55 chips of the five chip stories, in headless Chromium 159 at 390 wide. Real mouse clicks agree: 44 pixel rows click the chip (36 before).
4. [minor] source link with no http(s) check: fixed. `model.ts:81` `safeHref()`, used at web `ExploreParts.tsx:127` and native `ExploreParts.tsx:129`. Of 58 inputs, 40 give no link (`javascript:`, `data:`, `tel:`, app links, relative and no-scheme addresses, a line break inside). The 18 that pass all start with `http://` or `https://`. Native `openURL` was only ever called with those; a failed `openURL` is caught (`:134`).
12. [low] switch drawn with no listener and on a shared screen: fixed. Web `ExploreParts.tsx:187`, native `:191`. 36 combinations of listener, `shared` and `personalised` in each kit: the switch shows only with a listener and `shared={false}`.
Tests: pass

## New, brought in by the fix

1. [major] `packages/ui-web/src/explore/model.ts:48` to `:61` and `:74` to `:78` (same in ui-native). The filter hides "9 minutes from you" (`distance.minutes`) whenever personalisation is off. The spec ties that one reason to location, not to personalisation (part 4, rules: "only with personalisation on (location for `distance.minutes`)"). Its Ask 7 is a member with personalisation off and location on, and the card must read "Open till 02:00" · "9 minutes from you". With the reply's `personalised: false` passed in, both kits give "Open till 02:00" and then the next reason. The kit has one setting for two consents, and a `personal: false` flag cannot override the code, so a screen has no honest way to show it. It fails on the safe side: nothing leaks. Round 1's own fix line named `distance.minutes` beside taste and friends, so the builder followed the review. Fix: a separate location setting on `shownReasons`, the why line and the why sheet (off when left out) that alone decides `distance.minutes`; `shared` still hides it; a test with Ask 7.
2. [minor] `packages/ui-web/src/styles/kit.css:124`. The row now has 7px of padding above and below. That is more than a normal chip needs (4px), and the padding sits on top of whatever is next to the row. Measured (table below): on the web app's events page the "When" chips drop from 44 to 42; on the search and explore pages the chips in every stacked row but the last are 42 (they were 30, so better, but not 44). A control straight above the row with a gap under 7px loses its lowest pixels (time switch at a 4px gap: 43; at no gap: 39). With a gap of 8px or more nothing is lost. Fix: 4px for rows of normal chips and 7px only for rows of small chips, or a 14px gap in the web app's toolbar; then measure again.
3. [minor] `model.ts:83` (both kits). `safeHref()` throws when the link is not text ("href.trim is not a function" for a number, an object, a list or `true`). The source line then fails to draw, and with it the sheet or card around it. Before the fix the web kit drew such a value. Only broken data does this. Fix: no link unless `typeof href === "string"`.
4. [low] `packages/ui-native/test/explore.test.tsx`. No test presses the native link. With `.catch(() => undefined)` taken out of `ExploreParts.tsx:134`, all 74 tests still pass. My own run shows the catch works (a rejected `openURL`: nothing thrown, no unhandled rejection). The person gets no message when a link cannot open.
5. [low] `model.ts:83`. `safeHref()` passes broken http(s) addresses: `https:///`, `https://?`, `https://#`, `https://%`. A link is drawn that goes nowhere. Fix: parse with `URL` and ask for a host.
6. [low] `packages/ui-web/test/explore.test.tsx:254`. The new tap test reads the words of `kit.css`; it does not measure. It passes when a parent clips the row (measured: 36 in a parent with `overflow: hidden` and no padding). Round 1 asked for a browser check; the fix hand-over says it was not done. This is round 1 finding 9, still open.
7. [low] `explore.test.tsx:131` (both kits). The public list is tied to the spec only by a count (`toBe(19)`). A new public code in the spec stays hidden on shared screens, and with personalisation off, until someone edits the kit. Fix: a test that reads the spec's table. I compared them by run: equal today.

## 1. The reason filter, attacked

All in both kits; `model.ts` is byte-identical (`cmp` prints nothing, and the kits' own test compares the files).

- `taste.saved_similar`, `taste.been_before`, `taste.follows`, `taste.matches`, `taste.asked`, `friends.going`, `friends.saved`, `distance.minutes`: shown only with `shared: false` and `personalised: true`. Hidden with: shared; personalisation off; nothing said; only one of the two said; `shared: null`, `0` or `"false"`; `personalised: "true"` or `1`.
- The same eight with `personal: false`: still personal.
- No code, an empty code, `null`: personal. Unknown codes (`something.else`, `taste.new_kind`): personal.
- Odd casing (`Time.Open_Till`, `TASTE.MATCHES`, `Friends.Going`), a space before or after: personal. So a public code in the wrong case is hidden on a shared screen. That is the safe side.
- Forged codes (`__proto__`, `constructor`, `has`, a list holding a public code, an object that prints as a public code, a number): personal.
- A public code with `personal: true`, or with the string `"false"`: personal.
- A reason flagged `sensitive` (also `"yes"` or `1`): shown nowhere, also not to the person.
- A sensitive sentence with no flag: the kit cannot know. Under no code or an unknown code it shows only to the person. Under a public code it shows everywhere. The spec keeps such sentences out of the reply ("Never in the reply"), so this rests on the server, as before.
- The 19 public codes show in every setting.
- Spec check by run: 27 codes in the part 4 table, 19 "No" and 8 "Yes". In the kit and not public in the spec: none. Public in the spec and not in the kit: none.
- Props left out, drawn for real: the why line with nothing said, with only `shared={false}`, or with only `personalised`, shows "Open till 23:00" and no personal reason. The why sheet with `shared` left out shows no personal reason.

A question for the spec, not a kit fault: `price.under_budget` reads "Under your KES 2,000 a head" and the spec marks it not personal, so it shows on a shared screen. On a Plan that is the Plan's budget. On a shared link it is the asker's.

## 2. Tap height, measured

How: the kit's own committed snapshot markup, with the kit's `tokens.css` and `kit.css` (before: the file at f31c33a5; after: at 3b9fa2a), in headless Chromium 159.0.8154.6, viewport 390 by 844. For each control I hit-tested every pixel row on three lines through it and took the lowest count. I then repeated the key ones with real mouse clicks, one per pixel row. Both ways gave the same numbers. The kit font was not loaded, so widths are close, not exact.

| Where | Before | After |
| --- | --- | --- |
| Kind chips, the five chip stories, 55 chips | 36 | 44 |
| The same, by real mouse clicks | 36 | 44 |
| A plain wrapping `tn-chips` row (control) | 44 | 44 |
| Time switch above the row, gap 8, 12 or 16 | 44 | 44 |
| Time switch above the row, gap 4 | 44 | 43 |
| Time switch above the row, no gap | 44 | 39 |
| Button below the row, gap 4 or more | 52 | 52 |
| Button below the row, no gap | 52 | 48 |
| Row inside a parent that clips, no padding | 36 | 36 |
| Web app search page, three stacked rows of small chips, 12 gap: rows 1 and 2 | 30 | 42 |
| Web app search page: last row | 30 | 44 |
| Web app explore page: row 1, then row 2 | 30, 30 | 42, 44 |
| Web app events page: the wrapping "When" row above the scrolling row | 44 | 42 |
| Web app events page: the scrolling row | 30 | 44 |
| Web app Search button (52 high), whole tap area | 64 | 63 |

- What moved: only the row's own box (36 to 50 high, starting 7 higher; 30 to 44 for small chips). No chip, no neighbour, no page height or width changed, in flex columns and in plain blocks.
- A side gain: before the fix the row could scroll up and down by 4px (7px with small chips). Now it cannot.
- The rows on the web app's pages (`SearchView.tsx:32`, `:38`, `:43`; `explore/page.tsx:74`, `:78`; `events/page.tsx:49`) were drawn from their markup and the app's `consumer.css`, not from the running app.

## 3. Links, attacked

- No link, in both kits: `javascript:alert(1)` (also upper case, with a space before, with a tab inside, with a control character before), `data:`, `vbscript:`, `tel:`, `sms:`, `mailto:`, `plansy://plan/1`, `intent://…`, `whatsapp://…`, `file:`, `ftp:`, `blob:`, `about:blank`, `//example.com`, `/relative/path`, `relative/path`, `../up`, `?q=1`, `#top`, `example.com`, `www.example.com`, `https:/example.com`, `https:example.com`, `https://`, `http://`, an address with a space inside, an address with a line break and `javascript:` after it, empty, spaces only, nothing.
- A link, cleaned: spaces, tabs and line breaks around a good address are cut off. Mixed case (`HTTPS://`, `HtTp://`) passes as given.
- Passes, and worth knowing: `https://user:pass@example.com`; `https://example.com@evil.example` (opens evil.example; still https); the broken ones in new finding 5.
- Web: the `<a>` is drawn only for what `safeHref()` returns, with exactly that address. A sheet with `javascript:`, `data:`, `tel:`, an app link and one good link draws one link.
- Native: 32 inputs, 7 links drawn, `openURL` called 7 times, each with an http(s) address.

## 4. The switch

42 combinations in each kit (36 for the sheet, 6 for the why line), none wrong. No listener: no switch. `shared` true, left out, `null`, `0` or `"false"`: no switch and no personal reason. With a listener and `shared={false}` the switch shows, also with personalisation off, so the person can turn it back on.

## 5. Do the new tests fail without the fix?

I took each fix out in the checked-out copy, ran `test/explore.test.tsx` in both kits, and put the code back (`git status` there is clean).

| Taken out | Tests that then fail |
| --- | --- |
| Defaults back to "not shared, personalised" | "fails closed: with nothing said…"; "on a shared screen, or with nothing said…" |
| The code ignored, flag only | "the code decides what is personal…", "a reason with no code…", "fails closed…", and more, 4 of them snapshots |
| `personal: false` wins over the code | "a reason with no code, or a code the kit does not know, counts as personal" |
| `safeHref()` not used in the source line | "a source whose link is not http or https gets no link" |
| `safeHref()` lets any scheme through | "a link out is http or https only", and the one above |
| Switch drawn with no listener | "draws no switch when nothing listens to it" |
| Switch drawn on a shared screen | "on a shared screen, or with nothing said…" |
| The `kit.css` padding and margin | "the kit controls these parts rely on keep their 44px rules in kit.css" (web; a text match) |
| The native `.catch` on `openURL` | none (new finding 4) |

- Snapshots: no snapshot file changed, and the tests pass against the old ones. The stories now pass `shared={false} personalised` and draw the same as before.
- Files changed by the fix: the two `explore/` folders, `kit.css`, the two `explore.test.tsx` files, `.handover/pex40-fix1.md`, and the Explore export line in each kit's `index.ts` (three new names: `PUBLIC_REASON_CODES`, `isPersonalReason`, `safeHref`). Nothing else.

## The fix hand-over's claims

| Claim | True? | Shown by |
| --- | --- | --- |
| The reason filter fails closed; the code decides | True | Part 1 |
| `model.ts` is the same file in both kits | True | `cmp` prints nothing |
| `.tn-chips-scroll` keeps room for the chips' tap padding | True, with a side effect | Part 2; new finding 2 |
| `safeHref()` keeps only http and https; native catches the error | True | Part 3; new findings 3, 4, 5 |
| The switch is drawn only with a listener and `shared={false}` | True | Part 4 |
| `tsc --noEmit` clean in both kits | True | Below |
| `vitest run test/explore.test.tsx`: 74 passed in each | True | 74 tests in each file; all pass in the full runs |
| Not done: tap height not measured, full tests and lint not run | Done now, by this check | Below |
| Minors 3, 5 to 11, 13 to 15 open | Still open; not looked at again | Round 1 |

## Tests I ran (in `../pex40-under-review` at 3b9fa2a, each under `timeout 900`, through the heavy gate)

- `pnpm --filter @tonightly/ui-native test`: pass. "Test Files  9 passed (9) / Tests  742 passed (742)". Before the fix: 735.
- `pnpm --filter @tonightly/ui-web test`: pass. "Test Files  8 passed (8) / Tests  689 passed (689)". Before the fix: 682.
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-native lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/ui-web lint`: pass (`eslint .`, no output).
- Mine: the browser measure (part 2); a temporary attack test file in each kit (web 7 tests, native 5, all passed, then deleted); the take-out runs (part 5).
- `pnpm install --frozen-lockfile` ended with "Ignored build scripts: esbuild, sharp", as in round 1. All packages were installed and every check ran.
- Not run: the repo-wide checks, the web app's own tests, database tests, any GitHub Action.

## Not checked

- Native tap sizes on a device or simulator (round 1's list stands).
- The web parts with the kit font loaded, and in Safari and Firefox. The measure is Chromium only; the order in which a scrolling row and its neighbours take a tap can differ by browser.
- The web app's pages in the running app; I drew their chip rows from the markup.
- Round 1's open minors and lows (3, 5 to 11, 13 to 15).

## Ready for pui03, pex41 and pex42?

Nearly. The two majors of round 1 are closed and the parts are safe to draw on a shared screen. Before pex41 builds on them, settle new finding 1: either add the location setting, or change the spec's Ask 7 to say the distance reason goes with personalisation. New findings 2 and 3 are small and can ride with it.
