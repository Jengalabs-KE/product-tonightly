# pfw3-rev: first review of PFW3 (web plans and the night, Reduce Motion)

Status: finished

Ran as: the model and effort set in the brief (effort high). The model name stays out of committed files; it is in the session's reply. No helpers were started.

## Result

`.review/pfw3-r1.md`: 0 blockers, 0 majors, 6 minors. Tests: pass.

Reviewed `motion-reduced-setting-x9t5dc` at `85677e144`, merged locally with main at `6db5482518ddf77525162e9111a6a274790af713`. The merge was not pushed.

**For the landing session:** the merge conflicts in `PlanHome.tsx` and `STATUS.md`. Keep both sides, and put `LoadingState` back in the `PlanHome.tsx` import, or the type check fails (finding 1).

## What changed

Only this file and `.review/pfw3-r1.md`. No product code.

## Tests run, on the local merge

```
apps/web         Test Files  159 passed (159)   Tests  2495 passed (2495)
packages/ui-web  Test Files  31 passed (31)     Tests  1405 passed (1405)
packages/tokens  Test Files  3 passed (3)       Tests  22 passed (22)
apps/web first-screen: 63 pages, 0 over 300.0 KB. Budget kept.
```

Type check and lint of `apps/web`: clean. The first try of all of these failed because the shared packages had not been built in the fresh checkout; they were built and everything was run again.

## Done when, line by line

- pfw3 hand-over and the task it names read: yes (rows M4-08, M6-12, M8-10, M9-11 of the premium-feel scores).
- Merged locally with main, not pushed: yes. The conflict was resolved by hand.
- The two motion works agree: yes, except that "It's on" has no fade under Reduce Motion (finding 2).
- All tests of each changed package: yes, `apps/web` is the only one.
- Type checks: clean.
- Plan page under 300 KB: yes, 296.6 KB.
- Sha of main given: yes.
- Report only, with counts and "Tests" at the top: yes.

## Known limits

- No real phone, no Safari. Browser checks used Chromium with a stand-in API and made-up data.
- Layout shift was measured once per page. The night, booking and square-up pages were not measured.
- The test in finding 5 failed once and could not be made to fail again.

## What is left

- Decide which minors to fix before landing. Finding 2 is one CSS rule.
- Land the branch under a new name (decision 146).

## Founder said

Nothing was typed in this session.
