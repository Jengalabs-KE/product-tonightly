# Hand-over: ps29rs rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/ps29rs-rev1-a1-a4bjc3
Report: .review/ps29rs-r1.md (Findings 1, Blockers 0, Majors 0, Tests: fail, Verdict: minors only)

## What I found

- The fix is correct and minimal. It removes the three conflict-marker lines and keeps both sides: five `editorial.*` inputs and two `handCheck.*` inputs, each once.
- Every input fits its action's schema.
- The base merge has no other badly resolved hunk.
- The database test now runs. All 32 role-gate cases pass, including the seven under review.
- One database case fails: "the service key can call only the actions". It fails on the three `admin_goodfor_*` functions, which the test's allowed list does not name.
  - This was already broken before this work. The good-for migration is in the merge base, and main's copy of the test has the same gap.
  - Recorded as a minor, with a suggested fix (a `goodforFns` set next to `trendingFns`).
  - Because the test file does not fully pass, I wrote `Tests: fail` and did not round it up.

## Tests run (last lines)

- `pnpm install --frozen-lockfile`: installed, then exited 1 on `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp).
- `pnpm --filter @tonightly/admin run typecheck`: `$ tsc --noEmit`, no errors (pass).
- `pnpm --filter @tonightly/admin exec eslint test/db/rights.test.ts`: no output (pass).
- `timeout 900 pnpm --filter @tonightly/admin exec vitest run --project db test/db/rights.test.ts`:
  - `FAIL |db| test/db/rights.test.ts > rights > the app roles can call no admin function; the service key can call only the actions`
  - `AssertionError: private.admin_goodfor_decide(uuid,uuid,text,text): expected true to be false`
  - `Test Files  1 failed (1)`
  - `Tests  1 failed | 37 passed (38)`

## How the database was started

1. Started `dockerd`.
2. The first `pnpm db:start` failed on the missing network, so I ran `docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly`.
3. Ran `pnpm db:start` again. Image pulls hit "Data limit exceeded" at first; the start script retried and came up.

The local stack is still running in this container.

## Founder said

(nothing)
