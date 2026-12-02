Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), medium
What I did: Closed the only major in .review/plself-r2.md (the missing test run) by running the full API suite, lint, typecheck and the g4 SQL test on this server. No code, test or migration changed.
Files changed: .handover/plself-fix3.md
Code tested: commit 24df3d5 (this branch before this part), plus the three G2 migrations and two G2 SQL tests from origin/oracle/p11schema at d13f31f, copied in untracked and removed afterwards.

| Finding | Change | Test |
|---|---|---|
| 1 major: fix1's tests were never run and pasted | None to code; the run is pasted below | Full API suite 235 of 235; g4 SQL 42 of 42 |
| 2, 3 minor | Not touched (blockers and majors only; no line changed) | n/a |

## Tests run and result
Database: own scratch database tonightly_plself_fix3 on the shared local Postgres, dropped afterwards. Heavy commands went through the gate. `pnpm install --frozen-lockfile` added all packages and ended with ERR_PNPM_IGNORED_BUILDS (expected on this server). Built @tonightly/geo and @tonightly/huddle-engine first.

`pnpm --filter @tonightly/api test`: pass
```
$ vitest run
Built tonightly_plself_fix3 from 47 migrations.
 Test Files  21 passed (21)
      Tests  235 passed (235)
   Duration  98.49s (tests 86%, import 11%, transform 3%)
```
`pnpm --filter @tonightly/api lint`: pass
```
$ eslint .
```
(exit 0, no problems)

`pnpm --filter @tonightly/api typecheck`: pass
```
$ tsc --noEmit
```
(exit 0, no output)

`supabase test db --db-url <scratch db> supabase/tests/g4_self_booking_test.sql` (freshly rebuilt, G2 migrations applied before g4): pass
```
g4_self_booking_test.sql .. ok
All tests successful.
Files=1, Tests=42
Result: PASS
```
Extra, same database: `001_coverage_test.sql` and the two G2 tests: one failure
```
001_coverage_test.sql: Failed test 11: "service-only tables are not granted to anyone"
#     Extra records:
#         (plan_night)
#         (upload_links)
# Looks like you failed 1 test of 1464
g2_group_loop_test.sql ....... ok
g2_holds_approvals_test.sql .. ok
Files=3, Tests=1684
Result: FAIL
```
Both tables are created by 20261204120000_b42_01_night_squareup_storage.sql, which is already on main. They are not G4's.

## Self-check against the brief
- Each blocker and major has a fix and a test or quote: 0 blockers, 1 major; the pasted runs above are its fix.
- No file outside the list changed: only .handover/plself-fix3.md (`git diff --stat 24df3d5`).
- Says `Status: finished` and is committed. Not pushed: a server session commits only.

Known limits: only the API package was linted, typechecked and tested, as no package changed in this part. Of the older SQL tests only 001 was run. I did not rerun 001 without G4 to compare; the attribution rests on which migration creates the two tables.
What is left or risky:
- Minors 2 and 3 of round 2 (check-in has no time window, "in" check or closed-plan check): for OPEN-ITEMS.md.
- 001 coverage test 11 fails on plan_night and upload_links (B42, on main): for whoever owns B42.
- G2's migrations are not on this branch; g4 needs them applied first.
- Mount line for the integrator, in `apps/api/src/app.ts` `buildApp` after `mountAsk(app, deps);`: `mountSelfBookings(app, deps); // G4's table (extraRouteTables.selfBookings)` (import and follow-ups in `bookings/self/README.md`).
Blocked on: nothing

## Founder said
nothing
