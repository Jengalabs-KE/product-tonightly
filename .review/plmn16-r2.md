Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/exploreCard.tsx:301 If the person switches to another tab or app during the 5 seconds, focus is still lost to the page top. A window blur fires `blur` on Undo while it is still in the page, so `onBlur` clears `undoHadFocus`; when the time ends in the background, the effect sees `hadFocus` false and does not move focus to the "Hidden." row. On return, focus is on the body: the original pui03-r1 #8 problem, in this one case. Checked in Chromium 158 (keyboard: More, Not for me, then another tab brought to front, wait 5.6 s, come back): Undo blurred with `isConnected` true, "told" logged, and on return `document.activeElement` was the body. Fix: in `onBlur`, clear the ref only when focus really left Undo inside the page, for example `if (e.currentTarget.isConnected && document.activeElement !== e.currentTarget) undoHadFocus.current = false;` (on a window blur the button stays the active element), and add a test that fires a blur while the button stays active.
2. [minor] packages/ui-web/src/v2/exploreCard.tsx:258 and :301 The comment and the fix2 hand-over say the `isConnected` guard is what stops "a blur from the button being removed" from clearing the ref. In Chromium that is not true: the blur on removal arrives with `isConnected` still true (logged in all removal runs below). The main path works only because React 19 turns its own events off during a commit (`_enabled = !1` in `commitBeforeMutationEffects`, react-dom-client), so `onBlur` never runs for that blur. The guard is dead code in Chromium and the comment points the next reader at the wrong reason. If Undo were ever removed outside a React commit, the guard would not save it. Fix: reword the comment to name the real reason (React drops events during its commit; `isConnected` covers browsers that blur after removal), or drop the guard; no behaviour change needed.
Tests: pass
Verdict: minors only

## Round 1's major

**Fixed.** `exploreCard.tsx:261-271`: the effect reads `undoHadFocus` (set by Undo's `onFocus` at :301), resets it, and focuses the row only when Undo had focus and the body has it now, with `el.focus({ preventScroll: true })` (:269).

Proof:
- Unit tests: "the Hidden row takes focus without scrolling the page (preventScroll: true)" (focus called on the row with exactly `{ preventScroll: true }`), "focus on another control stays there when the time ends", "if focus left Undo for the page before the time ends, the row does not take it" (fails on the old code, per the builder; the logic confirms it: the old body check would have taken focus).
- Round 1's attack re-run in a real browser (Chromium 158, headless, the real `ExploreCard` bundled with esbuild, card at 1500 px in a 5500 px page):

| Attack | Result |
|---|---|
| Keyboard: More, Not for me, page scrolled to 3000, wait 5.6 s | Row has focus; page stays at 2997 (the 3 px is scroll anchoring as Undo leaves the layout; the same shift happens with no focus call). Round 1 saw 2000 → 0. |
| Mouse: Not for me, wheel down 1500, wait | Row has focus; page stays (2805 → 2802, same 3 px). No jump back. |
| Mouse: Not for me, wheel down, tap blank space, wait | Undo blurs to the body; at the end focus stays on the body; page stays at 2802. Fixed. |
| Not for me, then click another button | That button keeps focus. |
| Undo pressed (mouse), card back (focus on More), Not for me again, tap blank, wait | Focus stays on the body: no stale ref. |
| Undo by keyboard, Not for me again by keyboard, scroll, wait | Row has focus, no scroll. |
| Card dropped from the page during the 5 seconds | `onNotForMe` called once ("told"), no console errors, focus untouched. |
| Switch to another tab during the 5 seconds | Focus lost to the body on return: finding 1. |

## Attacks on the new logic

- **Blur on removal.** Chromium fires blur and focusout on the removed Undo, with `isConnected` true. React 19 ignores it (events off during commit), so the ref survives and the row takes focus. Finding 2 is about the comment, not the behaviour.
- **Browsers that do not fire blur on removal** (Firefox): the ref stays true, same result. Not run: only Chromium is installed here.
- **Safari (no focus on click):** focus reaches Undo by `focus()` from code, not by the click, so `onFocus` sets the ref the same way. A tap on another button or blank space in Safari clears focus to the body, which fires blur on a connected Undo and clears the ref. Reasoned, not run: no WebKit here. Safari before 15 ignores `preventScroll`; not checked.
- **Touch scroll:** does not move focus, so the row takes focus at the end, without scrolling. Fine.
- **Stale ref after Undo:** after Undo the ref stays true (the removal blur is dropped), but the next "Not for me" focuses Undo again, and any real move away clears it. The effect resets it each time `told` changes. Checked in the browser (table above).
- **Unmount:** the ref is only written; nothing runs after unmount. No errors in the browser run.
- **Scope:** the diff touches only `exploreCard.tsx`, its test and the fix2 hand-over. Nothing extra. The "rules" block (:13-166) is untouched (the diff starts at :255) and the parity test passes.
- **Round 1 minors:** minor 2 fixed (the two new tests above). Minor 3 fixed (lint pasted in `.handover/plmn16-fix2.md:11`).

## Tests

Run in `packages/ui-web`, each under `timeout 900`:
- `pnpm exec vitest run test/exploreCard.test.tsx`: Test Files 1 passed (1), Tests 168 passed (168).
- `pnpm exec tsc --noEmit`: no output, exit 0.
- `pnpm exec eslint src/v2/exploreCard.tsx test/exploreCard.test.tsx`: no output, exit 0.
- Real-browser check: Playwright in Chromium 158, scripts and bundle in a scratch folder outside the repo (results above).
- Not run: Firefox and WebKit (not installed), other packages, ui-native, the full suite, CI (not allowed). Database tests: not run, no database (none touched by this diff).

## Rules

No secrets, personal data or hard-coded paths in the diff. No vendor name in the changed files. No `main` change.
