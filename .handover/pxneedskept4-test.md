# pxneedskept4-test

Status: stopped, commit replaced

Stopped on request of the merge session: 13ac43fc7 is replaced and the result is not needed.
Under test: mac/food-needs-kept at 13ac43fc7. Model: sonnet, effort: medium.
Changed: this file only. No code, test or snapshot changed.

## Founder said
Nothing.

## Ran before the stop
- Shared packages built with `pnpm --filter './packages/*' run build` (turbo could not spawn here: "Exec format error").
- Phone, onboarding + settings + me: Test Files 2 failed | 21 passed (23); Tests 4 failed | 383 passed (387)
- Phone, all: Test Files 2 failed | 164 passed (166); Tests 4 failed | 2544 passed | 2 skipped (2550)
- Four files under load, 10 runs: every run Test Files 1 failed | 3 passed (4); Tests 3 failed | 83 passed (86)
- Web, focused: Test Files 5 passed (5); Tests 85 passed (85)
- Web, all unit tests: Test Files 223 passed (223); Tests 2925 passed (2925)

## Failing tests (same on every run)
onboarding/__tests__/twoPeople.test.tsx:
- "limits still waiting to be saved are not saved for the next person" (line 56): expected router.push not called with "/moved"; it was.
- "a slow yes never lands after the no that followed it" (line 160): expected text "Halal"; not found.
- "what a no cleared does not come back with a later yes" (line 177): expected text "Halal"; not found.

me/__tests__/screens.test.tsx (not part of the load run):
- "food details changed on another device are shown before anything is saved over them; a save that was kept without an answer is called saved" (line 669): expected text "Peanuts"; not found, the page shows "None saved".

## Not done
- API tests (the local database did start; no API test ran), contracts tests, type checks, lint.
- No comparison with main, so it is not known whether the four failures come from this branch.
- No .review report.

## Note
The session was assigned branch claude/pxneedskept4-test-5pfbcp; the repository rule prefers cloud/tonightly-<task> names.
