Round: 2
Findings: 7
Blockers: 0
Majors: 1

Scope: only the fix diff `git diff 78abba33..ee572458` on oracle/pdes01, judged against the design fix spec (4 Dec): the pdes01 file list, rule 6, rule 10 and rule 11. Fix hand-over read: `.handover/pdes01-fix2.md`. Round 1 minors 4 to 12 are not counted again.

## Round 1 findings

- **1 [blocker] web Buttons used hooks: fixed.** Neither web `Button` module calls a hook now. `lib/delayed.ts` is gone, and so is `useDelayed` in `v2/motion.ts` and `v2/index.ts`. Re-run attacks:
  - A production `next build` of apps/web (all its packages built first with `pnpm -r --filter "@tonightly/web..." run build`) passes.
  - With `next start` on port 5181, `/`, `/ask`, `/explore`, `/search?q=pizza` and `/map` all return 200, and the server log shows no error. The home page HTML holds server-rendered `tn-btn` buttons. Round 1's failure was `useState is not a function` on exactly these pages.
  - The spinner was checked in Chromium with the real `kit.css` and `v2.css`. Without Reduce Motion, both rings are at opacity 0 at first and at opacity 1 after 700 ms. Under Reduce Motion, the v2 ring shows after 300 ms (still, no spin). The v1 ring never shows: see new finding 1.
- **2 [major] Tag still took an icon: fixed in what the user sees, with a minor left.** Neither kit's `Tag` can draw an icon now. Only the static live dot is drawn, and the test checks that `icon="fire"` and no icon give the same markup. The `icon` prop is still in the type, marked deprecated and ignored, and six callers outside the fix's file list still pass it. The rule can no longer be broken in use, so this is no longer major: see new finding 4.
- **3 [major] play motions did not follow rule 10: fixed, with minors left.** Re-checked in both kits:
  - A reaction goes 1 → 1.2 → 1. The web `pl-pop` keyframe no longer starts at opacity 0, so a tapped icon no longer blinks out.
  - The native Stamp plays on mount: it starts at 1.12 and transparent and lands with the pop spring. The `success` haptic fires on mount.
  - Reaction counts and the streak number roll (6 px, 180 ms). The flame grows 0.92 → 1.
  - The `vote-swipe` haptic in the motion table is `selection`.
  - Reduce Motion gives a 150 ms fade for every new shape: the web media query lists `pl-roll`, `pl-grow` and `pl-land`, and native sets `opacity = v` with no transform.
  - Web `Pop` does not replay on a plain re-render, because its key and class are stable.
  - Left over: new findings 2, 3, 5, 6 and 7.

## Findings

1. [major] packages/ui-web/src/styles/kit.css:21 and :86. This is new in the fix. Under Reduce Motion, kit.css sets `.tn-root * { animation: none !important }`, and that also cancels the new `tn-show 0s linear 300ms forwards` step. So the v1 button spinner stays at `opacity: 0` for good. `apps/web/app/layout.tsx` wraps every page in `.tn-root`, so on every v1 web page a loading button shows no spinner at all for Reduce Motion users. Rule 11 says only motion changes under Reduce Motion, and before the fix the ring showed (still) after 300 ms. Seen in Chromium with `reducedMotion: 'reduce'`: v1 ring opacity "0" after 700 ms, v2 ring "1". The new test reads the CSS text, so it does not catch this. Fix: inside the reduce block, give `.tn-root .tn-btn .tn-spinner` its own `animation: tn-show 0s linear 300ms forwards !important` (the way v2.css does), or show it with `transition-delay`. Add a test that checks the reduce block leaves `tn-show` in place.
2. [minor] packages/ui-web/src/components/Button.tsx:34 and packages/ui-web/src/v2/base.tsx:83. The hidden spinner goes into the markup at 0 ms, so for quick work the button changes before 300 ms:
   - It takes the icon's place, so a button's icon disappears at once.
   - On a button with no icon, the ring takes layout space and the label jumps. Seen in Chromium: the label moved 28 px (v1) and 26 px (v2) at 0 ms, in a left-aligned button. In a centred button it jumps half that.
   - The v1 `iconRight` is also dropped at once.

   Before the fix, nothing changed until 300 ms had passed. Fix: keep the icon until the ring shows (render both and fade the icon out with the same 300 ms delay). Or put the ring over the icon's slot with `position: absolute`, so a ring with no icon does not move the label.
3. [minor] packages/ui-native/src/v2/playParts.tsx:653. Tapping one reaction replays the pop on another one. The trigger is `burst?.key === def.key ? burst.n : 0`. After Yummy, tapping Helpful changes Yummy's trigger from 1 back to 0, and the native `Pop` effect plays on any trigger change. So Yummy pops 1 → 1.2 → 1 again without being tapped. Web is fine, because it compares against the first trigger. Fix: play only when the trigger rises above the last one, or key the trigger per reaction (`counts[def.key]`).
4. [minor] packages/ui-native/src/v2/base.tsx:154 and packages/ui-web/src/v2/base.tsx:102. The spec says "`Tag` takes one tone and no icon", but `Tag` still takes `icon` as a deprecated, ignored prop. Six callers still pass it, as the fix hand-over lists:
   - `buzz.tsx` 47 / 37
   - `exploreCard.tsx` 326 / 359
   - `controlsStories.tsx` 83 / 81

   This is a doc and API mismatch, not a visible break. Fix: delete `icon=` from those six calls, then remove the prop from both `Tag` types.
5. [minor] packages/ui-native/src/v2/playParts.tsx:657 and packages/ui-web/src/v2/playParts.tsx:491. The count roll misses the first count. The `Pop` is mounted only when `r.count > 0`, and `Pop` does not play on mount. So the first reaction, 0 → 1, shows the count with no roll. That is the most common tap on a new post. Fix: keep the `Pop` mounted and hide the number at 0, or let `count-tick` play on mount when the count arrives after a tap.
6. [minor] packages/ui-native/src/v2/playParts.tsx:289 and packages/ui-web/src/v2/playParts.tsx:198. Rule 10 Stamp: "label fades 180 ms after". The Stamp name and its tags appear at once in both kits, and only the badge lands. Fix: fade the label block in over 180 ms, starting when the badge lands (a 240 ms delay); under Reduce Motion it fades as well.
7. [minor] packages/ui-native/src/v2/play.ts:269 and packages/ui-web/src/v2/play.ts:269. The shared `popShape` table is wrong or unused for two moments:
   - It maps `everyone-in` to 1 → 1.12 → 1, but rule 10 says "tick 0.6 → 1 with pop (240 ms)", with the title rising 8 px and the avatars staggered 40 ms.
   - `vote-swipe` gets 1 → 1.12 → 1 and `selection`, but nothing reads them. The v1 `Huddle` (native `components/Huddle.tsx:30`) still scales the chosen option to 1.03 and plays no haptic.

   No kit component draws either moment yet, so nothing is wrong on screen today. But the screen groups will take these values from the table. Fix: set `everyone-in` to `{ kind: "grow", from: 0.6 }`, and add a test for it. Note in the hand-over that the vote's icon pop, tally roll and `selection` haptic still need wiring in the Huddle.

## Other checks

- Snapshots (point 4): every changed line is one the fix explains:
  - The 13 px Tag icon SVG is gone (buzz, controls, exploreCard and v2, both kits). The native BuzzPill loses its fire, ticket and bookmark icons through the ignored prop.
  - The spinner span is now in the loading markup (v1 `snapshots`, v2).
  - There are new `Pop` wrappers: count-tick, with `translateY(0px)` native and `--pl-dur: 180ms` web, and the flame grow, with `scale(1)`.
  - The streak number changed from `scale(1)` to `translateY(0px)`.
  - `--pl-peak: 1.2` is on reaction pops.
  - Nothing else changed.
- Tests: some of the new tests are weak.
  - The native "a reaction count rolls" test is a regex over the source.
  - The web spinner test reads CSS text and does not cover the Reduce Motion block. That is why finding 1 got through.
  - Not counted as a separate finding.
- Fix hand-over (decision 144): it pastes its test counts (ui-web 1019, ui-native 1155, tokens 11, check-taste 4) and lists what is left (the `icon` prop and six callers; minors 4 to 12). It says honestly that `next build` was not run.
- Rules (point 6): the fix diff has no secrets, personal data, hard-coded paths, workflow changes or `main` changes. The commits are by "Jenga Labs" with a noreply address.

## Checks run in this session (base ee572458)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok.
- ui-web, `vitest run test/play.test.tsx test/systemRules.test.tsx test/buzzV2.test.tsx test/controls.test.tsx test/exploreCard.test.tsx test/snapshots.test.tsx test/v2.test.tsx`: Test Files 7 passed (7), Tests 750 passed (750).
- ui-native, `vitest run test/play.test.tsx test/systemRules.test.tsx test/buzzV2.test.tsx test/controls.test.tsx test/exploreCard.test.tsx test/v2.test.tsx`: Test Files 6 passed (6), Tests 731 passed (731).
- Typecheck (`tsc --noEmit`) and lint (`eslint .`) of ui-web and ui-native: all clean.
- `pnpm -r --filter "@tonightly/web..." run build`: passed. `turbo run build` could not start a child process in this container ("Exec format error"), so pnpm was used instead.
- `next start` on port 5181: five pages returned 200. The server was stopped afterwards.
- Chromium spinner check with the real CSS, with and without Reduce Motion (results above).
- Not run: the full suite, database tests (none apply), device tests, CI.

Tests: pass
Verdict: fix needed
