# Review: plmn17, round 1

Reviewed: `git diff origin/main...origin/oracle/plmn17` (main `b93662a`, branch tip `f57621a`): `packages/ui-native/src/v2/exploreCard.tsx` (+4), `packages/ui-native/test/exploreCard.test.tsx` (+20), `.handover/plmn17-fix1.md`.
Reviewer: a fresh session that did not write the change. Model opus, effort high.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] .handover/plmn17-fix1.md:18 Lists #5 ("a reason counts as personal by three code families only") as a gap that still needs a fix in both kits, after saying all ten were checked against `main` (:7). It is not still true. `isPersonalReason` in `packages/ui-native/src/explore/model.ts:58-61` (byte-identical in `ui-web`) returns true for a reason with no code and for any code not on the `PUBLIC_REASON_CODES` allow-list (:48-52). It fails closed. Part `plmn16` was right; this hand-over is wrong. No product harm, since nothing was changed, but a follow-up part reading this hand-over would chase a fixed bug. Suggested fix: drop #5 from the follow-up list and mark it "no longer true on main".
2. [minor] packages/ui-native/src/v2/exploreCard.tsx:356 The new group `Pressable` (card with a menu and no `onPress`) is focusable by default. On react-native-web it renders `tabindex="0"` and a pointer cursor (checked in jsdom: the old `View` had neither); on Android, `Pressable` is `focusable` unless told otherwise. A keyboard, switch or D-pad user now gets an extra stop on an element where Enter and a plain tap do nothing. The menu stays reachable through the "More" button, so nothing is lost; this is noise in the focus order. Suggested fix: `focusable={false}` on that `Pressable` (long press still works), and one test line that the group has no `tabindex`.
3. [minor] .handover/plmn17-fix1.md:27 No lint run is shown for the changed package. Round 1 is otherwise earned (Done when met, test and typecheck output pasted, self-check and known limits present). This review ran the package lint on the two changed files: clean (see Tests). Suggested fix: paste lint output in future fix hand-overs.
4. [low] merge commit `f57621a` Its subject names the build branch `claude/plmn17-fix1-a1-nh75pl`. Repo rule 8 and decision 146 say no vendor name in commit messages. The branch name is set by the cloud harness, and the merge was made by the orchestrator, not the builder. Suggested fix: when `oracle/plmn17` lands on `main`, merge with a subject that names the part only (for example "Merge plmn17 fix1"), or let the orchestrator's merge step rename such branches as `CLAUDE.md` already plans for the early ones.

Tests: pass
Verdict: minors only

## Answers to "Look for"

1. **Does the change do what the goal says, and nothing extra?** Yes. Four lines add one branch: a card with a menu and no `onPress` now wraps its body in a `Pressable` with `onLongPress` that opens the menu. Cards with `onPress` (first branch) and cards with no menu (last branch) render exactly as before. No other file outside the list changed.
2. **#10 on the accessibility tree, taps, inner buttons, layout.**
   - The body holds no interactive element (photo, title, seal, meta, reasons, social line). The action buttons and "More" are siblings in the row below, not inside the `Pressable`, so nothing is swallowed. Probe in jsdom: buttons on the card are still exactly `Save` and `More`.
   - `Pressable` is `accessible` by default, the same as the old `View accessible`, so VoiceOver and TalkBack still read the card as one element with the same `role="group"` and the same `aria-label`.
   - A plain tap does nothing (no `onPress`), as before. Enter does nothing. "More" still opens the menu (probe: dialog opens).
   - Layout and style: unchanged. Neither the old `View` nor the new `Pressable` has a style; `Pressable` renders a `View`.
   - A screen-reader user reaches the menu through "More", as before. Long press through VoiceOver or TalkBack (double tap and hold) is likely to pass through, but nothing here proves it.
   - Side effect: see finding 2 (new focus stop). Also, the card now takes the touch responder on press-in, as cards with `onPress` already do. No native screen renders `ExploreCard` yet, so no gesture parent is affected today.
3. **Does the test fail without the change?** Yes. With the four lines removed locally (not committed): `× a long press opens the menu, with or without onPress (plmn17 fix1 #10)`, `AssertionError: expected null not to be null`, `Tests 1 failed | 161 passed (162)`. Restored: 162 passed. What jsdom on react-native-web does not prove on a phone: RN's native touch responder and Pressability timing (the 500 ms long-press delay on device), cancellation of the long press when the list scrolls or a parent gesture takes over, VoiceOver and TalkBack double-tap-and-hold behaviour, Android focus behaviour, and press feedback. Those need a device or simulator check.
4. **Are #1 to #7 rightly left, and is each "still true" claim right?** The rules block (`exploreCard.tsx:15-168`) is byte-identical in both kits (checked with diff), a test enforces it, and the web file and both `explore/model.ts` files are outside the list. So leaving #1 to #4, #6 and #7 was right. Claims on `main`:
   - #1 still true: the timer calls `b.onNotForMe`, the latest prop held by the mounted card (`:136`, `:155`).
   - #2 still true: `undo()` (`:158-164`) clears the timer and calls `onUndo` without checking that the timer already fired (state "told").
   - #3 still true: no AppState or page-visibility listener; `onNotForMe` runs only on timer end or unmount.
   - #4 still true: `cardTag` (`:42-53`) draws no tag for a warning value not in `WARNING_WORDS` (and suppresses buzz, as its comment says).
   - #5 **no longer true** (finding 1): unknown codes count as personal. `plmn16` is right.
   - #6 still true: `shownSocial` (`:74`) shows a faces line whenever `personal === false`.
   - #7 still true: `{ rating: 0, count: 0 }` passes `rating >= 0` (`:76`) and draws "0.0" with no count.
   - #8 still true, web only: `hide` sets `focusNext.current = "undo"` (`ui-web .../exploreCard.tsx:305`). Outside the list; rightly left.
   - #9 still true, web only: `press.current.fired` is cleared only in `onMainClick` or the next `startPress` (`ui-web :319-336`). Outside the list; rightly left.
   - #10 web side still true: the no-`onClick` branch is a plain `div` with no long press (`ui-web :382`). Outside the list; rightly named.
5. **Repo rules.** No secrets, no personal data (fixtures are made up), no hard-coded paths. Builder commits are authored as Jenga Labs with no AI credit. See finding 4 for the merge subject.

## Tests run (diff-only, each wrapped in `timeout 900`, in `packages/ui-native`)
- `pnpm exec vitest run test/exploreCard.test.tsx`: Test Files 1 passed (1), Tests 162 passed (162).
- Same file with the fix removed locally: 1 failed, 161 passed (expected; proves the test).
- `pnpm exec tsc --noEmit`: no output, exit 0.
- `pnpm exec eslint src/v2/exploreCard.tsx test/exploreCard.test.tsx`: no output, exit 0.
- A throwaway probe test (deleted, never committed) to read the rendered attributes of the three card shapes.
- Not run: full suite, web kit tests (no web file changed), any database or device test, any CI.
