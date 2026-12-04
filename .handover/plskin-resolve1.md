Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Resolved all 17 conflicted files, keeping main's behaviour and wording in plskin's v2 look. Updated tests and snapshots for the intended differences.
Typecheck and lint pass. The suite is NOT fully green: 750 of 755 pass; 4 failures need files outside my list, 1 was a load flake.

Files changed (under apps/mobile/src/; "main" = e5260c04, "plskin" = 01c13b16):
- features/ask/components/TurnView.tsx: plskin spacing and tinted buttons; main's "Closest we have", "Tilly is thinking", failure test IDs and icons (the two main parts redrawn with tokens).
- features/ask/voice/VoiceSheet.tsx: main's "Voice is coming soon" sheet, drawn with shell/ui. Dropped plskin's restyled hold-to-talk and consent steps (main removed that behaviour).
- features/explore/ExploreScreen.tsx: plskin's Shelf rows and layout; main's pull to refresh, Trending, empty rows, See all in every state. Dropped: section icons; main's "Loading <title>" row (plskin's skeleton kept).
- features/explore/FeedScreen.tsx: plskin gutters; main's refresh-failed notice and "Follow your crew".
- features/explore/components/ItemCard.tsx: plskin's cards; main's list count import.
- features/explore/components/Parts.tsx: main's FollowCrew and RowEmpty on tokens; plskin's Gap. SectionHead now accepts and ignores `icon`, because TrendingNow (off limits) passes one and typecheck failed.
- features/explore/__tests__/screens.test.tsx: import line only (main's `within`; the old ThemeProvider import was unused).
- features/onboarding/screens/FirstOpen.tsx: main's name and PlansyWordmark; plskin's page and Mark. Dropped: main's night gradient, tinted mark disc and hand-written colours. The wordmark only reads on dark, so in light mode it sits on a dark plate (my design choice, please look).
- features/onboarding/screens/Phone.tsx: plskin's 44-point link and spacing; main's "Plansy".
- features/seen/Feed.tsx: plskin's type; main's Find friends button and the crew "why" line. Dropped an unused `variantFor` import.
- features/takes/Composer.tsx: plskin's size; main's comment.
- features/takes/PlanTake.tsx: main's apostrophes; plskin spacing, also applied to two of main's new screens in this file.
- features/tonight/TonightScreen.tsx: plskin's "Today" large title and layout; main's Tilly bar (AskBar), pull to refresh, Trending and Seen states. Dropped: plskin's own "Ask Plansy" field; main's old header (it showed the greeting).
- shell/NotFound.tsx: plskin's look; main's "Go to Today".
- shell/RootLayout.tsx: plskin's AppTheme (it mounts both themes). Dropped main's ShellThemes, which did the same job; nothing else imported it. AppTheme also sets the v2 display font.
- shell/TabsLayout.tsx: main's tab mapping and scene colour; plskin's bar wrapper. The scene colour is now the v2 page colour, not the old kit's.
- shell/tabs.ts: main's version (it covers plskin's helpers).
- shell/__tests__/tabsLayout.test.tsx: expects the v2 page colour (same exact check, light and dark).
- shell/__tests__/reskin.test.tsx: waits for "Go to Today" (main's wording).
- Snapshots updated (14: seven screens, light and dark):
  - Tonight: main's Tilly bar words and pull-to-refresh.
  - Explore, Explore feed: main's pull-to-refresh.
  - Not found: "Go to Today".
  - Seen: main's Find friends button.
  - First open: Plansy name and wordmark.
  - Phone number: "Plansy is for people 18 and over".
Wiring files touched: shell/RootLayout.tsx, shell/TabsLayout.tsx, shell/tabs.ts

Tests run and result (through the heavy gate). I ran `pnpm install --frozen-lockfile` and built the workspace packages first; no build output committed. I added `--config.verifyDepsBeforeRun=false` because pnpm's pre-run check fails on ignored esbuild build scripts.
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors).
- `pnpm --filter @tonightly/mobile lint`: pass (`eslint .`, no errors).
- `pnpm --filter @tonightly/mobile exec vitest run` (the suite, JSON report): FAIL. 48 test files; 750 passed, 5 failed, 755 total.
  - plansy-build.test.tsx, "no screen text ... still says Tonightly": outside my files.
  - shell/__tests__/reskin.test.tsx, "imports no old kit component": outside my files.
  - me/__tests__/reskin.test.tsx, "writes no spacing of its own" and "imports no old kit component": outside my files.
  - night/__tests__/screens.test.tsx, "Square up ... copies each": flake. The file alone: `Tests 41 passed (41)`.
  - In an earlier full run shell-walk.test.tsx "walks every tab" (light) failed once instead. Alone: `Tests 5 passed (5)`. It passed in the last full run. The server was busy both times.

Self-check against the brief:
- No conflict marker left: met; the Step 2 `git grep` prints nothing.
- Main's behaviour kept: met as far as tests show; main's behaviour tests pass apart from the items listed above.
- plskin's look kept: PARTLY. onboarding reskin passes; the other two reskin files have 3 failures from files I may not touch.
- Contacts and location only with consent: met; features/onboarding/__tests__/screens.test.tsx passes.
- Typecheck, lint, suite: typecheck and lint pass; the suite does not, explained above.
- Hand-over finished and committed: yes.

Known limits: Not looked at on a phone or browser. First open's light-mode plate and the Trending strip on the new pages need a visual check.

What is left or risky (changes needed outside my files):
1. features/onboarding/screens/Welcome.tsx:37: change `label="Tonightly"` to `label="Plansy"`, then update the Welcome snapshot.
2. features/explore/components/TrendingNow.tsx: replace the `@tonightly/ui-native` import (SegmentedControl, Text) with `@/src/shell/ui` (Segmented, Text) and spacing tokens. Then drop the `icon` it passes to SectionHead, and the `icon` prop in Parts.tsx.
3. features/takes/DidYouGo.tsx, features/seen/FindFriends.tsx, features/seen/Invite.tsx: move from the old kit to `../me/kit`, and numeric gap, padding and margin to `space`. These are screens main added after the re-skin.
Items 2 and 3 will change some snapshots.

## Founder said
nothing
