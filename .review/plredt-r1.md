Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [low] apps/mobile/src/features/party/__tests__/screens.test.tsx:117 The test name says it stops a party "that starts too soon", but it only checks the short address (line 124). With the clock pinned, the default start (tomorrow 19:00) is never too soon, so the screen's "too soon" message is never shown in any screen test. The rule itself is still tested in logic.test.ts:35. This was there before the branch. Suggested fix: now that the clock is pinned, pick today's chip with a start before NOW + 30 minutes and expect /too soon/ with no POST; or rename the test.
Tests: pass
Verdict: minors only

## What was reviewed
- Branch `oracle/plansy-red-tests-mac` at 49b536ddc8d4a64a24bb58ae60bb9b7fd428a995, diff `origin/main...49b536d`.
- Files changed: `apps/mobile/src/features/party/__tests__/screens.test.tsx` (+6 -1) and `apps/web/app/(venue)/_mock/state.ts` (+5). Both are in scope. Nothing changed outside scope.

## Answers to the brief's questions

**Does the pinned clock leave every assertion able to fail?** Yes.
- `vi.useFakeTimers({ toFake: ["Date"], now: NOW })` (screens.test.tsx:65) fakes only `Date`. The real `setTimeout` and `setInterval` keep working, so `waitFor` and `findBy*` behave as before.
- No assertion changed. The only effect is that `Date.now()` returns NOW (2026-12-02T09:00Z) and stays there. The screen checks `max(Date.now(), now)` (NewParty.tsx:31), so the check now always uses NOW, as the `now={NOW}` prop meant it to.
- Before the pin, the 3 failing tests sent a default start of 2026-12-03 19:00 Nairobi time, which is now in the past on the real clock. I confirmed this by running main's version of the file today: the same 3 tests fail. With the branch's version, they pass.
- What the pin gives up: no screen test can now show that the screen uses the real clock when it is later than the `now` prop (the `Math.max`). No test checked that before either, so nothing was weakened.

**Is the clock restored, so no other test is affected?** Yes.
- `vi.useRealTimers()` runs in `afterEach` (line 69), after `cleanup()`. If `cleanup()` threw, the reset would be skipped for the rest of this file only.
- The mobile vitest config keeps the default isolation (no `isolate: false`). Each test file gets its own module environment, so the fake `Date` cannot leak into other files.

**Is the mock fix a real fix, not a weakened test?** Yes.
- `mock.test.ts` is unchanged. Its `expect(risky).toBeTruthy()` still guards the first menu test.
- The fix is in the mock reading (state.ts:102-106): if none of the 9 picked dishes has an allergen, the last one is swapped for the first dish in the fixture slice that has one and has a new name.
- The fixture world is seeded (`buildWorld` with its default seed), so the 400-dish slice is fixed. The pick order depends only on the seed hash mod 400 (step 7, and 7 and 400 share no factor), so 400 start points cover every possible reading. I checked all 400:
  - before the fix: 9 of 400 readings had no risk. That is about a 2.25% chance per test, and it explains the flake;
  - after the fix: 0 of 400;
  - the real `readingFor` with 20,000 random draft ids, as the mock uses: 0 with no risk;
  - no reading gets two dishes with the same name (case-insensitive), so publish never hits a duplicate-name refusal.
- Side effect: the local mock never shows a reading with no risks, so that empty state cannot be seen in dev with this mock. Real readings are unaffected. I do not count this as a finding.

## Tests run (in a separate worktree at 49b536d)
- mobile `vitest run src/features/party`, run 1: `Test Files  3 passed (3)` / `Tests  21 passed (21)`
- mobile `vitest run src/features/party`, run 2: `Test Files  3 passed (3)` / `Tests  21 passed (21)`
- web `vitest run "app/(venue)"`, run 1: `Test Files  5 passed (5)` / `Tests  61 passed (61)`
- web `vitest run "app/(venue)"`, run 2: `Test Files  5 passed (5)` / `Tests  61 passed (61)`
- Control: main's `screens.test.tsx` on the same tree today: `10 tests | 3 failed`, the same 3 tests the branch fixes.
- No full suite was run, and no GitHub Actions.
