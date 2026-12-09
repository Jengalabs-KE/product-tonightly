Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Check 39 was a test bug, not a product bug. The place total in `ranking.buzz.mentions` also holds Plansy's own signals (the fixture take counts 1 once the clock passes `as_of`); the instagram family itself held 0. The test now reads `by_family -> 'instagram' ->> 'mentions'` (must be 0), checks the P1 row exists and the instagram family is present, and keeps the "no label" check.
Also listed `services/discovery/src/discovery/trends/guard.py` in `PYTHON_NETWORK_FILES` (it imports `requests`) with a true reason. No product code, no migration, no `services/discovery` change.

Files changed:
- supabase/tests/pdig_trends_test.sql
- services/agents/src/guardrails/cost-map.ts
- .handover/pdigfx-build.md

Wiring files touched: none

Tests run and result:
- Reproduction (untouched check, `as_of` temporarily `now() + interval '1 hour'`): FAIL.
  ```
  # 1 {"plansy": {"points": 2.00, "voices": 1, "mentions": 1}, "instagram": {"points": 0.54, "voices": 0, "mentions": 0}}
  # Failed test 39: "trends rows are not counted as mentions"
  #         have: 1
  #         want: 0
  ```
  So the place total was 1 from Plansy's own take; instagram was 0. On the untouched file at the current clock (after 03:00 UTC) it passed (45 tests), so a green run proved nothing.
- `pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/pdigfx_build supabase/tests/pdig_trends_test.sql`, final file, fixed `as_of` (2026-12-09 06:00+03): pass.
  ```
  Files=1, Tests=47, ... Result: PASS
  ```
- Same, with `as_of` temporarily `now() + interval '1 hour'` (the fixture take counts): pass, `Tests=47 ... Result: PASS`. Then restored to the fixed `as_of`.
- Same, with the trends hashtag row temporarily turned into a `mention` row (to prove the check bites): FAIL, then reverted.
  ```
  # Failed test 40: "trends rows are not counted as mentions"
  #         have: 3
  #         want: 0
  Failed 1/47 subtests
  ```
  (I then moved the "mentions" check ahead of the "row exists" check, so it is test 39 again.)
- `heavy -- pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass, `Test Files 1 passed (1)`, `Tests 54 passed (54)`.
- `heavy -- pnpm --filter @tonightly/agents typecheck`: pass (`tsc --noEmit`, no errors).

Self-check against the brief:
- Check 39 does not depend on the clock: it reads only the instagram family; passes at the fixed `as_of` and at `now() + 1 hour` (both runs above).
- Check 39 fails if a trends row is counted: shown with the temporary `mention` rewrite (have 3, want 0), reverted. The row-exists check stops it passing on an empty result.
- Plansy's own take can no longer fail it: the `now() + 1 hour` run passes (the take counts there; plansy family mentions 1, instagram 0).
- "and give no label" and every other check pass: 47 of 47.
- `cost-map.test.ts` passes with the trends file listed: 54 of 54. No other file was named by the test.
- `enabled = false` unchanged: `git diff --stat b12ee81f HEAD` shows only the three files above; nothing under `services/discovery/`. I did not run the trends job or make any Instagram request.
- Database dropped: `select count(*) from pg_database where datname = 'pdigfx_build'` prints 0. `git status` is clean; `apps/api/.test-db.log` is not tracked.
- This file is committed with `Status: finished`.

Known limits:
- The label check still passes on any row with a null label; the new row-exists check covers the empty case.
- `pnpm install --frozen-lockfile` exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp) yet installs fine (known quirk); I did not approve builds.
- The test database built from 70 migrations without error.

What is left or risky:
- The earlier review (minor): the `pdig_01` migration's timestamp (`20261208140000`) sorts before four migrations already on main, so landing needs a rename or `supabase db push --include-all`. Not changed here; for whoever lands the work.
- The trends data source stays switched off (`enabled = false`).

## Founder said
nothing
