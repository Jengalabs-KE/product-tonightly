# pxagreed-fix1

Status: finished
Ran as: the model the brief set (the name is not written into repo files), medium effort.

## What changed
- Started from the piece's first branch (`pxterms-build`) and brought in `origin/main` at `f2e09489a`. Only `STATUS.md` clashed: every entry is kept.
- The major: the phone's list of terms sends under way is now emptied when the person leaves (`features/onboarding/terms.ts`), and listed as "goes" in `onePersonStores.test.ts`. One behaviour row added there.
- Found beside it, not in the check: the new `/agree` step had no feedback screen name, so `feedback.test.tsx` failed. It now counts as "Sign in" (`features/feedback/screen.ts`).
- Minor 7: the hand-over is now `.handover/pxagreed.md`; `.handover/pxterms.md` is main's text, unchanged; `STATUS.md` points to the new name.
- Minors 2 to 6 are in `docs/OPEN-ITEMS.md`.

## Tests run
Red first:
- Before any change: `Tests  1 failed | 14 passed (15)` (the list did not have `terms.ts: sending`).
- With the list line and the new row, before the fix: `Tests  2 failed | 14 passed (16)`.
- After the fix: `Tests  16 passed (16)`.

Whole phone suite, run twice. Neither run had every test pass:
- First, before the screen name fix: `Test Files  1 failed | 169 passed (170)`, `Tests  1 failed | 2589 passed | 2 skipped (2592)` (`feedback.test.tsx`, `/agree`; fixed since).
- Second, on the final code: `Test Files  1 failed | 169 passed (170)`, `Tests  1 failed | 2589 passed | 2 skipped (2592)` (`ui/__tests__/screens.test.tsx`, Event dark snapshot).
- That file alone, 3 times: `Tests  20 passed (20)` each time. It also passed in the first full run.

Feedback, onboarding and `onePersonStores`, after the screen name fix:
- `Tests  1 failed | 200 passed (201)` (`pf27fix.test.tsx`, one test).
- That file alone, 4 times: `Tests  12 passed (12)` each time. The same set again: `Test Files  16 passed (16)`, `Tests  201 passed (201)`.

Phone type check clean. Lint of the changed phone files clean. Nothing outside the phone app was changed in code, so no other tests were run.

## Done when
1. New main brought in, every status entry kept: yes.
2. The major closed: emptied when the person leaves, listed, the existing test passes: yes.
3. Red before green: yes.
4. Hand-over renamed, `pxterms.md` as on main, status line points to it: yes.
5. Other minors in open items with severity and no steps: yes.
6. Whole phone suite, type check, lint: run; type check and lint clean; the suite's last run had the one snapshot failure above.

## Known limits
- Two tests failed once each and passed on repeat: the Event snapshot (the venue had not loaded yet when it was taken) and one in `pf27fix.test.tsx`. Neither screen is changed here. A busy machine is the likely cause; not proved, not changed.
- Database, API and web tests were not run again on the newer main.

## What is left
Nothing in this brief. Landing, and the four questions for Nilay in `.handover/pxagreed.md`.
