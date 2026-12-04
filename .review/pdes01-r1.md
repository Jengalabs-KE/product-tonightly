Round: 1
Findings: 12
Blockers: 1
Majors: 2

Scope: `git diff ad6fffae...c60ad06b` (oracle/pdes01 against main), judged against `docs/design/FIX-SPEC-2026-12-04.md` (on oracle/plansy-design-audit-mac), section `## pdes01` and the System rules. Hand-over read: `.handover/pdes01-fix1.md`.

Was round 1 earned (decision 144 (6))? Yes. The hand-over has a definition of done with a test or shot for each item, the lint, typecheck and test runs of the three kit packages pasted, the wider `...[origin/main]` run (3 party test failures it says were already on the base), and a self-check. Nothing is missing.

What is good: the motion block matches the rule 2 table, and the old names resolve. The filled button is Cobalt with white text in light and dark, in both kits, v1 and v2. Disabled is grey with a muted label. Nothing loops except the two button spinners: the spec's grep shows only `v2.css:206` and `kit.css:86`. The skeleton, live dot, tracker and v1 empty art are static or gone. The bridge passes the contrast tests. `pickTag` is right. `check-taste.mjs` runs in under a second.

1. [blocker] packages/ui-web/src/components/Button.tsx:26 and packages/ui-web/src/v2/base.tsx:80. Both web Buttons now call `useDelayed`, which uses `useState` and `useEffect`. Neither file, and no other file in ui-web, has `"use client"`. Several Next pages render the v1 `Button` as a React Server Component:
   - `apps/web/app/(consumer)/explore/page.tsx:72`
   - `SearchView.tsx:29,74`, used by `/search` and `/map`
   - `AskForm.tsx:11`, used by the home page `(consumer)/page.tsx:60`, `/ask` and `not-found`

   Next's server build of React has no hooks: `require('next/dist/compiled/react/react.react-server.js')` gives `typeof useState === "undefined"`. So `/`, `/ask`, `/explore`, `/search` and `/map` throw on render (`useState is not a function`) once this merges. A repro calling both Buttons outside a client render also failed: "Named export 'useEffect' not found" under `--conditions=react-server`, and "Invalid hook call" under plain React. The web tests miss this because jsdom uses the client React.

   Fix: make the 300 ms wait CSS-only and drop the hook from both Buttons. For example, render the spinner whenever `loading` and give it `opacity: 0; animation: tn-show 0s linear 300ms forwards`, and the same for `.p2 .btn .spinner`. Add a test that the Button modules import no React hooks, or that they render under the react-server condition.

2. [major] packages/ui-native/src/v2/base.tsx:153-165 and packages/ui-web/src/v2/base.tsx:101. The spec's pdes01 file list says "`Tag` takes one tone and no icon except the static live dot", and rule 6 says the same. `Tag` still takes `icon`, and the kit's own parts still draw icon tags in both kits:
   - `playParts.tsx`: "This month's big one" with fire, "Picked for you" with sparkle
   - `buzz.tsx`: trend-up
   - native `exploreCard.tsx:326`: trend-up
   - `stories.tsx:21`
   - `controlsStories.tsx`: "Unconfirmed" with warning

   The hand-over does not mention this item. Fix: remove the `icon` prop (keep only the static live dot for `kind="live"`) and update the callers and snapshots.

3. [major] packages/ui-native/src/v2/playParts.tsx:74-88 and :269, packages/ui-web/src/v2/v2.css:258, packages/ui-native/src/v2/play.ts:228. The play parts took the rule 10 durations but not the rule 10 motions:
   - Native `Pop` scales every pop motion from 0.6 to 1. A reaction should go 1 → 1.2 → 1, and a Stamp should go 1.12 → 1 with a fade.
   - Native `Pop` skips the first render, so the native StampEarned (shown "on next app open", that is, on mount) does not move at all. The web Stamp was fixed (`pl-land`); the native one was not.
   - The web `pl-pop` keyframe now starts at opacity 0 and scale 0.9, so a tapped reaction icon blinks out and fades back in, where it should grow 1 → 1.2 → 1.
   - No tally or count roll on reactions (rule 10: "count rolls 180 ms").
   - The streak number pops where it should roll, and the flame has no 0.92 → 1.
   - The `vote-swipe` haptic is `medium`, but rule 10 says `selection`.

   Fix: give `Pop` a per-motion from/peak scale (1 → 1.2 → 1 for a reaction, 1 → 1.12 → 1 for a vote, 1.12 → 1 with a fade for a Stamp, playing on mount for the Stamp), use `useRoll` for counts, and set the vote haptic to `selection`. Add a test per moment.

4. [minor] packages/ui-web/src/v2/motion.ts. The spec asks for `usePress()`, `useAppear()` and `useRoll()` in both kits' `motion.ts`. The web file has only constants. Web press exists only as CSS on `.btn` and `.tab`, so screen groups pdes04 to pdes11 will each write their own web appear and roll. Also, the native `usePress({ row: true })` brings the highlight in over 120 ms, but rule 3 says rows show it in 0 ms. Fix: add class helpers or hooks for press, appear and roll on web, and use a 0 ms press-in for rows.

5. [minor] packages/ui-native/src/v2/structure.tsx:207 and packages/ui-web/src/v2/structure.tsx:147. The `Sheet` now rises on `spring.gentle`, but closing still unmounts it at once (`if (!open) return null`). Rule 2 asks for a 180 ms exit, and "Back always reverses the way in". The native rise also starts from a fixed 480 px, not from the sheet's own height. Fix: keep the sheet mounted through a 180 ms exit on the standard curve, and start the rise from the sheet's measured height.

6. [minor] packages/ui-native/src/a11y/pairs.ts:43,51 and the web twin. The contrast gate still checks the old roles: `on-primary` on `primary` and `on-accent` on `accent`. The kits now draw `on-primary-fill` on `primary-fill`, `accent-text` on `accent-soft` and `on-ink-fill` on `ink-fill`. None of these drawn pairs is in `pairs.ts`, so the bridge's gate does not test what is on screen. Fix: point those rows at the roles the components use, and add the ink-fill pair.

7. [minor] packages/ui-native/scripts/sync-tokens.mjs:17, packages/tokens/scripts/build.mjs:9 and both `playParts.tsx` Confetti comments. The v1→v2 bridge is listed in the spec as an optional decision for Nilay (Decisions item 4, not 3, as the code says). Confetti is still open there (item 2), but the code says "Nilay, 4 Dec: no confetti". The hand-over does not record that Nilay said yes to the bridge. Fix: cite where Nilay decided, or flag both as pending in the hand-over and OPEN-ITEMS.

8. [minor] docs/design/fix-2026-12-04/pdes01/. The shots break rule 12:
   - 11 round2-after JPEGs are over the 150 KB cap. `v2-TodayScreen-default.jpg` is 1.8 MB; StampEarned is 312 KB.
   - The shots use a 700 px viewport, not the 393 × 852 / 320 × 640 sizes.
   - There is no 320 px or long-name shot.
   - There is no `.shots/pdes01` folder.
   - The acceptance item "plan home (m-30) shot" is not met. The hand-over explains why, and the v1 glow-as-primary test covers the cause.

   Fix: re-encode the shots under 150 KB at the rule 12 sizes.

9. [minor] packages/ui-native/src/v2/structure.tsx:272 and packages/ui-web/src/v2/structure.tsx:185 (and the v1 `States.tsx` in both kits). Rule 8 wants the EmptyState body as one line of Subheadline (15/20) in `text-2`. It is Body (17/22). Fix: use the subheadline variant.

10. [minor] scripts/design/check-taste.mjs:345,355. The loop rule flags the two allowed button spinners, so `--strict` over `packages` can never pass. The duration rule already exempts spinner lines; the loop rule does not. Fix: the same spinner exemption for `loop`, limited to `.btn .spinner` and `.tn-btn .tn-spinner`.

11. [low] brand/v2/tokens.json, `motion.easing.bounce`. The spec table says `bounce` "is removed". It is kept as an alias of `pop`. This is harmless, but it differs from the spec. Fix: note it as a deliberate alias in the hand-over, or remove it once callers use `pop`.

12. [low] packages/ui-web/src/v2/base.tsx:82. A loading v2 web Button drops `onClick` but is not disabled, so it still shows the press feedback and has no `aria-disabled`. The v1 kit disables it. Also, the v1 buttons gallery shows a white "Vote" pill in dark (rule 12 dark check). Fix: `aria-disabled` and no `:active` press while busy, and show the white kind only over a photo in the story.

Tests: pass

Run in this session (base c60ad06b; `pnpm install --frozen-lockfile --config.strict-dep-builds=false` ok):
- packages/tokens: test/tokens.test.ts + test/v2.test.ts. Test Files 2 passed (2), Tests 11 passed (11).
- packages/ui-native: test/play.test.tsx + test/systemRules.test.tsx. Test Files 2 passed (2), Tests 69 passed (69).
- packages/ui-web: test/play.test.tsx + test/systemRules.test.tsx + test/tokens.test.ts. Test Files 3 passed (3), Tests 67 passed (67).
- tests/unit/check-taste.test.ts: Test Files 1 passed (1), Tests 4 passed (4).
- Also run as the bridge gate: ui-native and ui-web test/contrast.test.ts, Tests 166 passed (166) each.
- Typecheck: @tonightly/tokens, @tonightly/ui-native, @tonightly/ui-web, @tonightly/tests: all exit 0.
- `node scripts/design/check-taste.mjs apps packages`: Total 233 hits in 110 files, which matches the hand-over's baseline.
- The spec's acceptance grep `grep -rn "infinite\|Animated.loop\|withRepeat" packages/` gives only `ui-web/src/v2/v2.css:206` and `ui-web/src/styles/kit.css:86` (the two button spinners).
- Not run: `next build` / a Next server render of apps/web. Finding 1 was shown instead with Next's own compiled `react.react-server.js` (no `useState`) and a react-server-condition import of the Buttons. No database tests apply.

Verdict: fix needed
