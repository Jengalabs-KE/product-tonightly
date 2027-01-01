# pxL2-run: test run of a joined commit

Status: finished
Model: sonnet. Effort: low.
Commit run: `5b926ee8fd74d4cfdbeeee0c506013f66545bc0e` (one commit on main `14a90f3abb1082d7dfda3855242115daf2cd1d0b`), in a separate checkout of exactly that commit. Clean before and after.

**Result: no red test.** Run only; no code changed, nothing repaired.

## What changed

This file only.

## Tests run (final summary lines)

| What | Count lines |
| --- | --- |
| database from zero | `173` migrations, last `20261224091000` |
| all SQL tests in supabase/tests, 4 side by side on copies | 85 files, `ok=6262 notok=0`, every file exit 0 and ran its whole plan |
| `supabase/scripts/concurrency-check.sh`, on a copy | 18 `ok` lines, `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `# tests 4` `# pass 4` `# fail 0` `# skipped 0` |
| apps/api test/, part 1 of 4 | `Test Files  48 passed (48)` `Tests  685 passed (685)` |
| apps/api test/, part 2 of 4 | `Test Files  47 passed (47)` `Tests  634 passed \| 5 expected fail (639)` |
| apps/api test/, part 3 of 4 | `Test Files  47 passed (47)` `Tests  801 passed \| 4 expected fail (805)` |
| apps/api test/, part 4 of 4 | `Test Files  47 passed (47)` `Tests  673 passed (673)` |
| module ask | `Test Files  20 passed (20)` `Tests  202 passed (202)` |
| module takes | `Test Files  11 passed (11)` `Tests  155 passed (155)` |
| module seen | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| module whatsapp | `Test Files  12 passed (12)` `Tests  142 passed (142)` |
| module freshness | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| module editorial | `Test Files  1 passed (1)` `Tests  6 passed (6)` |
| module advisory | `Test Files  3 passed (3)` `Tests  39 passed (39)` |
| module consents | `Test Files  1 passed (1)` `Tests  31 passed (31)` |
| module whatsapp offline | `Test Files  6 passed (6)` `Tests  53 passed (53)` |
| apps/api types (`tsc --noEmit`) | exit 0 |
| apps/api lint (`eslint .`) | exit 0 |
| packages/contracts | `Test Files  30 passed (30)` `Tests  379 passed (379)` |
| packages/ranking | `Test Files  21 passed (21)` `Tests  386 passed (386)` |
| packages/ranking, the one test under src/ | `Test Files  1 passed (1)` `Tests  20 passed (20)` |
| packages/ranking database tests | `Test Files  11 passed (11)` `Tests  143 passed (143)` |
| packages/ranking sql-tests | `total 299 checks, 0 failed, 0 files with problems` (12 files) |
| services/notify | `Test Files  19 passed (19)` `Tests  325 passed (325)` |
| services/notify database tests | `Test Files  11 passed (11)` `Tests  173 passed (173)` |
| services/notify sql-tests | `total 27 checks, 0 failed, 0 files with problems` (1 file) |
| services/agents, whole (cost-map tests in it) | `Test Files  61 passed (61)` `Tests  2913 passed (2913)` |
| apps/site tests | `# tests 63` `# pass 63` `# fail 0` `# skipped 0` |
| apps/site build | exit 0, `15 page(s) built`, `Complete!` |

The 9 "expected fail" in the API parts are tests marked that way in the code; they are counted as the runner reports them.

## Test files counted

Same list before and after: 1393 test files in the repository, none missing.

| Folder | Files | Run |
| --- | --- | --- |
| supabase/tests | 85 | 85 |
| apps/api/test | 189 | 48 + 47 + 47 + 47 = 189 |
| apps/api/src (modules) | 58 | 58 |
| packages/contracts | 30 | 30 |
| packages/ranking | 45 | 21 + 1 + 11 + 12 = 45 |
| services/notify | 31 | 19 + 11 + 1 = 31 |
| services/agents | 61 | 61 |
| apps/site | 5 | 5 (one runner total) |
| scripts/test | 3 | 1 (only the one the task names) |

## How it was run, where it differs from the plain set-up

- The container engine was started by hand. The database network was made by hand first, because `pnpm db:start` stopped when the network did not exist yet.
- Shared packages: `pnpm turbo run build` stopped with `Exec format error (os error 8)` before building anything. They were built with `pnpm --filter ... run build` instead (all packages, services/notify, services/agents).
- SQL tests ran with psql on copies of the fresh database (pgTAP added to the copy), not with `supabase test db`.
- The concurrency script names its database inside. A copy of the script outside the repository, with only that name changed, ran against the database copy.
- API parts: `vitest run --shard=N/4`, each part on its own database built from all migrations.
- The offline module had a scratch database given to it, so its real SQL ran too.
- The one test under `packages/ranking/src` is not picked up by that package's config. It ran with a small config outside the repository.

## Done when

1. Every count line is in this file: yes.
2. Pushed: yes.
3. No test runs any more: yes; the local database is stopped and no container runs.

## Known limits

- Not run here, as the task says: apps/web and the phone app.
- Also not run, not asked: tests of other folders (other packages and services, the two other files in scripts/test), and types and lint outside apps/api (the site build includes its own check).
- `packages/ranking/src` test is outside the package's normal run; whoever owns the package may want it in.
- The branch name was given by the session and has a word the repository rules forbid. Rename it when it lands.

## Left

Nothing for this run. Landing is the orchestrator's.
