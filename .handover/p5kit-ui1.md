Status: finished
Model and effort I ran as: opus, medium

What I did: built the UI-1 kit from prototype v2 (decision 41) as a separate `v2` entry in tokens, ui-native and ui-web, so the apps that use the v1 kit keep working. It has brand v2 Cobalt tokens checked value by value against the prototype, the five tabs, a large title, a sheet, photo-first cards, Take and plan cards, empty and loading states, and haptics on native. The decision 42 Today feed is composed on made-up data, with the buzz label as a slot. Every state has a story, with snapshots in light and dark.

Files changed:
- packages/tokens: scripts/build.mjs, scripts/lib.mjs (source name and system-font option), src/v2/{generated.ts,tokens.css,index.ts} (new), test/v2.test.ts (+ snapshot), package.json (exports ./v2 and ./v2/tokens.css), README.md. The v1 generated files are unchanged.
- packages/ui-native: src/v2/{theme,haptics,base,structure,cards,today,stories}.tsx and src/v2/{feed,sample,tokens,index}.ts (new), scripts/sync-v2-tokens.mjs (new), test/v2.test.tsx (+ snapshot), package.json (export ./v2, script tokens:v2), README.md.
- packages/ui-web: the same src/v2 set plus src/v2/v2.css and src/v2/tokens.css, scripts/sync-v2-tokens.mjs (new), scripts/copy-css.mjs (writes dist/v2.css), tsconfig.build.json (leaves stories out of dist), test/v2.test.tsx (+ snapshot), package.json (exports ./v2 and ./v2.css, script tokens:v2, build checks v2 tokens), README.md.
- .handover/p5kit-ui1.md
- No new npm dependency. phosphor-react-native, @phosphor-icons/react, react-native-svg and esbuild were already in the packages. Haptics go through an engine the app passes in (expo-haptics), so the kit does not depend on it.

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed from the lockfile, but the command ended with ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts not approved in this container). This is a container setting, not the lockfile. esbuild still runs.
- `pnpm --filter ./packages/tokens typecheck`: pass. `lint`: pass. `test`: pass.
    Test Files  2 passed (2)
         Tests  9 passed (9)
- `pnpm --filter ./packages/ui-native typecheck`: pass. `lint`: pass. `test`: pass.
    Test Files  7 passed (7)
         Tests  494 passed (494)   (348 v1, as before, + 146 v2)
- `pnpm --filter ./packages/ui-web typecheck`: pass. `lint`: pass. `test`: pass. `build`: pass (writes dist/v2 and dist/v2.css).
    Test Files  6 passed (6)
         Tests  441 passed (441)   (294 v1, as before, + 147 v2)
- Extra check on the apps that use the kits. I changed no file in them.
  - `pnpm --filter ./apps/mobile test`: 22 files, 395 tests passed.
  - `pnpm --filter ./apps/web test`: 138 passed, 1 failed. The failure is `app/(venue)/_tests/mock.test.ts` "uploads": it expected 200 and got 410 from the venue upload mock. It does not involve the kits.
  - App typechecks show errors only in files outside my scope (`apps/web/src/consumer/plan/squareup-action.ts`, `apps/api/src/modules/plans/*`). None of the errors point at the kits or tokens.
  - `pnpm turbo run ...` could not start child processes in this container ("Exec format error"), so I ran each package directly.
- No CI was run, and no workflow was touched.

Self-check against the brief:
- Tokens match prototype v2 values. `packages/tokens/test/v2.test.ts` keeps a snapshot of `src/v2/generated.ts`. It also reads `design/prototype-v2/tokens.css` and checks every `--color-*`, `--radius-*` and `--space-*` value (more than 80) and every `.theme-light` and `.theme-dark` role against our generated CSS. All pass. The values come from `brand/v2/tokens.json`, the same source as the prototype.
- Each component renders its default, empty and loading state. `stories.tsx` in each kit has default, empty and loading stories for LargeTitleHeader, Sheet, PlaceCard, EventCard, TrendingCard, TakeCard, PlanCard, FeedRow, CollectionTile, Shelf, TodayFeed and TodayScreen. For each of those 12, `test/v2.test.tsx` checks that all three stories exist and that the loading story renders `aria-busy` placeholders. It also checks the empty copy: "No photo yet", "Nothing planned. Yet." with Start a plan, the sheet and shelf empty messages, and the brand's "Your feed is quiet..." on an empty feed. Every story is snapshotted in light and dark. The simpler parts (TabBar, SectionHeader, Button, Tag, AvatarStack, SearchField, EmptyState, LoadingState) have default stories and their own state stories. TabBar has one story per active tab and one with no photo. SectionHeader has one without See all.
- The tab bar shows Today, Explore, Plans, Activity, Me in that order. Test "shows Today, Explore, Plans, Activity, Me in that order", in both kits, checks the `TABS` constant and the rendered `role=tab` names. Native also tests the selection haptic. Web also tests the arrow keys.
- The Today section list has the six sections of decision 42 in order. Test "has the six sections in order", in both kits, checks `TODAY_SECTIONS` and the rendered `<section>`/region names: Tonight near you, Trending in Nairobi, This weekend, From your friends, New this week, Collections. Other tests cover:
  - the order holds while loading;
  - an empty feed shows only friends, with its message;
  - the city is a parameter;
  - the buzz slot draws on each trending card, and nothing draws without it;
  - See all on friends reports "friends", which the app uses to open Seen.
- No buzz/ folder touched. `git diff --name-only 1788b1b..HEAD | grep -i buzz` printed nothing ("no buzz paths"). `git diff --stat 1788b1b..HEAD` reported: 45 files changed, 5873 insertions(+), 22 deletions(-). Every path is under packages/tokens, packages/ui-native, packages/ui-web or .handover. The trending card takes the label through `buzz` (a ReactNode prop), and the feed through `renderBuzz`.
- The hand-over says `Status: finished` and is pushed. This file is committed and pushed on claude/p5kit-ui1-a1-7a90mc.

Known limits:
- v2 is a separate entry (`@tonightly/ui-native/v2`, `@tonightly/ui-web/v2` with `v2.css`, `@tonightly/tokens/v2`). The v1 kit and v1 tokens are unchanged. Moving the app screens onto v2 and then retiring v1 is later work (plan steps 6 to 8).
- I checked the look on the web kit only. I rendered the web TodayScreen in headless Chromium, light and dark, and compared it with `design/prototype-v2/shots/tonight-light.png`: it is close. Native was checked through snapshots in react-native-web, not on a device or simulator.
- The kit does not draw the glass blur on native. It uses a translucent surface; the real blur needs expo-blur in the app. The web kit uses backdrop-filter.
- Haptics need the app to pass an engine. The README shows the expo-haptics mapping. Without an engine they do nothing.
- Icons are Phosphor, as in the prototype, standing in for SF Symbols and Material Symbols.
- The Android Material 3 variants (`tonight-android`) are not built. The kit follows the iOS 26 look on both platforms.
- The dark Today "full-bleed poster" hero is not built. In dark mode the plan card keeps its card shape.
- The large-title collapse is wired through `useCollapsingTitle`. The transition is a switch, not an animation.
- The sample data uses the prototype's hotlinked Unsplash stand-in photos and made-up names. Avatars are initials, so there are no faces and no personal data.
- The v2 stories are not added to the existing gallery pages. They feed the snapshot tests.

What is left or risky:
- feed.ts and sample.ts are copies in both kits, like the v1 shared files. A test fails if they drift.
- The tokens test reads `design/prototype-v2/tokens.css`. If the prototype is rebuilt from a changed brand file, run `pnpm tokens` and `pnpm tokens:v2` in both kits.

## Founder said
nothing
