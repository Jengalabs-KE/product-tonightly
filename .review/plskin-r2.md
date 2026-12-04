Round: 2
Findings: 8
Blockers: 0
Majors: 4

Reviewed: the resolve1 diff only, `git diff 62da3041 705ecf55` on `oracle/plskin`. Each resolved file compared with
main's parent (e5260c04) and plskin's parent (01c13b16). Round 1 read: `.review/plskin-r1.md`. Resolve1 hand-over
read: `.handover/plskin-resolve1.md`. Prototype compared: `design/prototype-v2/shots/tonight-light.png`.

1. [major] apps/mobile/src/features/onboarding/screens/Welcome.tsx:37 Round-1 major 4 is still open. Welcome draws the
   old Tonightly `Mark` with the spoken label "Tonightly" and the old `Wordmark` (spoken name "Tonightly"), lines 37-39.
   First open (FirstOpen.tsx:23) now has the Plansy wordmark and name, but still draws the old Tonightly `Mark` (from
   `@tonightly/ui-native` through `me/kit`) above it, so two different logos sit on one screen. The branch's own test
   `shell/__tests__/plansy-build.test.tsx` "no screen text ... still says Tonightly" fails on Welcome.tsx:37. Fix: on
   Welcome use `PlansyWordmark` and `APP_NAME` from `shell/brand` and follow the prototype welcome; on First open drop
   the old `Mark` (the Plansy wordmark already carries the Plansy mark), or draw `brand/v2/logo/plansy-mark.svg`.
2. [major] apps/mobile/src/features/me/Profile.tsx:87 Round-1 major 3 is still open: resolve1 did not touch Me and no
   fix part ran. Me still has the centred profile and the Takes/Spots/Lists/About segmented control, not the
   prototype's large title, profile card and grouped rows. Not tested. Fix: as round 1.
3. [major] apps/mobile/src/features/explore/components/TrendingNow.tsx:6 The Trending strip on Today and Explore is
   not v2 and is inset twice. It still draws the old kit's `SegmentedControl` and `Text`; the branch's own test
   `shell/__tests__/reskin.test.tsx` "imports no old kit component" fails on this file. Resolve1 also wrapped it in a
   gutter padding (TonightScreen.tsx:78, ExploreScreen.tsx:156) although the kit's `SectionHeader`, `ItemRow` and
   `LoadError` already add the gutter, so its title and rows sit two gutters in, out of line with every other shelf.
   No test checks the alignment. Fix: move TrendingNow to `@/src/shell/ui` (`Segmented`, `Text`, `space`), pad only
   the segmented control, and remove the two wrappers.
4. [major] apps/mobile/src/features/takes/DidYouGo.tsx (also features/seen/FindFriends.tsx, features/seen/Invite.tsx)
   Main's new Takes and Seen screens, which came in with this merge, still draw with the old kit and write their own
   spacing numbers. They sit inside this part's scope (Takes, Seen) and do not look like v2 in either theme. The
   branch's own `me/__tests__/reskin.test.tsx` fails twice: "writes no spacing of its own" and "imports no old kit
   component", both listing these three files. Fix: move them to `../me/kit` and `space` tokens, then re-take their
   snapshots.
5. [minor] apps/mobile/src/features/onboarding/screens/FirstOpen.tsx:25 In light mode the Plansy wordmark sits on a
   dark plate (`themeColors.dark.bg`), a design made up during the merge and locked into the onboarding snapshot
   (`bg=rgb(23,24,28)` in "First open ... light"). Brand v2 already has a light-background wordmark
   (`brand/v2/logo/plansy-wordmark.svg`, ink #17181C). Fix: add a light variant to `PlansyWordmark` from that file
   and drop the plate.
6. [minor] apps/mobile/src/features/explore/ExploreScreen.tsx:209 While a shelf loads, "See all" is gone: the kit's
   `Shelf` passes no `onSeeAll` while `loading`. Main showed the section title with "See all" in every state, and the
   resolve1 hand-over says that was kept. Fix: while loading, draw `SectionHead` with See all over the skeleton, as
   the error and empty branches already do, or accept the kit's rule and correct the hand-over.
7. [low] apps/mobile/src/features/explore/components/Parts.tsx:11 `SectionHead` accepts `icon` and ignores it, only so
   TrendingNow still compiles. Fix: drop the prop once TrendingNow stops passing it (finding 3).
8. [low] apps/mobile/src/features/tonight/TonightScreen.tsx:36 `greeting()` is still exported but no screen uses it
   now that the header says "Today", and `features/explore/README.md:15` still describes the Tonight home with a
   greeting. Fix: remove `greeting` (nothing else imports it) and update the README line.

## The 17 resolved files, both intents

Main's behaviour and wording / plskin's v2 look:
- ask/components/TurnView.tsx: kept / kept. "Closest we have", "Tilly is thinking…", the `state-*` failure test IDs
  and main's offline icon rule are all there, on tokens and tinted buttons.
- ask/voice/VoiceSheet.tsx: kept / kept. Dropping plskin's hold-to-talk and consent steps is right: main removed voice
  on purpose (zero spend, no free on-device speech to text; the file's own comment says so). The sheet records
  nothing, asks no consent and never calls `onNote`.
- explore/ExploreScreen.tsx: kept / kept, except finding 6 (See all while loading). Pull to refresh, Trending, the
  empty rows and the "Loading <title>" label (now from the kit's `Shelf`) are there. Section icons are gone (the v2
  header draws none; matches the prototype).
- explore/FeedScreen.tsx: kept / kept. Refresh-failed notice, Follow your crew and the "Meanwhile" line, on gutters.
- explore/components/ItemCard.tsx: kept / kept. `listCountText` is used for list cards.
- explore/components/Parts.tsx: kept / kept. FollowCrew, RowEmpty and LoadError on the kit; the "See all: <title>"
  spoken label is kept by the kit's header. See finding 7.
- explore/__tests__/screens.test.tsx: import line only; `within` kept for main's tests.
- onboarding/screens/FirstOpen.tsx: name kept (Plansy) / look kept; old mark left (finding 1), light plate (finding 5).
  Main's night gradient is dropped, which matches the v2 page.
- onboarding/screens/Phone.tsx: kept ("Plansy is for people 18 and over.") / kept (44-point link).
- seen/Feed.tsx: kept (Find friends button, the crew "why" line) / kept (v2 type).
- takes/Composer.tsx: kept (main's comment) / kept.
- takes/PlanTake.tsx: kept (main's apostrophes and the "didn't go" screen) / kept, tokens applied to main's screens.
- tonight/TonightScreen.tsx: kept / kept, except finding 3. Main's AskBar is the same kit `SearchField` plskin drew,
  with main's "Ask Tilly: rooftop for 6 on Friday…" words, so plskin's own "Ask Plansy" field was not lost in look,
  only in wording (main's words win). Main's greeting header is replaced by plskin's "Today" title, which is what the
  prototype shows; the bell moved into the collapsing bar. Pull to refresh, Trending, the Right now empty row and
  main's Seen states (Follow your crew, refresh error) are all there.
- shell/NotFound.tsx: kept ("Go to Today") / kept.
- shell/RootLayout.tsx: kept / kept. Main's `ShellThemes` mounted the old and the v2 theme; `AppTheme` mounts the same
  two (plus the display font). Nothing else imported `ShellThemes`. Screens still on the old kit keep their theme.
- shell/TabsLayout.tsx: kept (tab mapping, tab press events) / kept (bar on the page colour). The scene colour is now
  the v2 page colour; old-kit screens are close in both themes (light #FAF7F2 vs #F5F6F8, dark #1C1A21 vs #17181C).
- shell/tabs.ts: main's version, which already has `routeForTab` and `tabForRoute`; no helper lost.

## Tests and snapshots changed by resolve1

Only intended differences. Comparing the shell snapshot with leading spaces removed, the only changes are the added
`pull-refresh` wrappers (main's pull to refresh), "Go to Tonight" to "Go to Today", and "Ask Plansy" to main's
"Ask Tilly: rooftop for 6 on Friday…". The Me snapshot adds main's Find friends button; the onboarding snapshot
changes the First open name and wordmark (and adds the plate, finding 5) and the Phone age line. `tabsLayout.test.tsx`
keeps the same exact check, now for the v2 colour. `reskin.test.tsx` only follows the "Go to Today" wording. No
assertion was loosened.

## Conflict markers

None. `git grep -nE '^(<<<<<<<|>>>>>>>|=======$)' 705ecf55 -- apps packages` prints nothing. On 62da3041 exactly these
17 files had markers.

## Round-1 majors, as the branch is now

1. Builds on its own: FIXED and TESTED. Main's kit came in with the merge; `typecheck` passes with no copied files.
2. Merge conflicts: FIXED and TESTED. All 17 resolved (above). Main has moved 8 commits since e5260c04; a trial
   `git merge-tree 705ecf55 origin/main` (nothing written) merges with no conflict.
3. Me page layout (`features/me/Profile.tsx`): NOT FIXED, not tested (finding 2).
4. Old Tonightly logo and name on Welcome and First open: NOT FIXED on Welcome; on First open the name and wordmark are
   fixed but the old mark is still drawn. Tested: `plansy-build.test.tsx` fails on Welcome.tsx:37 (finding 1).

Round-1 minors 5 to 10 were not re-graded: they are outside the resolve1 diff.

## Failures named in the resolve1 hand-over

All four confirmed, all real (not flakes), all graded above:
- `shell/__tests__/plansy-build.test.tsx` "no screen text ... still says Tonightly": Welcome.tsx:37 (finding 1).
- `shell/__tests__/reskin.test.tsx` "imports no old kit component": TrendingNow.tsx (finding 3).
- `me/__tests__/reskin.test.tsx` "writes no spacing of its own" and "imports no old kit component": DidYouGo.tsx,
  FindFriends.tsx, Invite.tsx (finding 4).
The `night/__tests__/screens.test.tsx` and `shell-walk.test.tsx` load flakes were not re-run (not in the brief's list).

## Secrets and personal data

None found in the diff. Place names in snapshots are made-up fixtures.

## Tests run

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `timeout 900 pnpm -r --filter @tonightly/analytics --filter @tonightly/geo --filter @tonightly/huddle-engine
  --filter @tonightly/fixtures build`: all four "Done".
- `timeout 900 pnpm --filter @tonightly/mobile --config.verifyDepsBeforeRun=false typecheck`: pass
  (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors).
- `timeout 900 pnpm --filter @tonightly/mobile --config.verifyDepsBeforeRun=false lint`: pass (`eslint .`, no errors).
- `timeout 900 pnpm --filter @tonightly/mobile --config.verifyDepsBeforeRun=false exec vitest run` on
  shell/__tests__/{reskin,tabsLayout,components,plansy-build}.test.tsx, shell/__tests__/tabs.test.ts,
  features/me/__tests__/reskin.test.tsx, features/onboarding/__tests__/{reskin,screens}.test.tsx,
  features/explore/__tests__/{screens,feedsScreens,refresh}.test.tsx, features/ask/__tests__/screen.test.tsx,
  features/seen/__tests__/seen.test.tsx, features/takes/__tests__/didYouGo.test.tsx,
  features/tonight/__tests__/askbar.test.tsx:
  `Test Files  3 failed | 12 passed (15)`, `Tests  4 failed | 268 passed (272)`. The 4 failures are the ones above.
- Not run: the full suite, any phone, simulator or browser check.

Tests: fail
Verdict: fix needed
