Review: plskin round 1 (head bbeca0f)
Reviewer: opus, high
Result: not clean (no blocker, 2 major)

Scope: `oracle/plskin` at bbeca0f (part a, merged 4083b2a, and part b2, merged bbeca0f) against plan row `q25` ("Re-skin of all screens to the 90-screen prototype look", sprint queue item 25), the two hand-overs `.handover/plskin-a.md` and `.handover/plskin-b2.md`, and the repo's `CLAUDE.md`. There is no row named `plskin` in section 3 of the build plan. The sprint plan (line 905) maps brief `plskin` to queue item `q25`, so `q25` is the row used here. Diff read: `git diff origin/main...HEAD` (78 files, merge base 3b27c12). `origin/main` was at a720c57 when this review ran.

## Tests run on this Mac

Dependencies installed in this worktree only (`pnpm install --frozen-lockfile`). Built `analytics`, `fixtures`, `geo` and `huddle-engine` (their `dist` is ignored by git). No database needed.

1. The branch exactly as committed, in `apps/mobile`:
```
pnpm typecheck
src/shell/ui.tsx(10,117): error TS2307: Cannot find module '@tonightly/ui-native/v2' or its corresponding type declarations.
[ELIFECYCLE] Command failed with exit code 2.
pnpm test
 Test Files  18 failed | 7 passed (25)
      Tests  118 passed (118)
Error: Missing "./v2" specifier in "@tonightly/ui-native" package
```
2. The same, with kit v2 as merged on main (c1efbe7: `packages/tokens` and `packages/ui-native`) laid into the working tree for the run and removed afterwards. This is what both builders did.
```
pnpm typecheck   -> $ tsc --noEmit && tsc -p tsconfig.node.json   (exit 0)
pnpm test        -> Test Files  25 passed (25)
                    Tests  456 passed (456)
pnpm lint        -> $ eslint .   (exit 0, no output)
vitest run src/features/onboarding/__tests__/screens.test.tsx -t "finishing onboarding never asks"
                 -> Tests  1 passed | 23 skipped (24)
```
The counts match the b2 hand-over (25 files and 456 tests: the 391 base tests, plus 19 from part a and 46 from part b2).

3. Merging with today's main, in memory only (`git merge-tree --write-tree HEAD origin/main`): **12 files conflict.** See finding 1.

## Findings

| # | Finding | Severity | Evidence | Suggested fix |
|---|---|---|---|---|
| 1 | The branch cannot be merged as it is, and its own tests fail once main comes in. It was cut at 3b27c12, before kit v2 merged (c1efbe7), so on its own it does not typecheck or test (run 1). Main now has the kit, but main has also changed the same screens since then (plfeeds, plsearch, plseen, pltakes, plask, plaskm). A merge conflicts in 12 files. After a merge, main's new screens `seen/FindFriends.tsx`, `seen/Invite.tsx` and `takes/DidYouGo.tsx` sit inside the folders that b2's kit-only scan checks, and they still use the old kit. So `features/me/__tests__/reskin.test.tsx` > "imports no old kit component (v1) for drawing" and "writes no spacing of its own" would fail. | major | `git merge-tree` lists CONFLICT in `ask/components/TurnView.tsx`, `ask/voice/VoiceSheet.tsx`, `explore/ExploreScreen.tsx`, `explore/FeedScreen.tsx`, `explore/components/ItemCard.tsx`, `explore/components/Parts.tsx`, `onboarding/screens/FirstOpen.tsx`, `onboarding/screens/Phone.tsx`, `seen/Feed.tsx`, `takes/Composer.tsx`, `takes/PlanTake.tsx` and `tonight/TonightScreen.tsx`. `origin/main:apps/mobile/src/features/seen/FindFriends.tsx:5` imports `Button, Card, EmptyState, Notice, Text` from "@tonightly/ui-native" and has `gap: 18` (line 85). `seen/Invite.tsx:5` and `:59` (`padding: 18, gap: 12`), and `takes/DidYouGo.tsx:11` and `:34` (`gap: 12`), have the same problems. | Fix round on a branch from current main: merge `origin/main` into `oracle/plskin`. Resolve the 12 conflicts and keep main's behaviour (feeds, ratings by source, Seen follows, Did you go, voice). Move FindFriends, Invite and DidYouGo onto `me/kit.tsx`. Then run `pnpm typecheck`, `pnpm test` and `pnpm lint` in `apps/mobile` on the merged tree, with no kit files outside git. |
| 2 | Not all screens are re-skinned, but the row asks for "all screens". The plan and night screens (the plan flow, booking, members, the night run and Square up) still draw with kit v1. Moving from Tonight or Explore into a plan switches the look mid-path, including the colour of the main action, because the v1 primary is not Cobalt. No part brief or hand-over says these are left to a later part. Part a's hand-over lists them as "not re-skinned"; part b2 covered only Me, settings, Takes, Seen, Activity and onboarding. | major | `grep -rl 'from "@tonightly/ui-native"'` in `apps/mobile/src` (not tests or dev) finds 8 files under `features/plan/screens`, 1 in `plan/ui`, 3 in `night/screens` and 1 in `night/ui`. `.handover/plskin-a.md` ("Other parts that still use the old kit (plan, onboarding, me, settings) ... were not re-skinned"). | Add a part (plskin-c) for `features/plan/**` and `features/night/**` on the same adapter, with the same three tests (snapshot per theme, 44-point targets, kit-only scan). Or have Nilay narrow `q25` to the screens done and queue plan and night as a new row. |
| 3 | Part a's kit-only scan does not check spacing, though b2's does. So part a's files can still hold spacing values that are not on the scale, and the shared parts in `shell/ui.tsx` hold such numbers too. | minor | `explore/components/AreaMap.tsx:128` (`paddingHorizontal: 9`), `ItemCard.tsx:172` (`marginTop: 1`), and `shell/ui.tsx:69` (`paddingHorizontal: ... 22`), `:99` (`gap: 6`, `height: 36`). `shell/__tests__/reskin.test.tsx:256-300` has no spacing case. | Add b2's "writes no spacing of its own" case to the part-a scan. Snap the few values to `space[...]`, or list them as named exceptions for the shared kit stand-ins. |
| 4 | The tab bar says "Today" and "Plans", but the screens and the route list still say "Tonight" and "Plan". `APP_TABS` labels are no longer drawn, yet the comment presents them as the tab names. A person taps "Today" and lands on a page with Tonight's section titles. | minor | `shell/tabs.ts:10-16` (labels "Tonight" and "Plan"), compared with kit `TabBar` labels (decision 41). `.handover/plskin-a.md`: "Tonight keeps its old section titles". | Rename the `APP_TABS` labels to match the bar (or drop them), and add the decision-42 section names in a follow-up, with test updates. |
| 5 | Tests do not cover several surfaces: no snapshots of sheets, the tab bar, the error boundary or the offline banner; no tap-target check on map pins, the Explore feed page or sheets; and the Take card body is left out of the tap check. No screen was looked at on a phone or in a browser, so the look against the 90-screen prototype is judged only from code. | minor | Both hand-overs, "Known limits". The tap-target filter in `me/__tests__/reskin.test.tsx:118` excludes `take-open-*`. | Do a phone-size walk in light and dark before merge (row `pex52` covers the screens review). Add sheet snapshots when the fix round touches them. |
| 6 | In dark mode the kit's filled button is pastel blue with dark text, but KIT.md says Cobalt. The display font Figtree is not loaded (headings fall back to Plus Jakarta Sans 800). Both come from the kit, not this branch. | low | `.handover/plskin-a.md` and `.handover/plskin-b2.md`, "Known limits". | Raise both against the kit (kit v3), not here. |
| 7 | Leftovers: the `greeting` export in `TonightScreen.tsx` is no longer used. `TakeBlock` still accepts an `art` prop and ignores it. The stand-in parts in `shell/ui.tsx` and `me/kit.tsx` overlap (two `IconButton`s, two `Switch`/`Toggle`s, two `Chip`s). | low | Both hand-overs. `shell/ui.tsx:81`, compared with `features/me/kit.tsx:97`. | When kit v3 lands, move the stand-ins into it, delete both copies and drop the dead export and prop. |

Checked and found sound:
- Behaviour kept. Every test ID, handler and consent path I checked is still there (`loadMore`, `notices`, `filters-clear`, `report-problem`, `pitch`, `plan-all`, `search-instead`, poster consent, `quota-line`, `safeUrl` 4 = 4, `canSave` 12 = 12, `consent` 140 = 140 between the merge base and head). No assertion in an old test changed; only the theme wrappers did.
- Consent: the consent "yes" and "no" buttons have the same weight (both tinted) in `shell/ConsentCard.tsx` and `settings/ConsentAsk.tsx`. The onboarding consent tests pass unchanged.
- Links: `SourceLine` opens only links that `OptionCard` has passed through `safeUrl` (`ask/components/OptionCard.tsx:27`).
- Tap targets: the stand-in `IconButton` forces at least 44 points whatever `size` is passed (`me/kit.tsx:110`), so `size={28}` on "Remove photo" and `size={36}` on the Me saved list still give a 44-point target.
- Dark mode: `AppTheme` passes one theme setting to both the v1 and v2 providers, and `Screen` takes the page colour from the active theme's name. A screen does not change theme partway.
- No personal data in the fixtures or snapshots (made-up names only). No mention of the AI vendor. No workflow files touched.

## "Done when" (plan row q25)

- **"The item's own test passes": not met as the branch stands.** On the branch alone, typecheck fails and 18 of 25 test files fail to load (run 1). With the merged kit in place, everything passes: 25 files, 456 tests, plus typecheck and lint (run 2). Once main is merged in, the branch's own kit-only scan fails on main's new Seen and Takes screens (finding 1).
- **"Review under decision 144": in progress.** This is round 1. It found 2 majors, so another round is needed after the fix.
- **Item: "Re-skin of all screens to the 90-screen prototype look": partly met.** Shell, tabs, Tonight, Explore, place, event, Ask, Me, People, settings, Takes, Seen, Activity and onboarding are on kit v2 in light and dark, with snapshots per theme (part a: 9 screens; b2: 26 screens). Plan and night are not done (finding 2). The look against the prototype has not been checked on a phone (finding 5).

The briefs' own lines, as the hand-overs quote them:
- Kit components and tokens only, checked by test: met for the scanned folders. Part a does not check spacing (finding 3).
- Each screen renders in light and dark: met for 35 screens (18 + 68 snapshots). Sheets, the tab bar and banners are not covered (finding 5).
- Every behaviour test that passed before still passes: met. 391 at the base, and all still pass in 456 (run 2).
- Tap targets of at least 44 points: met where measured (finding 5 lists the gaps).
- Onboarding asks for contacts and location only with explicit consent: met (consent test, run 2).
- Hand-overs say `Status: finished`: met for parts a and b2. Part b (`claude/plskin-b-a1-sumybi`) is `Status: blocked`, and b2 replaced it.
