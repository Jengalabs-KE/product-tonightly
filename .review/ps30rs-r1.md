# Review: ps30rs, round 1

Reviewer: a fresh session that did not write this code (opus, high).
Branch: `oracle/ps30rs` at `1474c66`, against base `e96c908d` (`git diff e96c908d...oracle/ps30rs`).
Goal: resolve the committed merge conflict markers in `apps/admin/test/db/rights.test.ts`.

Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [minor] apps/admin/test/db/harness.ts:80 The harness re-applies the B21 and ps2011 migrations but not `supabase/migrations/20261209093000_ps30_advisory.sql`, so the `advisory.raise` and `advisory.lift` role-gate cases, and the "service key can call only the actions" case, pass only on a local stack where that migration was already loaded (for example after `supabase db reset`). On a stack started before ps30, `private.admin_advisory_*` does not exist and those cases fail with a missing-function error, not a role result. This was there on the ps30 side before the merge (`e96c908d^1` harness has the same gap), so it is not caused by this part. Fix: in a later ps30 step, either add a `ps30Migrations()` loader after `ps2011Migrations()` in `Db.open()` (and the same file in `apps/admin/scripts/db-apply.sh`), or write in the hand-over that the server stack must be reset before the db test.
Tests: fail (db test not run: no database; typecheck and lint results below)
Verdict: minors only

## Was round 1 earned (decision 144 (6))

Yes. The brief's context pack has a definition of done with a test per case. `.handover/ps30rs-build.md` has the builder's test output (typecheck pass, eslint pass, db test not run with the `ECONNREFUSED` reason) and a self-check with known limits. Nothing missing.

## 1. The diff against both merge parents

`git diff --stat e96c908d...oracle/ps30rs`:

```
 .handover/ps30rs-build.md         | 24 ++++++++++++++++++++++++
 apps/admin/test/db/rights.test.ts |  3 ---
```

The only code change removes the three marker lines (`<<<<<<< HEAD`, `=======`, `>>>>>>> origin/main`) from the `inputs` object of `dummy()`. No value changed.

Note: `e96c908d`'s parents are `f09daa6` (oracle/ps30) and `0d9fafc` (main, "Land pdmus"). The context pack names `b86e9f51` as the main side; that commit is not in this clone. I compared against the real parents.

- `git diff e96c908d^1 oracle/ps30rs -- apps/admin/test/db/rights.test.ts`: only the two `handCheck.*` lines are added. Everything else in the ps30 file (imports, setup, both `advisory.*` lines and their comment, every later test case) is unchanged.
- `git diff e96c908d^2 oracle/ps30rs -- apps/admin/test/db/rights.test.ts`: only the ps30 comment and the two `advisory.*` lines are added. Everything from main is unchanged.

So nothing from either side is lost or doubled. Each of the four keys appears once. The rest of the file (imports, `ROLES`, the role-gate loop, the rights, views and audit cases) is the same on both sides and in the result.

## 2. Marker search and what the test depends on

Repo-wide search at the tip of `oracle/ps30rs`:

```
$ git grep -nE "^(<<<<<<< |=======$|>>>>>>> )" 1474c66
(no output)
```

No markers remain anywhere.

What the test depends on, after the same merge:
- `apps/admin/src/contract/admin.ts`: has `handCheck.draw` and `handCheck.record` (lines 229 and 234) and spreads `...advisoryActions` (line 251) from `apps/admin/src/advisory/contract.ts`. So `AdminActionName` holds all four, and the `Record<AdminActionName, ...>` type in `dummy()` makes a missing or extra key a type error.
- SQL function names: `admin_hand_check_draw` and `admin_hand_check_record` are in `supabase/migrations/20261209110000_ps2011_01_data_quality.sql`; `admin_advisory_raise` and `admin_advisory_lift` are in `supabase/migrations/20261209093000_ps30_advisory.sql`. Both match the `sql.fn` names in the contract, and the argument order matches the function signatures.
- `apps/admin/test/db/harness.ts`: the merge added main's `ps2011Migrations()` loader cleanly; no conflict there.

## 3. Will the four role-gate cases pass

By reading:
- `advisory.raise` / `advisory.lift`: both functions call `private.admin_begin(p_actor, array['ops', 'founder'])` first, which raises `42501` (`forbidden`) for curator, moderator, member and suspended. For ops and founder, `raise` passes its checks with the dummy input (level `hide`, a 30-character message, 2 days in 2099) and stops at `area not found` (`P0002`, `not_found`); `lift` stops at `advisory not found`. That matches `canRun` with `ADVISORY_ROLES = ["ops", "founder"]`.
- `handCheck.draw` / `handCheck.record`: both call `admin_begin` with `curator`, `ops`, `founder`, matching the contract roles.
- The harness re-applies B21 and ps2011 inside its transaction. Neither file redefines any ps30 function (`admin_advisory_*`, `advisory_today`, `area_of_point`, `place_area`, `event_area`, `area_hidden_at`, `advisory_changed_at`), and neither has a blanket `revoke ... on all functions in schema private`; each revokes and grants only its own named functions. B21 does recreate `admin_begin`, `admin_log` and `admin_need_reason` with the same signatures, which the advisory functions call by name, so they keep working. The ps30 functions keep their `service_role` grant, and each pins `search_path`.
- The only gap is finding 1: the harness does not load the ps30 migration itself.

By running: not run (see Tests).

## 4. Rules

- No secrets, no client data, no hard-coded paths in the change. The dummy inputs use random UUIDs and `example.test`.
- No change to `main`. The part touched only the test file and its hand-over.
- No GitHub Actions run.

## Tests

Each run wrapped in `timeout 900` (the db run in `timeout 300`). No GitHub Actions.

- `pnpm install --frozen-lockfile`: packages linked (1192 added); pnpm then exits 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), the same as the builder saw. It did not affect the runs below.
- `pnpm --filter @tonightly/fixtures run build`: pass (`$ tsc -p tsconfig.build.json`, no errors).
- `pnpm --filter @tonightly/admin run typecheck`: **pass** (`$ tsc --noEmit`, no errors). Because `dummy()` is typed `Record<AdminActionName, ...>`, this proves each of the four keys is present once and none is extra.
- `pnpm --filter @tonightly/admin exec eslint test/db/rights.test.ts`: **pass** (no output).
- `pnpm --filter @tonightly/admin exec vitest run --project db test/db/rights.test.ts`: **db test not run: no database.** `Error: connect ECONNREFUSED 127.0.0.1:54422`; `Test Files 1 failed (1) / Tests 35 skipped (35)`. This container has no Docker daemon (`/var/run/docker.sock` missing), so `scripts/db-start.sh` cannot start the Supabase stack, and a bare Postgres lacks the Supabase roles, `auth` schema and PostGIS the migrations need. No accounts, keys or spend were used.

`Tests: fail` is only for the missing database, so that the db test is run on the server before the merge: `pnpm --filter @tonightly/admin exec vitest run --project db test/db/rights.test.ts`, on a stack that has the ps30 advisory migration loaded (see finding 1). A missing database is not a code finding.
