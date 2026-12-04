Round: 1
Findings: 3
Blockers: 0
Majors: 1
1. [major] packages/ui-web/src/v2/exploreCard.tsx:259-266 The #8 fix moves focus to the "Hidden." row with a plain `el.focus()` whenever `document.activeElement` is the body when the 5 seconds end. A plain `focus()` scrolls the element into view. After Not for me, focus is put on Undo for every person, mouse and touch included (`focusNext = "undo"`). The natural next step is to scroll on down the list. When the 5 seconds end, the Undo button leaves, focus drops to the body, and the card pulls the page back up to the hidden row. The body test also cannot tell "focus was on Undo" from "the person tapped elsewhere": a tap on blank space anywhere, or any button tap in Safari (Safari does not focus buttons on click), leaves the body focused, so the row takes focus and the page jumps even though the person had moved on. The brief says the fix must not scroll the page. Checked in Chromium with a page that copies this pattern (focus on Undo, page scrolled to 2000 px, Undo removed, row given `tabIndex = -1` and focused): focus fell to the body, and the plain `focus()` moved the page from 2000 px to 0; with `preventScroll: true` it stayed at 2000. Fix: call `el.focus({ preventScroll: true })`, and move focus only when Undo itself had focus as the time ended (for example, a ref set by Undo's `onFocus` and cleared by its `onBlur`, read in the effect), not whenever the body has it.
2. [minor] packages/ui-web/test/exploreCard.test.tsx:561 The #8 test checks only that focus moves when it was on Undo. No test shows that focus stays put when the person moved to another control during the 5 seconds. Without it, the "only when it was really lost" rule is untested. Fix: add a test that focuses another button during the 5 seconds and checks it still has focus afterwards. A test for the scroll can check that `focus` was called with `preventScroll: true`.
3. [minor] .handover/plmn16-fix1.md:28 The builder's "Tests run" section lists the test and typecheck results but no lint run for the changed package. I ran it (`pnpm exec eslint` on the two changed files): clean, so nothing is hidden, but the round's own evidence is incomplete. Fix: run and paste the package lint in the next hand-over.
Tests: pass
Verdict: fix needed

## The ten fix findings

| # | Builder | Review |
|---|---|---|
| 1 | Not done: inside the "rules" block | Rightly left. `useNotForMe` sits between the two "rules" markers (exploreCard.tsx:13-166). The parity test (exploreCard.test.tsx:798) needs the same text in ui-native, which is outside this part's file list. Still open on `main`. |
| 2 | Not done: rules block | Rightly left: `undo()` is at :156, inside the block. Still open. |
| 3 | Not done: rules block, plus a native product choice | Rightly left: the timer and unmount call are at :137-155, inside the block. Still open. |
| 4 | Not done: rules block, and the words need the founder | Rightly left: `cardTag` at :40, inside the block; the words for an unknown warning are copy the founder should pick. Still open. |
| 5 | Not true on `main` | Agreed. `isPersonalReason` in `packages/ui-web/src/explore/model.ts:58-61` now uses an allow-list (`PUBLIC_REASON_CODES`); any other code, or no code, is personal. The finding's examples (`history.visited`, `friend.going`) now count as personal. |
| 6 | Not done: rules block | Rightly left: `shownSocial` at :68-76, inside the block. Still open. |
| 7 | Not done: rules block | Rightly left. The "0.0" is drawn at :387, outside the block, but the spoken "Rated 0.0" comes from `socialSpoken` and the filter is `shownSocial`, both inside it, so a fix outside the block would make the drawn and spoken card disagree. Still open. |
| 8 | Fixed (web) | Builder's reading matches the original finding (pui03-r1 #8: focus drops to the body when Undo is removed; fix by moving focus to the collapsed row). It does what it says, does not act after unmount (an effect, and no state is set) and does not steal focus from a focused field or control in Chrome. But it scrolls the page and can take focus after a tap elsewhere: findings 1 and 2. |
| 9 | Fixed (web) | Correct. The mark clears 400 ms after the press ends; the click that ends a long press comes at once, well inside that time, so it is still swallowed and the card does not also open. The clear timer is cleared on unmount (:271), on a new press (:345) and when the click uses the mark (:358). Mouse presses never set the mark (:343). The clear only changes refs, so a late run after unmount is harmless. The new test fails without the change (see Tests). The 400 ms clear can start before the finger lifts when `contextmenu` arrives during the hold, but the original finding says those platforms (Android Chrome, Windows touch) send no click after it, so no card opens. |
| 10 | Fixed (web only) | Correct for web. The `div.xc-main` now opens the menu on a long press and on right click. Cards with `onClick` are unchanged. Cards with no menu are unchanged: `startPress` and `onContextMenu` both return before doing anything, and right click keeps the browser menu. The group keeps `role="group"` and its spoken label; keyboard users still reach the menu through More. The card body holds no links or buttons, so nothing inside is blocked; `.xc-main` already has `user-select: none` and `-webkit-touch-callout: none`, so a long press does not also select text. The native kit (ui-native :367) is untouched and named as left. |

## Tests

Run in `packages/ui-web`, each under `timeout 900`:
- `pnpm exec vitest run test/exploreCard.test.tsx`: Test Files 1 passed (1), Tests 165 passed (165).
- `pnpm exec tsc --noEmit`: no output, exit 0.
- `pnpm exec eslint src/v2/exploreCard.tsx test/exploreCard.test.tsx`: no output, exit 0.
- The new tests fail without the change: with `main`'s `exploreCard.tsx` put back for one run (and then restored, not committed), exactly the three new tests fail ("a long press with no click after it does not swallow the next click", "a card with a menu but no onClick opens the menu on a long press and on right click", "when the time ends with focus on Undo, focus moves to the Hidden row"); 162 pass.
- Scroll check for finding 1: a small Playwright script in Chromium, outside the repo (results above).
- Not run: other packages, ui-native, the full suite, any database test (none needed), CI (not allowed).

## Scope

The diff touches only `packages/ui-web/src/v2/exploreCard.tsx`, its test and the fix hand-over: all on the list. No secrets, personal data or hard-coded paths. No vendor name in the changed files. The "rules" block is byte-identical to `main` (the diff starts after its end marker), and the parity test passes.
