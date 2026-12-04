# Hand-over: plmn16 rev1 (review, round 1)

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/plmn16-rev1-a1-uqnj1n, from the tip of oracle/plmn16 (f665134). No earlier attempt's commits merged.

## Founder said

Nothing.

## Result

Report: `.review/plmn16-r1.md`. Round 1. Findings: 3. Blockers: 0. Majors: 1. Tests: pass. Verdict: fix needed.

- Major #1: the #8 focus fix calls a plain `focus()` on the "Hidden." row whenever the body holds focus when the 5 seconds end. That scrolls the page back to the hidden card after the person scrolled away. It also takes focus after a tap on blank space, or any button tap in Safari. Checked in Chromium: the page moved from 2000 px to 0. Fix: `focus({ preventScroll: true })`, and move focus only if Undo itself had focus.
- Minor #2: no test that focus stays on a control the person moved to.
- Minor #3: the builder's hand-over pasted no lint run. I ran it: clean.

## The ten fix findings

1. Rightly left: inside the shared "rules" block (`useNotForMe`), needs ui-native too. Still open.
2. Rightly left: `undo()`, rules block. Still open.
3. Rightly left: rules block, and a native product choice. Still open.
4. Rightly left: `cardTag`, rules block; the words need the founder. Still open.
5. Agreed not true on `main`: `isPersonalReason` (`explore/model.ts:58`) is now an allow-list.
6. Rightly left: `shownSocial`, rules block. Still open.
7. Rightly left: the filter and spoken text are in the rules block. Still open.
8. Fixed, but with the major above (and minor #2).
9. Fixed correctly; timers cleared on unmount and on a new press; test fails without the change.
10. Fixed correctly for web; no change for cards with `onClick` or with no menu; native left and named.

## Tests run (packages/ui-web, each under timeout 900)

- `pnpm exec vitest run test/exploreCard.test.tsx`: 165 passed.
- `pnpm exec tsc --noEmit`: clean.
- `pnpm exec eslint src/v2/exploreCard.tsx test/exploreCard.test.tsx`: clean.
- With `main`'s card put back for one run: exactly the 3 new tests fail. Restored, not committed.
- Not run: other packages, ui-native, full suite, CI.

## Files changed

- `.review/plmn16-r1.md` (new)
- `.handover/plmn16-rev1.md` (new)
