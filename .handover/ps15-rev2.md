# Hand-over: ps15 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps15-rev2-a1-mzs8ye (from origin/oracle/ps15, da495777)

## What I did

I reviewed the fix diff `git diff 28631ef0 da495777` against round 1's report and the fix hand-over. The report is `.review/ps15-r2.md`.

- Result: all three majors of round 1 are fixed, in the API, the timers and the notify policy, not only in the new tests.
- Findings: 6 (0 blockers, 0 majors, 5 minors, 1 low). Verdict: minors only. Tests: pass.
- The minors:
  1. The 3-a-day limit can hold "Back on" after "Called off" got through.
  2. The "waited" guard misses `alone_no_place`: a friend who joins later causes an extension into the past and a lock on the first pitch.
  3. A waited group plan has no timer and no end.
  4. On the web, an invited person who voted still looks unanswered.
  5. The phone has no "time is up" line and shows a "Closes" time already past.
- The low: the notify README does not list `plan_restored`.

## Checks run (on da495777)

- `apps/api` `vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts src/modules/whatsapp/test-offline/notify-templates.test.ts`: `Test Files 1 passed (1)`, `Tests 4 passed (4)`.
- huddle-engine `vitest run test/lock-alone.test.ts test/lock-replan.test.ts`: `Test Files 2 passed (2)`, `Tests 23 passed (23)`.
- notify `vitest run test/back-on-and-late-invite.test.ts test/policy.test.ts test/config-catalogue.test.ts`: `Test Files 3 passed (3)`, `Tests 118 passed (118)`.
- web `vitest run -c src/consumer/plan/vitest.config.ts`: `Test Files 5 passed (5)`, `Tests 324 passed (324)`.
- mobile `vitest run src/features/plan/__tests__/logic.test.ts`: `Test Files 1 passed (1)`, `Tests 19 passed (19)`.
- `tsc --noEmit` in huddle-engine, contracts, services/notify, apps/api, apps/web and apps/mobile: all exit 0. Web and mobile first failed with "Cannot find module '@tonightly/fixtures'" and "'@tonightly/analytics'". Those packages are not built in a fresh checkout. After building them, both are clean.
- Each test command was wrapped in `timeout 900`. Altogether they took well under 15 minutes.

## Not run, and why

- api `test/contract/plans-alone.test.ts` and `plans-restore.test.ts`: there is no Docker daemon and no database in this cloud session. I read both against the code instead (see the report).
- Known red before this task, not run and not counted: 2 cases in api `plans-cancel.test.ts`, and the WhatsApp button case in mobile `sheet.test.tsx`.

## Setup notes for the next session here

- `pnpm install --frozen-lockfile` installs every package, then exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp). The tests run anyway.
- `pnpm turbo run build` failed with "Exec format error". Instead I built these packages one at a time with `pnpm --dir <pkg> run build`: huddle-engine, geo, ui-web, services/payments, fixtures and analytics. The build output is not committed.

## Known limits

- The API findings and the reading of the two database tests come from the code, not from a run.
- I did not check how soon the notify worker picks up a new row. That decides whether a quick Undo drops the "Called off" notice as stale before it is sent (finding 1 discusses both cases).

## Founder said

nothing
