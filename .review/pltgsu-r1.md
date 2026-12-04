# Review pltgsu, round 1 (fix1)

Reviewed: `git diff origin/main...origin/oracle/pltgsu` (head ac5bdb14, code commit 671cd39f) against the builder's brief and `.handover/pltgsu-fix1.md`. Read-only review on the Mac (diff and callers read; Mac load about 31 to 45, so no install and no database). Report only; nothing fixed.

Round: 1
Findings: 4
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/whatsapp/test/global-setup.ts:14-16 The goal is "running any API test file without TEST_DB_REUSE=1 no longer drops a test database that already exists", but the WhatsApp module has its own global setup that still runs `scripts/test-db.sh` on every run without a flag, and the script starts with `drop database if exists tonightly_b22 with (force)`. `pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts` (its README's documented run) therefore still drops an existing `tonightly_b22` with no flag. The file is outside the builder's allowed files, so this is a brief gap rather than a builder error, but the promised rule does not hold for this API test run. Suggested fix: allow this file and have it call the same `decideSetup` / `databaseExists` / `refusalMessage` (export `databaseExists`, or a `setupDatabase(db)` helper from apps/api/test/global-setup.ts) with `TEST_DB_NAME` fixed to `tonightly_b22`; add a row that the WhatsApp setup refuses an existing database with no flag.
2. [minor] apps/api/test/global-setup.ts:69 The name is resolved with `env.TEST_DB_NAME ?? "tonightly_api_test"`, but the script uses `${TEST_DB_NAME:-tonightly_api_test}`. With `TEST_DB_NAME` set but empty (`TEST_DB_NAME= pnpm test`, a blank line in an env file), the check asks about the database `''`, gets "not there", decides `build`, and the script then drops and rebuilds the shared `tonightly_api_test`: the exact incident this task fixes. The module configs (ask, seen, takes `vitest.config.ts:11`) use `??` too, so they also pass the empty name on. Suggested fix: `const db = env.TEST_DB_NAME || "tonightly_api_test";` (same rule as the script), and a decision-test row for an empty name; or refuse an empty `TEST_DB_NAME` outright.
3. [minor] apps/api/test/global-setup.ts:56 Any failure of the check returns `null`, and `null` falls through to the script, as the brief asked. The brief's reason is only "the container is not running". A check that fails for another reason (docker exec timing out or erroring under load, a psql error) while the script's own `docker inspect` and `drop` then succeed still drops an existing database with no flag. There is also no timeout on the check, so a hung `docker exec` hangs the run. Suggested fix: fall through only when `docker inspect <container>` fails (the script's own test), and otherwise treat a failed check as "refuse" with a message saying the check failed; give `execFileSync` a timeout (for example 30 s).
4. [low] apps/api/src/modules/takes/README.md:15 Still says the plain run builds the database first ("built first, about 20 s"); after this change a second plain run refuses. The ask and seen modules share the setup, so the same holds for them. Suggested fix: say a plain run builds the database only when it does not exist, and name `TEST_DB_REBUILD=1` (the file is outside the allowed files, so add it to them or leave it to a docs sweep).
Tests: not run
Verdict: fix needed

## Round 1 earned (decision 144 (6))
- Done when with a test per case: yes (pasted in the brief; one decision row per flag, the refusal, a missing database, the message text).
- The builder ran the touched test file (8 of 8 pass) and the package typecheck and pasted the output. Lint of the package was not run. The typecheck fails with 109 errors and was not compared with main (see below).
- Self-check and known limits: yes.

## Checks
- Callers that relied on rebuild-every-run: CI (`.github/workflows/check.yml`, API, WhatsApp and Takes steps) sets `TEST_DB_FROM_TEMPLATE=1`, so it still builds every run: fine. Local plain runs of `apps/api` and the ask, seen and takes modules now refuse on the second run, as intended; `pnpm test:db` calls the script directly and still rebuilds by design.
- Name between check and script: the module configs set `process.env.TEST_DB_NAME` before the global setup runs (ask, seen, takes `vitest.config.ts:11-12`), so the check and the script see the same name. Quoting: the check escapes `'`; the script refuses any name outside `^[a-z_][a-z0-9_]{2,40}$` before dropping, so case folding cannot pick a different database. Same container variable and default in both. Only the empty name differs (finding 2).
- The tests cover the pure `decideSetup` and `refusalMessage` only. The wiring in `setup()` (no check when a flag is set, the throw before the script) is read, not tested; it is correct as read.
- No secrets, client data or hard-coded paths; `test-db.sh` and every `vitest.config.ts` unchanged; no `main` change.

## Tests
- `vitest run test/global-setup.test.ts`: not run here (Mac load over 30, no install in this review worktree). The builder's run: 8 of 8 pass.
- `pnpm --filter @tonightly/api typecheck` against main: not run (needs an install; Mac load over 30). The fix round or the server test seat should compare the error count on main da93a923 and on ac5bdb14 after `pnpm install`; the diff adds no type errors as read (the new code is typed, and `execFileSync` with `encoding: "utf8"` returns a string).
- End-to-end refusal against a real existing database: not run (no database here).
