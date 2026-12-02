Status: finished
Model and effort I ran as: opus (claude-opus-5-5), medium

What I did: added the decision 43 "Play and rewards" set to the v2 kit, native and web, on top of the reviewed kit (oracle/p5kit at a1737fb). It covers streak, Stamp earned, challenges, crew board, Tonight's drop, reactions, the live feed cards and level. It also has the 14 motions of motion.html (timing, easing, haptics, Reduce Motion fade). Every part has default, empty and loading stories with snapshots in light and dark, plus behaviour tests. The 90 prototype screens are mapped to kit parts below.

Branch: claude/p5kit-ui2-a1-nzx740. Base: a1737fb (= origin/oracle/p5kit). The brief says to bring the kit in with `git checkout origin/oracle/p5kit -- packages/...` as the first commit. My base already is oracle/p5kit, so those paths were identical and there was nothing to commit (`git diff --stat HEAD origin/oracle/p5kit -- packages` printed nothing). I did not merge.

Files changed (23, all under packages/ui-native, packages/ui-web, packages/tokens and this file):
- Shared rules and data, byte-for-byte the same in both kits (a test checks): `src/v2/play.ts` and `src/v2/playSample.ts`.
  - `play.ts` holds the data types, the XP table, the levels and the 14 motions.
  - It also has `motionPlan` (the full motion, or the Reduce Motion fade), the guardrail copy, `reactionLine`, `countdownText`, `sortBoard` and `confettiPieces`.
  - `playSample.ts` is made-up data, with initials only.
- packages/ui-native:
  - New: `src/v2/playParts.tsx` (the parts), `src/v2/playStories.tsx`, `test/play.test.tsx`.
  - Changed: `src/v2/base.tsx` (27 more Phosphor icons), `src/v2/haptics.tsx` (adds "soft" and "rigid"), `src/v2/index.ts`, `src/v2/stories.tsx` (adds the play stories), and the snapshot file (additions only).
- packages/ui-web:
  - New: the same three files.
  - Changed: `src/v2/base.tsx` (the same icons), `src/v2/v2.css` (new "play and rewards" block), `src/v2/index.ts`, `src/v2/stories.tsx`, `tsconfig.build.json` (keeps the play stories out of dist), and the snapshot file (additions only).
- packages/tokens: `test/v2.test.ts` has two new tests. Motion durations and easing must equal `design/prototype-v2/tokens.css`. The colours the play screens use must exist. No token value changed: prototype v2's tokens.css on main is identical to the copy the kit was already checked against (`diff` printed nothing).
- No new dependency, no buzz/ path, nothing outside the three packages.

Parts (same names and props in both kits; web uses onClick where native uses onPress):

| Part | States with a story | What it does |
| --- | --- | --- |
| ProgressRing, ProgressBar | default, empty (0), loading, full | XP, challenges and level rings; spoken label, aria-valuenow |
| Flame, XPChip, StampBadge, WeekDots | default (+ muted flame, glass chip, prim/ink/lock stamp) | small parts; the flame is the one warm colour (warning-300 to error-300) |
| StreakCard | default, empty (no streak: "Start a plan"), loading, paused | crew streak hero with weeks; streak-grow motion |
| StampEarned | default, empty, loading, reduced-motion | the full-screen moment: drop, shine, confetti, places, next Stamp; success haptic once |
| ChallengeCard, ChallengeList | default, empty, loading | month's big one; "Yours this month" and "Done" |
| CrewBoard | default, empty (no XP), loading, two-people | podium and rows; moves are grey or green, never red; nobody called last |
| DropCard, WrappedDrop, DropStreak | open (default), wrapped (countdown), ready (Unwrap), empty (no drop today), loading | Tonight's drop inline and full; drop-reveal motion; medium haptic on Unwrap (native) |
| ReactionBar, ReactionSummary | default, small with Want to go, empty, loading | Yummy, Helpful, Found it; tap fills, pops, bursts and ticks the count; light haptic (native) |
| NewFromFriendsPill, FriendsOutCard, FriendStreakCard, ChallengeFeedCard | default, empty, loading | the feed-live cards; passive updates never buzz |
| LevelChip, LevelCard | default, empty, loading | level ring, the five-level ladder, last 7 days |
| PlayTip, Confetti, Pop, useReducedMotion | default, reduced-motion | tip card; brand confetti (Reduce Motion: none); the motion wrapper |
| FeedLive (story) | default | the live parts in the order of the `feed-live` screen |

## Screen map: all 90 prototype v2 screens

Key: **B** = built in the v2 kit before this part. **N** = new in this part. **V1** = exists only in the v1 kit (needs a v2 port). **—** = nothing in the kit yet; the screen is composed in the app, or needs a new part later. "Base" means Text, Button, Tag, Icon, Photo, Avatar, AvatarStack and Skeleton (all B).

| # | Screen (id) | Kit parts it needs | Status |
| --- | --- | --- | --- |
| 1 | tonight | TodayScreen, TodayFeed, LargeTitleHeader, SearchField, PlanCard, Shelf, PlaceCard, TrendingCard, EventCard, TakeCard, FeedRow, CollectionTile, TabBar, LevelChip | B (+ N LevelChip) |
| 2 | explore-up | Sheet, SegmentedControl, TrendingCard rows, CollectionTile | B; SegmentedControl V1 |
| 3 | buzz | Sheet, GroupedList; buzz label and sources | B; buzz label is its own workstream (not kit) |
| 4 | explore | map, SearchField, Chip, Sheet, PlaceCard | B; map —, Chip V1 |
| 5 | place | Photo gallery, Tag, AvatarStack, GroupedList, Button, rating rows | B; rating-by-source rows V1 (Freshness, SourceLine, TrustLabel) |
| 6 | plans | LargeTitleHeader, SegmentedControl, PlanCard, FeedRow, TabBar | B; SegmentedControl V1 |
| 7 | new-plan | Sheet, Chip, Button | B; Chip V1 |
| 8 | plan-options | Sheet, GroupedList, PlaceCard, SearchField | B |
| 9 | plan-share | Sheet, message preview, Button | B; preview bubble V1 (MyBubble) |
| 10 | plan-home | PlanCard, AvatarStack, GroupedList, Countdown, Button | B; Countdown V1 |
| 11 | huddle | SwipeCard, RoundVoteButtons (In, Maybe, Pass) | V1 (HuddleVote, SwipeCard) |
| 12 | its-on | celebration title, Confetti, Photo, Button | B + N Confetti; "Everyone's in." motion in MOTIONS |
| 13 | booking | Sheet, GroupedList, TextField, Button | B; TextField V1 |
| 14 | booked | pass card, Button | B parts; pass card — (booking-pass motion spec is N) |
| 15 | square-up | SegmentedControl, GroupedList, Button | B; SegmentedControl V1 |
| 16 | activity | LargeTitleHeader, GroupedList, FeedRow, unread dot | B |
| 17 | me | GroupedList, Avatar, StampBadge row | B + N StampBadge |
| 18 | guest | PlanCard poster, PlaceCard, Button | B |
| 19 | guest-done | EmptyState-style title, TextField | B; TextField V1 |
| 20 | tonight-android | same as tonight with Material 3 bars | B look on iOS rules; Material 3 variant — |
| 21 | place-android | as place, Material 3 | — (Material 3 variant) |
| 22 | huddle-android | as huddle, Material 3 | V1 HuddleVote; Material 3 — |
| 23 | welcome | Photo, Wordmark, Button | B; Wordmark V1 |
| 24 | phone | TextField, Button | V1 TextField |
| 25 | code | code field | V1 TextField |
| 26 | tonight-new | PlanCard empty, EmptyState, Shelf, PlaceCard (no photo) | B |
| 27 | ask | Tilly line, PlaceCard, GroupedList | B; TillyBubble V1 |
| 28 | tilly | TillyBubble, MyBubble, PlaceCard, AskBar | V1 |
| 29 | take | Sheet, Stars, GroupedList, Button | B; star input V1 |
| 30 | seen | SegmentedControl, TakeCard, ReactionBar | B + N ReactionBar; SegmentedControl V1 |
| 31 | profile | Avatar, numbers, StampBadge row, LevelChip | B + N |
| 32 | settings | GroupedList, Toggle | B; Toggle V1 |
| 33 | persona | Chip tiles, Button | V1 Chip |
| 34 | allergies | Chip tiles, severity | V1 Chip |
| 35 | diet | Chip tiles | V1 Chip |
| 36 | taste | photo tiles (CollectionTile-like), Button | B |
| 37 | perm-location | EmptyState, Button | B |
| 38 | search | SearchField, GroupedList rows with one Tag | B |
| 39 | filters | Sheet, Chip, Toggle, TimeRangeSlider | B Sheet; rest V1 |
| 40 | collection | LargeTitleHeader, PlaceCard | B |
| 41 | weekend | Shelf, EventCard | B |
| 42 | right-now | GroupedList rows, Tag | B |
| 43 | menu | SearchField, Chip, GroupedList | B; Chip V1 |
| 44 | reviews | SegmentedControl, TakeCard, ReactionBar, SourceLine | B + N; SourceLine V1 |
| 45 | event | Photo, Tag, AvatarStack, Button | B |
| 46 | saves | SegmentedControl, CollectionTile, PlaceCard | B; SegmentedControl V1 |
| 47 | invite | GroupedList, AvatarStack, SearchField | B |
| 48 | availability | TimeRangeSlider, Button | V1 |
| 49 | private-needs | Chip, Toggle | V1 |
| 50 | suggest | SearchField, PlaceCard, PitchCounter | B; PitchCounter V1 |
| 51 | vote-list | RoundVoteButtons with live totals | V1 |
| 52 | deciding | short drumroll moment | — (motion only) |
| 53 | booking-tracker | TrackerSteps | V1 |
| 54 | re-plan | PlanCard, GroupedList, Button | B |
| 55 | crews | GroupedList, AvatarStack, FriendStreakCard-style crew streak | B + N StreakCard |
| 56 | plan-chat | TillyBubble, MyBubble, poll | V1; poll — |
| 57 | night | PlanCard, GroupedList, Button | B |
| 58 | running-late | Sheet, Chip, Button | B; Chip V1 |
| 59 | home-safe | EmptyState-style, Button | B |
| 60 | take-voice | Sheet, voice draft, Stars | B Sheet; voice row — |
| 61 | party-new | Sheet, TextField, Chip | V1 |
| 62 | party-host | PlanCard, GroupedList | B |
| 63 | party-guest | PlanCard poster, Button | B |
| 64 | submit-event | Photo, GroupedList, TextField | B; TextField V1 |
| 65 | report | Sheet, GroupedList (choices) | B |
| 66 | privacy | GroupedList, Toggle | B; Toggle V1 |
| 67 | notif-settings | GroupedList, Toggle | B; Toggle V1 |
| 68 | whatsapp | chat bubbles | V1 bubbles (outside the app frame) |
| 69 | streak | StreakCard, WeekDots, Flame, PlayTip, ProgressBar, StampBadge, GroupedList | **N** |
| 70 | stamp-earned | StampEarned (Confetti, StampBadge, XPChip, ProgressBar, ReactionSummary-style faces) | **N** |
| 71 | challenges | ChallengeCard, ChallengeList, ProgressRing, XPChip, LargeTitleHeader | **N** |
| 72 | crew-board | CrewBoard, PlayTip, SegmentedControl, Chip | **N**; SegmentedControl, Chip V1 |
| 73 | drop | DropCard (full), DropStreak, WrappedDrop, ProgressRing | **N**; "your last drops" grid uses B Photo |
| 74 | reactions | ReactionBar, ReactionSummary, TakeCard parts, comments in GroupedList | **N**; comment composer — |
| 75 | feed-live | NewFromFriendsPill, FriendsOutCard, DropCard (wrapped), ReactionBar (small), FriendStreakCard, ChallengeFeedCard, LevelChip, FeedRow | **N** |
| 76 | level | LevelCard, ProgressRing, XPChip, GroupedList (XP_RULES) | **N** |
| 77 | venue-claim | web forms | — (venue site, plan step 9) |
| 78 | venue-listing | web forms | — |
| 79 | venue-menu | web table | — |
| 80 | venue-bookings | web table | — |
| 81 | venue-reviews | TakeCard, reply box | B TakeCard; rest — |
| 82 | admin-queue | admin table | — (admin console, plan step 10) |
| 83 | admin-takedowns | admin table, 24-hour clock | — |
| 84 | admin-desk | admin table | — |
| 85 | admin-sources | admin switches | — |
| 86 | web-home | TodayScreen (wide), PlanCard, Shelf | B |
| 87 | web-place | Photo gallery, action card, Button | B |
| 88 | web-guest | PlanCard poster, PlaceCard, Button | B |
| 89 | web-home-390 | TodayScreen | B |
| 90 | web-place-390 | as place | B |

Counts (from the Status column): all 8 "Play and rewards" screens (69 to 76) are covered by new parts. Of the other 82, 57 start with B parts (many still need a V1 piece ported), 15 rest mainly on V1 parts, and 10 have nothing in the kit yet (8 venue and admin screens, place-android and deciding).

The 14 motions (MOTIONS in play.ts) and which part plays them: reaction-burst (ReactionBar), everyone-in (Confetti and the app's title), vote-swipe (v1 Huddle), stamp-earned (StampEarned), streak-grow (StreakCard), count-tick (FriendsOutCard), drop-reveal (DropCard), pull-refresh (app ScrollView), skeleton (Skeleton, already pulses on web), tab-bounce (TabBar: haptic only, no bounce yet), booking-pass (app), xp-fill (LevelCard and ProgressRing), new-pill (NewFromFriendsPill), rank-up (CrewBoard).

Tests run and result (all in this container, Linux, node 20; no CI, no workflow touched):
- `pnpm install --frozen-lockfile`: packages installed from the lockfile. It ended with ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts are not approved in this container), the same as the earlier parts. esbuild runs.
- `pnpm --filter ./packages/tokens typecheck`: pass. `lint`: pass. `test`: pass.
    Test Files  2 passed (2)
         Tests  11 passed (11)   (was 9)
- `pnpm --filter ./packages/ui-native typecheck`: pass. `lint`: pass. `test`: pass.
    Test Files  8 passed (8)
         Tests  668 passed (668)   (was 495)
- `pnpm --filter ./packages/ui-web typecheck`: pass. `lint`: pass. `test`: pass. `build`: pass (dist has no stories).
    Test Files  7 passed (7)
         Tests  615 passed (615)   (was 444)
- Snapshot files: only additions for the new stories. No existing snapshot changed: `git diff --numstat a1737fb..HEAD -- '*.snap'` shows 252 added, 0 deleted (native) and 240 added, 0 deleted (web).
- Browser check: I bundled the web play stories with esbuild and rendered them in headless Chromium at 393 wide, light and dark. I looked at the shots. That check found three layout bugs, now fixed and tested: the drop card's buttons overflowed, the board's "no change" mark drew as a square, and the challenge count wrapped. Shots were in my scratchpad only; none are committed.

Self-check against the brief:
- Every prototype screen is mapped to kit components: the table above has all 90 ids. I read them from `screens-*.js` on origin/main (90 `screen(`/`droid(`/`desk(` calls). It says honestly which are new, which were already built, which are v1-only and which have nothing yet.
- Each new component renders its states in light and dark:
  - `playStories` has default, empty and loading for the 12 parts in `PLAY_TRIAD`, plus extra states (paused, wrapped, ready, reduced-motion, two-people, small, full).
  - `test/play.test.tsx` in each kit checks for each part that the three stories exist, that loading shows aria-busy placeholders, and that the part renders in light and dark (web also checks the `.p2-light` and `.p2-dark` root).
  - Every story is snapshotted in light and dark by the existing loop in `test/v2.test.tsx`: 120 new snapshots per kit.
  - The existing accessibility test also passes on every new story. It caught one unlabelled progress bar, now fixed.
- Tokens match the prototype:
  - The existing snapshot of `src/v2/generated.ts` is unchanged.
  - The existing test checks every colour, radius, space and theme value against `design/prototype-v2/tokens.css`.
  - The new test checks the 5 durations and 4 easings against `--dur-*` and `--ease-*`.
  - The prototype tokens.css on main equals the copy the test reads.
  - The web test checks that the play CSS writes no colour of its own (only `#fff` inside color-mix) and that the crew board CSS never uses an error colour.
- No buzz/ folder touched: `git diff --name-only a1737fb..HEAD | grep -i buzz` printed "no buzz paths". `git diff --stat a1737fb..HEAD`: 23 files changed, 3505 insertions(+), 3 deletions(-). Every path is under packages/ui-native, packages/ui-web, packages/tokens or .handover/p5kit-ui2.md.
- Hand-over says `Status: finished` and is pushed: this file, committed and pushed on claude/p5kit-ui2-a1-nzx740. Every commit since a1737fb carries the part trailer (the awk check printed nothing).

Known limits:
- Native motion uses React Native's Animated with the token "pop" spring and the token curves. I did not run it on a device or simulator; tests run through react-native-web. Native confetti is frozen, as in the prototype shots; it does not fall. Reduce Motion follows `AccessibilityInfo`, and the `reduceMotion` prop forces it.
- The web Stamp shine plays once (the spec says once). The prototype's board loops it.
- The flame on native is a solid warning-300 icon. The warm gradient needs a masked gradient (react-native-svg mask or expo-linear-gradient), which I left out to add no dependency. The web has the gradient on the week dots only.
- Tab icon bounce (motion 10), pull to refresh (8) and the booking pass (11) are in the motion table, but their animation belongs to the app or a later TabBar change. Vote swipe (3) is in the v1 Huddle.
- Some prototype pieces are still V1-only and need a v2 port: SegmentedControl, Chip, Toggle, TextField, Countdown, TrackerSteps, HuddleVote/SwipeCard, chat bubbles, and the rating-by-source and Freshness rows. Comments with the composer, the "your last drops" grid and the booking pass have no kit part yet.
- No Material 3 variants. No venue or admin parts.
- The crew board, challenges and XP need data rules in `docs/product/05` and `18` before the build (MOTION-AND-PLAY.md says so). The kit only draws what it is given.
- The play stories are not added to the gallery pages; they feed the tests, as the UI-1 stories do.

What is left or risky:
- Native avatars and the tinted button in dark mode sit close to the card colour (kit behaviour from UI-1, not changed here).
- `play.ts` and `playSample.ts` are copies in both kits, like `feed.ts`. A test fails if they drift.
- Round-1 and round-2 review minors on the UI-1 kit (sheet focus trap, stacked Esc, and so on) were not in this part's scope and are still open.

## Founder said
nothing
