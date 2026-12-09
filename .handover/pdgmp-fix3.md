Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: both database tests now un-pause `google_maps_web` before their inserts and pause it again in a
`finally`. Test set-up only; no assertion changed. Code commit: a4e4922e.
Files changed: apps/api/test/contract/places-approvals-system.test.ts,
apps/api/src/modules/ask/test/source-label.test.ts, .handover/pdgmp-fix3.md
Wiring files touched: none

Tests run and result (database `tonightly_pdgmp_fix3`, all through the heavy gate, all exit 0):
- `vitest run test/contract/places-approvals-system.test.ts`: pass
  `Built tonightly_pdgmp_fix3 from 66 migrations.` `Test Files  1 passed (1)` `Tests  7 passed (7)`
- `vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/source-label.test.ts`: pass
  `Built tonightly_pdgmp_fix3 from 66 migrations.` `Test Files  1 passed (1)` `Tests  1 passed (1)`
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no errors)
The four commands are the brief's own. I ran them one after another from a scratchpad script, detached,
because waits for a gate slot were longer than one call may last (26 minutes for the first test).
Set-up: `pnpm install` and the dependency build passed. `supabase_db_tonightly` was already running; I did
not start, stop or reset it.

Self-check against the brief:
- Contract file passes, including the google_maps_web credit test: yes, 7 of 7.
- Ask label test passes ("OpenStreetMap" and "Plansy listing"): yes, 1 of 1, assertions unchanged.
- Source is paused again even on failure: yes, the restore is in a `finally` in both tests (read in the diff).
- No assertion weakened, no product, migration or `supabase/` file changed: yes, `git diff --stat 88533407 HEAD`
  listed only the two test files and this hand-over.
- Typecheck and lint pass: yes.
- Hand-over says finished and is committed: this commit.

Known limits:
- I did not force a failure to watch the `finally` run, and did not run the two tests against the code from
  before the product fix.
- My test database `tonightly_pdgmp_fix3` is still on the local Postgres server.
What is left or risky: nothing for this part.

## Founder said
nothing
