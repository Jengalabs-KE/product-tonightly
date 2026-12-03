# Review: pex40, check 2 (targeted check of fix2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewed: `git diff 32f8029b 3ce0c1e4` on `oracle/pex40-chkz-a1` (branched from `oracle/pex40` at 66852094).
Reviewer: a fresh session that did not write this code. Model opus, effort high. Report only; nothing fixed.

Short answer: round 2's one major is fixed. I ran the code to check it. Ask 7 now draws "Open till 02:00" then "9 minutes from you" in both kits, and switching personalisation off in the why sheet no longer hides the distance reason. No shared screen and no forged setting shows it. The fix brought one minor: a forged or odd-case distance code gets past the new location gate when personalisation is on. It also brought two lows. Nothing blocks.

## The copy commit

`git diff --stat 3b9fa2a 32f8029b -- packages` prints nothing. Commit 32f8029b brought in only the fix1 tip's kit code, nothing more.

## Round 2's major

1. [major] `distance.minutes` was hidden whenever personalisation was off. **Verdict: Fixed.**
   - `packages/ui-web/src/explore/model.ts:85` sets `locationOk = shared === false && locationOn === true`. At `:88`, a reason whose code is `distance.minutes` returns `locationOk` before the personalisation check. ui-native has the same bytes (`cmp` prints nothing).
   - Both call sites in each kit pass the setting through: the why line (`packages/ui-web/src/explore/ExploreParts.tsx:101`, `packages/ui-native/src/explore/ExploreParts.tsx:98`) and the why sheet (`ui-web ...ExploreParts.tsx:172`, `ui-native ...ExploreParts.tsx:176`). No other code in `packages/` or `apps/` calls `shownReasons`, `WhyLine` or `WhySheet` (the stories only).
   - This meets the spec: `docs/product/20-explore-and-things-to-do.md` at 429d56e4, line 313 (the code is personal and needs location), line 346 ("only with personalisation on (location for `distance.minutes`)"), and Ask 7 at lines 723 to 731.
   - Run, not read: Ask 7's three reasons with `shared: false, personalised: false, locationOn: true` give "Open till 02:00", "9 minutes from you". The taste reason stays hidden.
   - Why sheet switch, run (web): a host holds the `personalised` state, with `locationOn` set. Turning the switch off hides "You saved 4 rooftop bars" and keeps "9 minutes from you". Turning it on again brings the taste reason back.

### The attacks (all run in the web kit; `model.ts` is the same file in both kits)

| Attack | Result |
| --- | --- |
| `locationOn` as `1`, `"true"`, `"yes"`, `{}`, `null`, `[]`, `new Boolean(true)`, a function; personalisation on or off | Distance hidden every time |
| `shared` left out, `undefined`, `null`, `0`, `"false"`, `""`, `[]`, `{}`, `new Boolean(false)`, with location and personalisation on | Distance hidden every time |
| Location on, personalisation off: `taste.saved_similar`, `friends.going`, no code, empty code, `null` code, `something.else`, `taste.matches` with `personal: false` | Hidden: location alone opens no taste, friends or unknown reason |
| Sensitive: `distance.minutes` with `sensitive: true` or `"yes"`, a sensitive public code | Hidden |
| `distance.minutes` with `personal: true` | Shown with location on (personalisation off); hidden on a shared screen |
| `distance.minutes` with `personal: false` | Still hidden on a shared screen and with location off: the flag cannot make it public |
| Odd-case, padded or non-text distance code, personalisation **off**, location on | Hidden (fails closed) |
| The same codes on a shared screen | Hidden |
| The same codes with personalisation **on** and location **off** | **Shown.** New finding 1 |

### The known limit in the fix hand-over

The hand-over says a `distance.minutes` reason with `personal: true` is decided by location alone. I agree this is right. The spec marks the code as personal (line 313). It says location, not personalisation, decides it (line 346), and never on a shared screen. `personal: true` only marks something as personal, and this reason already is. So the flag adds nothing, and location plus "not shared" decide, as the rule says. `ExploreReason.personal` (`model.ts:38`) promises only that the flag "can never make a personal code public", and that still holds.

### Do the new tests fail without the fix?

I put `packages/*/src/explore` back to 32f8029b and kept the new tests, then ran both test files:
- ui-web: 4 of 78 failed. These were "the distance reason follows the location setting alone", "Ask 7: …", "the why line hides the distance reason …" and "the sheet shows the distance reason …".
- ui-native: the same 4 of 78 failed.
- Then I put the files back at HEAD. `git status` was clean, and `git diff --stat 3ce0c1e4 HEAD -- packages` printed nothing.

## New findings the fix brought

1. [minor] `packages/ui-web/src/explore/model.ts:88` (same in ui-native) The new location gate matches the code exactly. An odd-case, padded or non-text distance code skips the gate and falls through to the general personal rule. So it shows with personalisation on and location **off**. Run: `"Distance.Minutes"`, `"DISTANCE.MINUTES"`, `" distance.minutes"`, `"distance.minutes "`, `"distance.minutes\n"`, `new String("distance.minutes")` and `["distance.minutes"]`, each with `shared: false, personalised: true, locationOn: false`: all 7 shown. Only broken or forged data does this; a real reply sends the exact code. It fails closed the other way and on shared screens. Fix: decide the location branch on a cleaned-up code, for example `typeof r.code === "string" && r.code.trim().toLowerCase() === LOCATION_REASON_CODE`, or hide a reason whose cleaned-up code is the distance code unless `locationOk`. Add these variants to the test.
2. [low] `packages/ui-web/src/explore/ExploreParts.tsx:91` and `packages/ui-native/src/explore/ExploreParts.tsx:87` The `personalised` prop note still says "Personal reasons show only when this is true and the screen is not shared". The distance reason is personal and now ignores this setting. Fix: say "Taste and friends reasons show only …".
3. [low] `packages/ui-web/src/explore/exploreStories.tsx:13` (same in ui-native) No story draws the new state: the distance reason with location on, as in Ask 7. The gallery cannot show it, and no snapshot pins it. Fix: one story, "Why line: personalisation off, location on", with Ask 7's reasons.

Round 2's minors and lows (2 to 6) were not checked again. fix2 did not touch `kit.css`, `safeHref()` or the public list, so it made none of them worse.

## Tests I ran (in this folder at 3ce0c1e4's code, each under `timeout 900`, through the heavy gate)

- `pnpm install --frozen-lockfile`: ended with "Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5" and exit code 1, as in earlier rounds. The packages were installed and every check below ran.
- `pnpm --filter @tonightly/ui-web exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  78 passed (78)".
- `pnpm --filter @tonightly/ui-native exec vitest run test/explore.test.tsx`: pass. "Test Files  1 passed (1) / Tests  78 passed (78)".
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no errors).
- `cmp packages/ui-web/src/explore/model.ts packages/ui-native/src/explore/model.ts`: printed nothing.
- Mine: a temporary attack test in ui-web (7 tests; I deleted it after the run) and the take-out run above.
- Not run: full suites, lint, database tests, any GitHub Action.

## Not checked

- The why sheet switch attack ran in the web kit only. The native sheet passes `locationOn` the same way (`ui-native ...ExploreParts.tsx:176`).
- App screens: none uses these parts yet. Whoever builds them must pass `locationOn` from the location consent. If they leave it out, the distance reason is hidden (fails closed).
