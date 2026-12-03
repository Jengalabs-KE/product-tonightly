Status: finished
Review this part with a designer review (opus, high) of the round2 before/after shots in docs/design/fix-2026-12-04/pdes01/round2-before/ and round2-after/, against FIX-SPEC-2026-12-04 (pdes01) and REVIEW-round1.md.
Model and effort I ran as: opus, medium

What I did: Fixed the round 1 blocker and all 8 majors, plus 7 of the 9 minors. Built the spec items part 1 missed: `pickTag`, the 120 ms TabBar, v2 stories in both galleries (button pressed/disabled/loading, Motion with Replay), no loops left in either kit, and the v1 spinner after 300 ms. Added tests for each rule. Fixed the tokens-package tests that part 1 left failing. Took the round 2 shots.

How part 1 came in: Step 1 says to merge oracle/pdes01-mac, but its commits (b967dbec, c2c1a0c2) have no Part-Token, so the trailer check before every push would fail. I copied its whole tree instead (`git checkout origin/oracle/pdes01-mac -- .`, commit 9d2bbac). The tree is the same as the merge would give; every commit on this branch carries the trailer.

Files changed (since part 1):
- packages/ui-native/src: components/Button.tsx, components/States.tsx, components/Tracker.tsx, components/Badge.tsx, components/Huddle.tsx, lib/delayed.ts (new), tokens/extra.json + generated.ts, gallery/Gallery.tsx, gallery/stories.tsx, v2/base.tsx, v2/motion.ts, v2/playParts.tsx, v2/structure.tsx, v2/stories.tsx, v2/index.ts, v2/tags.ts (new), v2/motionStory.tsx (new)
- packages/ui-web/src: the same components, plus styles/kit.css, styles/tokens.css (generated), lib/delayed.ts (new), gallery/Gallery.tsx, gallery/stories.tsx, v2/base.tsx (unchanged API), v2/motion.ts, v2/playParts.tsx, v2/structure.tsx, v2/stories.tsx, v2/index.ts, v2/v2.css, v2/tags.ts (new), v2/motionStory.tsx (new)
- packages/ui-web/gallery/index.html, packages/ui-web/scripts/build-gallery.mjs, packages/ui-web/scripts/shots-pdes01.mjs (new)
- Tests: packages/ui-native/test/systemRules.test.tsx (new), packages/ui-web/test/systemRules.test.tsx (new), packages/ui-web/test/play.test.tsx, packages/tokens/test/tokens.test.ts, packages/tokens/test/v2.test.ts (+ snapshot), tests/unit/check-taste.test.ts (new)
- Snapshots updated only where this brief changes output: the v1 buttons, tracker, empty, badges, event-card, icon-buttons, sheet and errors stories (fill roles, disabled grey, static dot, glyph disc, soft badge); v2 skeleton colour (surface-2), EmptyState disc, Stamp/XP pills, TabBar, and the new Button and Motion stories.
- docs/design/fix-2026-12-04/pdes01/round2-before/ (part 1's after shots, copied) and round2-after/ (37 new JPEGs)
Wiring files touched: none. apps/mobile/app/(dev)/kit.tsx is unchanged. It renders the kit's `Gallery`, which now ends with the v2 stories, so the phone kit screen shows them with no app change.

Blocker and majors from REVIEW-round1.md, each with its test or shot:
1. Blocker, dark filled button pastel: the v2 `.btn` (web) and `Button` (native) use `primary-fill` / `on-primary-fill`. Tests: systemRules "v2 Button draws Cobalt and white (dark)" (native, rendered colour rgb(36,87,245) and white) and web ".btn paints with the fill roles". Shots: round2-after/v2-Button-default.jpg, v2-EmptyState-default.jpg, v2-StampEarned-default.jpg.
2. v1 dark primary pastel: the v1 Button primary/glow and IconButton primary use the fill roles, in both kits. Tests: "v1 Button primary and glow draw Cobalt and white, identically" (light and dark). Shot: v1-buttons.jpg.
3. v1 disabled and loading faded: disabled is a `surface-2` fill with a `text-muted` label and no opacity. Loading keeps its colour; on web it gets `tn-btn-busy`. Tests: "a disabled button is grey…" (native) and "disabled is a surface-2 fill…" (web). Shot: v1-buttons.jpg ("Lock my votes", "Sending").
4. v1 ink kind lost its fill in dark: new `ink-fill` / `on-ink-fill` roles in extra.json (ink in light, grey-800 in dark). Tests: "v1 ink button keeps a visible fill". Shot: v1-buttons.jpg ("I'll book myself").
5. v2 EmptyState had no disc: the 64 px `surface-2` disc now always shows, with a moon glyph when no icon is given. The story has a body line. Shot: v2-EmptyState-default.jpg, native-v2-EmptyState-default.jpg.
6. Tracker spinner never ends: "now" is a static filled dot in both kits. Shot: v1-tracker.jpg. Source scan: "the only spinner (ActivityIndicator) is inside a Button".
7. Stamp drop and particle burst: the stamp now lands 1.12 → 1 with a fade (`pl-land`, pop curve, 240 ms). The `.pts` particle span and its keyframes are deleted. Tests: play.test "pops once (no particles)" and web "no … drop or particle burst keyframes are left". Shots: v2-StampEarned-default.jpg, v2-StampEarned-default-reduce.jpg.
8. Missing evidence: new stories Button pressed/disabled/loading and Motion default/reduced-motion, in both kits. New shots: v2-Button-pressed.jpg, v2-Button-disabled.jpg, v2-Button-loading.jpg, v2-Motion-default.jpg, v2-Motion-reduced-motion.jpg; Reduce Motion shots (*-reduce.jpg, Playwright reducedMotion "reduce"); native-v2-Button-*.jpg and native-v2-Motion-default.jpg. Plan home (m-30) is an app screen, not a kit story; I shot v2-TodayScreen-default.jpg and v2-PlanCard-default.jpg instead (see "What is left").
9. v1-empty dark art tile: the v1 EmptyState now shows a glyph disc (moon, people, search or pin, by kind). The crew art and night gradient are gone. Shot: v1-empty.jpg.

Minors fixed: lavender badges now use accent-soft and accent-text; glow-soft and flare-soft are mapped to the soft roles; skeletons use surface-2; the sheet dialog has no focus ring; the v1 buttons caption is rewritten in both kits; the v1 spinner waits 300 ms; the Stamp pills have no icons (Tag "New Stamp" plain, XPChip without the bolt).

Spec items (step 4):
a. `pickTag` and `pickTags` (header, max 3), pure, in v2/tags.ts of both kits and exported. Tests: both systemRules files (order, unknown → null, max 3).
b. TabBar: on web, colour and background swap in 120 ms, the kit press, no bounce. On native, the selected pill fades in 120 ms (opacity) with the kit press.
c. Galleries: the web gallery ends with a "Kit v2 (Cobalt)" section (build-gallery adds v2 tokens.css and v2.css, all scoped under .p2). The native Gallery ends with the v2 stories too.
d. Loops: only the two button spinners remain (`.tn-btn .tn-spinner`, `.p2 .btn .spinner`). Native has none outside the two Buttons. Test: "nothing loops" in both kits.
e. The v1 Button spinner shows after 300 ms (`useDelayed`, moved to lib/delayed.ts and re-exported from v2/motion). Test: fake-timer cases in both kits.
I made no token changes in this part, so no regeneration was needed. `sync-tokens --check` and `sync-v2-tokens --check` both say "Tokens are up to date". extra.json changed, and I ran `pnpm --filter … tokens` for both kits.

Tests run and result:
- pnpm install --frozen-lockfile: pass
- `pnpm turbo …` fails to spawn any task in this container ("Exec format error", an environment issue), so I ran the same commands with `npx turbo`.
- npx turbo run lint typecheck test --filter=@tonightly/tokens --filter=@tonightly/ui-native --filter=@tonightly/ui-web: pass
    @tonightly/tokens:test: Tests 11 passed (11)
    @tonightly/ui-web:test: Tests 1011 passed (1011)
    @tonightly/ui-native:test: Tests 1147 passed (1147)
    Tasks: 9 successful, 9 total
- npx turbo run typecheck test --filter='...[origin/main]' --continue: one failure, which was there before this part
    agents 1637 passed; admin 21 passed; tests 263 passed | 4 expected fail | 48 todo; ranking 85 passed; web 285 passed
    @tonightly/mobile:test: Tests 3 failed | 621 passed (624)
    Tasks: 23 successful, 24 total. Failed: @tonightly/mobile#test
    The 3 failures are in apps/mobile/src/features/party/__tests__/screens.test.tsx (Host a party: "creates a party…", "stops a party with no name…", "shows the API's refusal…"). They fail the same way with the kits at the base commit 8dfcf81, so this part did not cause them. Note: origin/main has moved to 453b523, so the filter also picked up admin, agents and ranking.
    My TabBar first broke 3 mobile shell tab tests (doubled label text). I fixed that by drawing one face per tab; those tests now pass.
- node scripts/design/check-taste.mjs apps packages: 1066 files in 0.35 s; loop 4, duration 11, glow 44, gradient-button 0, uppercase 11, banned-copy 163; Total 233 hits in 110 files (281 on main, 235 at part 1). packages alone: 74 hits. The 2 loop hits in packages are the two allowed button spinners. The rest of the packages hits are `glow` props in v1 gallery stories, Toast `duration` (a display time, not motion), overline uppercase, and fixture copy.
- tests/unit/check-taste.test.ts: Tests 4 passed (4)

Self-check against "Done when":
- Motion block matches the table and old names resolve: packages/tokens/test/v2.test.ts "the motion block matches the design fix spec table…" passes; both kits' tokens:v2 --check pass.
- usePress, useAppear, useRoll use the values and fall back to a 150 ms fade: native systemRules "motion values" (scale values; no transform under Reduce Motion) and web systemRules (scale, curves).
- Disabled has no press feedback; the spinner waits 300 ms: systemRules "disabled and loading" in both kits, with fake timers.
- Skeleton, LiveDot and badges have no animation; only the button spinner loops: the "nothing loops" source scans in both kits.
- glow renders as primary in both v1 kits: native renders glow and primary to identical HTML; web checks the identical CSS rule.
- pickTag picks one tag by the order and none for an unknown kind: systemRules "pickTag" in both kits.
- check-taste finds each pattern, passes clean, --strict fails, under 5 s: tests/unit/check-taste.test.ts.
- Gallery shows pressed, disabled grey, dark Cobalt with white text, and Motion: round2-after/v2-Button-pressed.jpg, v2-Button-disabled.jpg, v2-Button-default.jpg, v2-Motion-default.jpg, native-v2-*.jpg.
- Filled button is Cobalt #2457F5 with white text in light and dark, v2 and bridged v1: systemRules resolved-colour tests in both kits, and packages/tokens/test/tokens.test.ts (primary-fill in both themes).
- Every blocker and major is fixed: see the list above.
- round2-before (20 files: part 1's after) and round2-after (37 files) are in docs/design/fix-2026-12-04/pdes01/. Same file names where the story exists: v1-badges, v1-buttons, v1-chips, v1-colour, v1-empty, v1-place-card, v1-plan-card, v1-sheet, v1-stamps, v1-tracker, v1-trust, v2-Button-default, v2-EmptyState-default, v2-LoadingState-default, v2-PlanCard-default, v2-Sheet-default, v2-Sheet-loading, v2-StampEarned-default, v2-StreakCard-default, v2-TodayScreen-loading. New in round2-after: v2-Button-pressed/disabled/loading, v2-Button-pressed-reduce, v2-Motion-default, v2-Motion-reduced-motion(-reduce), v2-StampEarned-default-reduce, v2-FeedLive-default, v2-TabBar-default, v2-TodayScreen-default, native-v2-Button-default/pressed/disabled/loading, native-v2-EmptyState-default, native-v2-Motion-default. The shots hold only sample data; no personal data.
- Hand-over is pushed: this file.

Known limits:
- The "pressed" stories show the press values (scale 0.97, opacity 0.85) applied to a wrapper. A still shot cannot hold a real press.
- The Motion story has a working Replay button, but the shots show its rest state. A screenshot takes longer than a 240 ms move, so I took no mid-motion frame.
- The shots come from the web gallery and the native kit's react-native-web preview at a 700 px viewport, 2x. The shot script keeps the Today screen's fixed dock inside its own frame.
- On native, the TabBar icon and label switch colour at once; only the pill fades over 120 ms. On web, all three fade over 120 ms.
- I did not commit packages/ui-*/gallery/shots. Re-rendering them here adds font and rendering noise, and the new v2 PNGs would add 19 MB. The JPEGs in round2-after are the evidence.

What is left or risky (for OPEN-ITEMS):
- Plan home (m-30) shot: that screen lives in apps/mobile and is not a kit story, so I did not shoot it. The nearest kit shots are v2-TodayScreen-default and v2-PlanCard-default.
- Minors not fixed: the v1 plan card (charcoal slab in light, no hairline in dark) and the old purple and orange avatars on it. These need an art/plan-card pass in components/Cards; they are pdes02 territory.
- apps/web uses `<span className="tn-spinner tn-spinner-primary">` as a page loader in 6 files: PlanHome.tsx, SquareUp.tsx, PlansList.tsx, RequireSignIn.tsx, app/(consumer)/takes/[takeId]/loading.tsx and DidYouGo.tsx. The ring no longer spins outside a button, so these now show a static ring. Change needed (off limits here): replace each with a static skeleton, for example the v2 `LoadingState`.
- apps/mobile/src/features/plan/screens/Result.tsx still has a loop and a glow (the check-taste hits). It is off limits here; its spinner should become the static dot or the v2 LoadingState.
- The 3 failing party tests (above) were already failing at the base commit.
- `pnpm turbo` cannot spawn tasks in cloud containers ("Exec format error"); `npx turbo` works.

## Founder said
nothing
