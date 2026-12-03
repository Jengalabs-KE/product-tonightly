Status: finished
Model and effort I ran as: Sonnet 5.5, high

What I did: walked scenario rows 1, 4, 5, 6 and 19 end to end against the real plan API, on made-up crews and a controlled clock.
The row tests pass, with 12 gaps from plan/12 kept as `it.fails` (findings below). Booking only works with routes the test mounts itself.
Tests only. The checks are NOT all green: 6 tests fail in two files this part did not touch (see below).

Files changed:
- apps/api/test/scenarios/driver.ts
- apps/api/test/scenarios/sc-01.test.ts, sc-04.test.ts, sc-05.test.ts, sc-06.test.ts, sc-19.test.ts
- apps/api/test/scenarios/shipped-app.test.ts
- .handover/plg3e-build.md

## Findings (one per `it.fails`; severity per decision 144)

| # | Severity | Row, test file | What differs from plan/12 |
|---|----------|----------------|---------------------------|
| 1 | blocker | all rows, shipped-app | The app as served has no self-booking routes: `mountSelfBookings` is called nowhere in `apps/api/src`. Recording a booking returns 404, so T7, T8 and T11 cannot happen. The module README describes the one line still to add. |
| 2 | major | all rows, shipped-app | "We're here" succeeds but the plan stays `locked`; it never becomes `happened`. |
| 3 | major | all rows, shipped-app | The check-in writes no `visits` row, so the night is not counted (seen with the booking routes mounted). |
| 4 | major | 1, sc-01 | K5 met: the organiser is not asked "Lock on X now?". |
| 5 | major | 1, sc-01 | Everyone in has voted: the same, no prompt. |
| 6 | major | 4, sc-04 | Tie step 4 (shorter trip) never runs. The plan locks on the far place on fit score: a wrong winner. |
| 7 | major | 5, sc-05 | Options made together do not keep the organiser's order, so "the first option stands" picks any of them. |
| 8 | major | 5, sc-05 | A locked plan with no word never expires (K22, T17). |
| 9 | major | 5, sc-05 | An invited friend who never answered is not told at the lock. This reads "then all" and 1.7 as including them. |
| 10 | minor | 6, sc-06 | After K2 the line is "Baobab Terrace won. 1 of 5 picked it.": nothing shows it was the organiser's pick. |
| 11 | major | 19, sc-19 | Nobody is told which shared setting to loosen. The refused lock suggests "Add a place or use Just pick"; the tests show Just pick is refused for every listed place. |
| 12 | major | 19, sc-19 | The concierge offers no 2 new options. |

Seen while reading the code, not tested:
- The worker has no job for the self-check timers (`booking_selfcheck`, K12), so they would never fire.
- Cancelling a loop plan seems to leave the `plan_lock_confirm` (K2) timer pending.

## Tests run and result
All through the heavy gate, on an own database (`tonightly_plg3e`, dropped afterwards). No GitHub Actions.

- `pnpm install --frozen-lockfile`: exit 1 only for ERR_PNPM_IGNORED_BUILDS (esbuild, sharp); the API build then passed.
- `pnpm --filter @tonightly/api exec vitest run test/scenarios`: pass.
  `Test Files  6 passed (6)` / `Tests  14 passed | 12 expected fail (26)`
- `pnpm turbo run lint typecheck test --filter=...[origin/main] --env-mode=loose --continue`: FAIL.
  `Tasks:    25 successful, 27 total` / `Failed:    @tonightly/api#test, @tonightly/mobile#test`
  (`origin/main` is behind, so this covered 8 packages.)
- `pnpm --filter @tonightly/api exec vitest run` (whole API suite): FAIL, only in `test/contract/linkouts.test.ts`.
  `Test Files  1 failed | 33 passed (34)` / `Tests  3 failed | 321 passed | 12 expected fail (336)`
- `linkouts.test.ts` alone on a freshly built database: the same 3 fail (`Tests  3 failed | 22 passed (25)`).
- `apps/mobile` `src/features/party/__tests__/screens.test.tsx` alone: the same 3 "Host a party" tests fail.

The 6 failures are not from this part: each file fails when run alone, and this part only adds files in
`apps/api/test/scenarios`. Likely cause for both, not proven: fixed dates that are now past.
The party test fixes "now" at 2 Dec 2026 and asks for a party on 3 Dec; the link-out test fixes its clock at 2 Dec 2026.
Today is 4 Dec. I changed neither (off limits). Someone should fix them: they will fail for every branch if so.

## Self-check against the brief
- Rows 1, 4, 5, 6 and 19 each have an end-to-end test: sc-01, sc-04, sc-05, sc-06, sc-19. Each has a passing walk
  from share to `happened` with no timer left, with the booking routes mounted by the test (finding 1).
  Row 19's open-vote test stops at "still open, cannot lock".
- Goes red if the rule breaks, shown for two rows with a scratch change in `apps/api/src/modules/plans/loop.ts`,
  restored with `git checkout` and never committed:
  - Row 4: told the engine there is no organiser. The 2-each tie test failed (`tie_fit` instead of `tie_organiser_pick`).
  - Row 19: stopped marking places that break a limit. Both end-to-end tests failed (the plan locked).
- Every `it.fails` has a finding: 12 and findings 1 to 12. I ran all 12 once as plain tests; each failed on its own
  assertion. The trip test was then made stricter and checked again: the far place wins today.
- This hand-over says `Status: finished` and is committed (not pushed, as this session's rules say).

## Known limits
- The booking steps use routes the test mounts; the served app does not have them (finding 1).
- The clock is not faked: moving time forward moves this plan's stored times back. The driver also freezes the
  cutoff the API worked out at share.
- The made-up places have unknown opening hours, so the hour of the run does not decide a walk.
- I ran the tests only between about 00:15 and 00:40 server time (EAT).
- The driver imports `tests/scenarios/harness/walk.ts`. Turbo's cache for the API tests does not watch that folder.
- The two scratch changes show two rules, not every assertion.

What is left or risky: the findings above, finding 1 first; and the 6 date-related failures outside this part.

## Founder said
nothing
