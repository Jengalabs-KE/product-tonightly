# Hand-over: pt41lf rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/pt41lf-rev1-a1-m8pybq
Report: `.review/pt41lf-r1.md`. Verdict: minors only. 2 findings (1 minor, 1 low), 0 blockers, 0 majors. Tests: pass.

## What I did
- Reviewed the fix diff `e0de478b...oracle/pt41lf` (483b5d6) against the brief and the rules under Context.
- Answered the round-1 entry checks: all three are met by `.handover/pt41lf-build.md`.
- Ran the album test on the branch and on a local merge with current main, plus typecheck and lint of `apps/api`.
- On the local scratch merge only, never committed or pushed:
  - put the old `JSON.stringify` + `::jsonb` code back, to show the report checks can now fail (2 cases failed), then restored it;
  - ran a one-off probe for an upper-case photo id (finding 1: a second request is filed), then deleted it.

## Tests (last lines)
- `cd apps/api && npx vitest run test/contract/album.test.ts`, branch as it is (483b5d6): `Built tonightly_api_test from 66 migrations.` / `Test Files 1 passed (1)` / `Tests 15 passed (15)`.
- Same, local merge of `origin/oracle/pt41lf` with `origin/main` at b99220ed (main has moved on from b86e9f51): `Built tonightly_api_test from 72 migrations.` / `Test Files 1 passed (1)` / `Tests 15 passed (15)`.
- `pnpm typecheck` (apps/api): `$ tsc --noEmit`, clean.
- `pnpm lint` (apps/api): `$ eslint .`, clean.
- Not run, as the brief says: the full suite, other packages, GitHub Actions.

## Notes (not findings)
- Known and not this task's: `oracle/ps2013` (not yet landed) redefines `private.admin_takedown_act` in a later-sorting migration (20261209120000) without `plan_album_photos`. Whoever lands it must carry the album branches over. Main at b99220ed does not clash: its only new takedown mention (`ps14_collections`) calls `private.admin_takedown_hold`.
- Outside pt41, no `JSON.stringify` value is sent with `::jsonb` as a parameter. The `::jsonb` hits in `packages/fixtures/src/sql.ts` and the two web e2e seed files build SQL literals, which is fine.
- Setup in the cloud, same as the builder: start `dockerd`. `scripts/db-start.sh` failed with "network supabase_network_tonightly not found", so I created the network by hand with the localhost bind. Build `packages/geo` and `packages/huddle-engine` with `tsc -p tsconfig.build.json`, then `pnpm db:start`. `pnpm install --frozen-lockfile` ends with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), but the packages are installed and the tests run.
- Branch names: the orchestrator's `claude/...` part branches appear in merge commit messages on `oracle/pt41lf`. Repo rule 8 forbids that, but the brief says it is not a reason to block. I did not count it.
- The local scratch worktree `../pt41lf-merge` (branch `scratch-merge`) is left on this machine. It was never pushed.

## Founder said
nothing
