Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), medium
What I did: Ran the full API suite, lint, typecheck and g4 SQL test again, to close round 2 major 1 (check 2 item 1: tests never run and pasted). All pass. No code, test or migration changed.
Files changed: .handover/plself-fix4.md
Wiring files touched: none

## Tests run and result
Commit tested: 1852fcf (eef1238 plus this part's start hand-over, so the same code as eef1238), plus the three G2 migrations and two G2 SQL tests from local branch oracle/p11schema at 33bbac8, copied in untracked and removed afterwards.
Database: own scratch database tonightly_plself_fix4 on the shared local Postgres, dropped afterwards. Heavy commands went through the gate. `pnpm install --frozen-lockfile` added 1192 packages and ended with ERR_PNPM_IGNORED_BUILDS (expected). Built @tonightly/geo and @tonightly/huddle-engine first.

`pnpm --filter @tonightly/api test` (with TEST_DB_NAME and TEST_DATABASE_URL set to the scratch database): pass
```
$ vitest run
Built tonightly_plself_fix4 from 47 migrations.
 Test Files  21 passed (21)
      Tests  235 passed (235)
   Start at  23:09:04
   Duration  171.00s (tests 87%, import 9%, transform 4%)
```
`pnpm --filter @tonightly/api lint`: pass (exit 0, no problems)
```
$ eslint .
```
`pnpm --filter @tonightly/api typecheck`: pass (exit 0, no errors)
```
$ tsc --noEmit
```
`pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_plself_fix4 supabase/tests/g4_self_booking_test.sql`, on a database rebuilt just before: pass
```
Built tonightly_plself_fix4 from 47 migrations.
/home/ubuntu/Work/state/wt/plself-fix4-a1/supabase/tests/g4_self_booking_test.sql .. ok
All tests successful.
Files=1, Tests=42,  1 wallclock secs
Result: PASS
```

## Self-check against the brief
- Full API suite passes, counts pasted: yes, 21 files, 235 of 235.
- Lint and typecheck pass, output pasted: yes.
- g4 SQL test passes, counts pasted: yes, 42 of 42.
- No G2 file committed, scratch database dropped: yes; `git status --short` was empty after removing the copies, and a pg_database count for the name returned 0. This part's commits hold only .handover/plself-fix4.md.
- Says `Status: finished` and is committed: yes. Not pushed (server session commits only).

Known limits: only the API package was linted, typechecked and tested, as no code changed. 001_coverage_test.sql and the G2 SQL tests were not run (not required).
What is left or risky:
- Check 2 minors (check-in time window, "in" check, closed-plan check): not majors, not touched.
- 001 coverage test 11 is a known failure from main (plan_night, upload_links), per the brief.
- G2's migrations are not on this branch; g4 needs them applied first.
- Mount line for the integrator is in the fix3 hand-over and `bookings/self/README.md`.

## Founder said
nothing
