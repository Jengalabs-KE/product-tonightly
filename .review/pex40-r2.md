# Review: pex40, round 2 (check of the Explore kit parts after the fix)

Reviewed: `git diff f31c33a5 3b9fa2a` on `origin/oracle/pex40-fix1-mac`. The tip is still 3b9fa2a (looked again at the end). One commit.
Reviewer: a fresh session that did not write this code and did not review it before. Model fable, effort high. Report only; nothing fixed.

Short answer: both majors of round 1 are fixed, and I could not get round either fix. The fix brought one new major. The kit now hides "9 minutes from you" whenever personalisation is off, and the spec says that one reason follows the location consent, not personalisation. The check (chk2) found it; I tested it myself and agree. Nothing leaks: the fault is a reason that should show and does not. All of chk2's other new findings hold too, and I found no further ones. The targeted tests pass. A small fix part is needed for the one major.

Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] packages/ui-web/src/explore/model.ts:58 and :74 (same bytes in ui-native) The filter hides `distance.minutes` ("9 minutes from you") whenever personalisation is off. The spec ties that reason to location, not to personalisation (part 4 rules, line 304; Ask 7, line 629). With the reply's `personalised: false` both kits draw "Open till 02:00" and then the next reason, not the spec's card. The kit's own test pins this wrong result (`test/explore.test.tsx:124` to `:128`). Fix: a separate location setting on `shownReasons`, the why line and the why sheet (off when left out) that alone decides `distance.minutes`; a shared screen still hides it; change the test and add one with Ask 7.
2. [minor] packages/ui-web/src/styles/kit.css:124 The scrolling chip row's 7px padding lies over whatever is next to the row. Measured: on the web app's events page the "When" chips drop from 44 to 42; a time switch 4px above the kind chips is 43, and 39 with no gap. Fix: 4px for rows of normal chips and 7px only for rows of small chips, or a wider gap in the web app's toolbar; then measure again.
3. [minor] packages/ui-web/src/explore/model.ts:83 (same in ui-native) `safeHref()` throws on a link that is not text ("href.trim is not a function"), and the source line, with the sheet around it, then fails to draw. Only broken data does this. Fix: no link unless `typeof href === "string"`.
4. [low] packages/ui-native/test/explore.test.tsx No test presses the native link. With the new catch on `openURL` taken out, all 74 tests still pass. Fix: a test that presses the link with `openURL` made to fail.
5. [low] packages/ui-web/src/explore/model.ts:83 (same in ui-native) `safeHref()` passes http(s) addresses with no host (`https:///`, `https://?`, `https://#`, `https://%`, `http:///path`). A link is drawn that goes nowhere. Fix: parse with `URL` and ask for a host.
6. [low] packages/ui-web/test/explore.test.tsx:131 (same in ui-native) The public list is tied to the spec only by a count of 19. A new public code in the spec stays hidden on shared screens until someone edits the kit. Fix: a test that reads the spec's table.
Tests: pass
Verdict: fix needed

## What the fix must do

One thing: let the distance reason follow location.

- `shownReasons`, the why line and the why sheet take a third setting for the location consent. Left out, it counts as off.
- `distance.minutes` shows when the screen is not shared and location is on. Personalisation does not matter for it.
- Taste and friends reasons stay as they are: not shared and personalisation on.
- On a shared screen nothing personal shows, the distance reason included.
- The test at `explore.test.tsx:124` to `:128` (both kits) takes `distance.minutes` out of its list, and a new test builds Ask 7: personalisation off, location on, the card reads "Open till 02:00" then "9 minutes from you".
- `model.ts` stays the same file in both kits.

The other way out is a decision for Nilay, not for a builder: change the spec so the distance reason goes with personalisation (part 4 rules and Ask 7). Until one of the two is done, a screen cannot show the spec's Ask 7 card with these parts.

Findings 2 and 3 are small and can ride in the same part. Findings 4 to 6 can wait.

## Round 1, one by one

| Round 1 finding | Now | Proof |
| --- | --- | --- |
| 1. major: the reason filter fails open | Fixed | 46 personal, unknown, odd-case and forged reasons through 12 "not mine" settings in the web kit (32 through 10 in the native kit): none shows. Each shows with `shared: false, personalised: true`. Details below |
| 2. major: web kind chips 36 high | Fixed | Measured 44 (36 before the fix) for all 55 chips of the five chip stories. 44 real mouse clicks land on a chip, one per pixel row |
| 3. minor: stacked source links overlap | Left open; not made worse | The fix did not touch `linkStyle` or the source rows |
| 4. minor: source link with no http(s) check | Fixed | 44 bad or empty links give no link; native `openURL` was called only with http(s) addresses. New findings 3 and 5 are its leftovers |
| 5. minor: kind ids not the spec's | Left open; not made worse | Not touched |
| 6. minor: fixed window times read out | Left open; not made worse | Not touched |
| 7. minor: check time as ready-made words | Left open; not made worse | Not touched |
| 8. minor: time switch has no arrow keys | Left open; not made worse | Not touched |
| 9. minor: the 44 tests read words, not sizes | Left open; not made worse | The fix's new tap test (`ui-web/test/explore.test.tsx:254`) is one more text match. It passes with the row inside a parent that clips, where I measured 36. chk2 listed this as its new finding 6; I count it as this finding, not a new one |
| 10. low: coverage test names too few states | Left open; not made worse | Not touched |
| 11. low: text sizes written in the parts | Left open; not made worse | Not touched |
| 12. low: switch drawn with no listener and when shared | Fixed | 24 combinations in each kit: the switch shows only with a listener and `shared={false}` |
| 13. low: two source lines | Left open; not made worse | Not touched |
| 14. low: chosen window not scrolled into view | Left open; not made worse | Not touched |
| 15. low: hand-over says 17 stories | Left open | Not touched |

## The check's new findings, one by one

| chk2 finding | Holds? | Severity | Proof |
| --- | --- | --- | --- |
| 1. `distance.minutes` hidden when personalisation is off | Holds | major | Ask 7's three reasons with `shared: false, personalised: false`: both kits give "Open till 02:00", "Checked 3 hours ago on the venue page". Drawn, the why line and the why sheet show no "9 minutes from you". A `personal: false` flag does not bring it back. The spec's line 304 and line 629 say it should show. Finding 1 |
| 2. the chip row's 7px padding takes 2px from chips above it | Holds | minor | Measured, table below. Finding 2 |
| 3. `safeHref()` throws on a link that is not text | Holds | minor | A number, an object, a list, `true`: "href.trim is not a function", and the source line fails to draw, in both kits. `0` and `false` give no link and no throw. Finding 3 |
| 4. no test presses the native link | Holds | low | Catch taken out: all 74 native tests pass. My own test then caught an unhandled "cannot open"; with the catch back it is clean. So the catch works and is not tested. Finding 4 |
| 5. `safeHref()` passes addresses with no host | Holds | low | Five such addresses pass. Finding 5 |
| 6. the new tap test reads the words of `kit.css` | Holds | low | It is round 1 finding 9, still open. Not counted again |
| 7. the public list is tied to the spec by a count | Holds | low | The only tie is `toBe(19)`. By run they are equal today: 27 codes in the spec's table, 19 "No", 8 "Yes"; the kit's list is the 19. Finding 6 |

Why finding 1 is a major and not a minor: it is not an edge case or a forged input. "Personalisation off, location on" is a normal state for a member, the spec has a worked Ask for it, and the card comes out different from the spec's. A person also sees it happen: they switch personalisation off in the why sheet and "9 minutes from you" goes away, though their location is still on. It fails on the safe side. Round 1's own fix line named `distance.minutes` beside taste and friends, so the builder did what the review asked.

## The attacks I ran again

All in both kits. `model.ts` is the same file in both (`cmp` prints nothing).

- **Personal codes.** The spec's eight (`taste.*` five, `friends.*` two, `distance.minutes`): shown only with `shared: false` and `personalised: true`. Hidden when shared, when personalisation is off, with nothing said, and with only one of the two said.
- **Forged settings.** `shared` as `null`, `0` or `"false"`; `personalised` as `"true"` or `1`: no personal reason.
- **Forged flag.** The same eight with `personal: false`: still personal.
- **Missing and unknown codes.** No code, an empty code, `null`, `something.else`, `taste.new_kind`, `time`, `time.`: personal.
- **Odd case and spaces.** `Time.Open_Till`, `TIME.OPEN_TILL`, `TASTE.MATCHES`, `Friends.Going`, a space or a line break before or after, two codes joined by a comma: personal. A public code in the wrong case is hidden on a shared screen, which is the safe side.
- **Forged codes.** `__proto__`, `constructor`, `has`, `size`, `toString`, a list holding a public code, an object that prints as a public code, a `String` object, a number, `true`: personal.
- **Public code marked personal** (`true`, `"false"`, `1`): personal.
- **Sensitive** (`true`, `"yes"`, `1`): shown nowhere, also not to the person.
- **The 19 public codes** show in every setting.
- **Props left out, drawn.** The why line with nothing said, with only `shared={false}`, or with only `personalised`: "Open till 23:00" and no taste reason.
- **Links.** No link for `javascript:` (also upper case, with a space before, with a tab inside, with a control character before, and `javascript://example.com/%0aalert(1)`), `data:`, `vbscript:`, `tel:`, `sms:`, `mailto:`, `plansy://`, `intent://`, `whatsapp://`, `file:`, `ftp:`, `blob:`, `about:blank`, `//example.com`, relative addresses, `example.com`, `https:/example.com`, `https://`, an address with a space, a tab or a line break inside, `xhttps://`, `httpss://`, empty, nothing. Good addresses pass with the spaces around them cut off. The web sheet with four bad links and one good one draws one `<a>`, with that address, `target="_blank"` and `rel="noopener noreferrer"`. Native: 27 inputs, 4 links drawn, `openURL` called 4 times, each with an http(s) address.
- **The switch.** No listener: no switch. `shared` true, left out, `null`, `0` or `"false"`: no switch and no personal reason. With a listener and `shared={false}` it shows, also with personalisation off, so the person can turn it back on.

## Tap height, measured

How: the stories' own markup with the kit's `tokens.css` and `kit.css` (before: the file at f31c33a5; after: at 3b9fa2a), in headless Chromium 159.0.8154.6, viewport 390 by 844. For each control I hit-tested every pixel row on three lines through it and took the lowest count. The kit font was not loaded, so widths are close, not exact. The web app's rows were drawn from their markup and `consumer.css`, not from the running app.

| Where | Before | After |
| --- | --- | --- |
| Kind chips, the five chip stories, 55 chips | 36 | 44 |
| One kind chip, by real mouse clicks | not run | 44 |
| Time switch above the kind chips, gap 8 or 12 | 44 | 44 |
| Time switch above the kind chips, gap 4 | 44 | 43 |
| Time switch above the kind chips, no gap | 44 | 39 |
| Button below the kind chips, gap 4 or more | 52 | 52 |
| Button below the kind chips, no gap | 52 | 48 |
| Kind chips inside a parent that clips, no padding | 36 | 36 |
| Web app events page: the "When" chips above the scrolling row | 44 | 42 |
| Web app events page: the scrolling row | 30 | 44 |
| Web app search page: rows 1 and 2 of three | 30 | 42 |
| Web app search page: the last row | 30 | 44 |
| Web app explore page: row 1, then row 2 | 30, 30 | 42, 44 |
| Web app Search button, whole tap area | 64 | 63 |

- These are chk2's numbers, got again on my own.
- Nothing moved: page height is the same before and after in every case. Only the row's own box grew (36 to 50; 30 to 44 with small chips).
- Before the fix the row could scroll up and down by a few pixels. Now it cannot.
- With 4px in place of 7px (round 1's own suggestion) the "When" chips and the Search button keep their size, and rows of small chips are 38. So 7px is what costs the 2px. On the web app's pages the fix is still a clear gain overall: 30 became 42 or 44.

## Do the new tests fail without the fix?

I took fixes out in the checked-out copy, ran `test/explore.test.tsx`, and put the code back (`git status` there is clean).

| Taken out | Tests that then fail |
| --- | --- |
| The code ignored (flag only), `safeHref()` lets everything through, the switch always drawn, the `kit.css` padding | Web: 14 of 74. Native: 13 of 74 (no `kit.css` there). Among them "the code decides what is personal", "a reason with no code… counts as personal", "fails closed", "a link out is http or https only", "a source whose link is not http or https gets no link", "draws no switch when nothing listens to it", the `kit.css` text match, and four snapshots |
| Defaults back to "not shared, personalised" (run in the native kit only) | "fails closed: with nothing said…" and "on a shared screen, or with nothing said…" |
| The native `.catch` on `openURL` | None (finding 4) |

chk2 took each fix out one at a time and got the same picture; I did not repeat every single one.

## Did the fix do only what was asked?

- Files: the two `explore/` folders, `kit.css`, the two `explore.test.tsx` files, the Explore export line in each kit's `index.ts` (three new names) and `.handover/pex40-fix1.md`. Nothing else.
- No other code uses these parts yet, so the new fail-closed defaults break no caller.
- The `kit.css` rule is kit-wide. It reaches three web app pages that are not part of pex40 (finding 2).
- No snapshot file changed. The stories now pass `shared={false} personalised` and draw as before.
- Rules: one commit, no AI credit in its message or files, no hard-coded path, no secret, no real person's data (`example.com`, a made-up phone number in a test), no workflow file, no change to `main`.

## Tests I ran (in `../pex40-under-review` at 3b9fa2a, each under `timeout 900`, through the heavy gate)

- `pnpm install --frozen-lockfile`: ended with "Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5" and exit code 1, as in round 1 and chk2. The packages were there and every check below ran.
- `pnpm --filter @tonightly/ui-native exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  74 passed (74)".
- `pnpm --filter @tonightly/ui-web exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  74 passed (74)".
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no output).
- Mine: a temporary attack test file in each kit (web 10 tests, native 6, all passed, then deleted); the three take-out runs; the browser measure.
- Left out: the two kits' full test runs and lint (chk2 ran them on this same tip: 742 and 689 passed, lint clean), the repo-wide checks, the web app's own tests, database tests, any GitHub Action.

## Not checked

- Native tap sizes on a device or simulator. Round 1's list stands: "Why this?" (20 high), "Open source" (18 high) and the chips (36 high in a 36-high scroller) rest on hitSlop, which may not reach past the parent on Android.
- The web parts with the kit font loaded, and in Safari and Firefox. The measure is Chromium only.
- The web app's pages in the running app.
- Round 1's open minors and lows (3, 5 to 11, 13 to 15), beyond checking that the fix did not make them worse.

## A question for the spec, not a kit fault

`price.under_budget` reads "Under your KES 2,000 a head" and the spec marks it not personal, so it shows on a shared screen. On a Plan that is the Plan's budget. On a shared link it is the asker's. chk2 raised this; I agree it wants a line in the spec.
