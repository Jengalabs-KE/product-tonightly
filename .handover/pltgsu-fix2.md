Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added `setupDatabase(name)` to apps/api/test/global-setup.ts (built from decideSetup, databaseExists, refusalMessage); the WhatsApp setup now calls it with `tonightly_b22`.
An empty TEST_DB_NAME is refused outright. A failed existence check refuses unless `docker inspect` fails (container missing); both docker calls have a 30 s timeout.
Wrote the decision rows first, saw 10 fail, then fixed.
Files changed: apps/api/test/global-setup.ts, apps/api/test/global-setup.test.ts, apps/api/src/modules/whatsapp/test/global-setup.ts (no migration)
Wiring files touched: none
Tests run and result:
- `TEST_DB_REUSE=1 TEST_DATABASE_URL=postgresql://none:none@127.0.0.1:1/none_test pnpm exec vitest run test/global-setup.test.ts`: pass. "Test Files 1 passed (1) / Tests 19 passed (19)".
- `tsc --noEmit` in apps/api: 45 errors, none in the changed files (grep "global-setup" is empty). Workspace packages were not built here and I did not compare with main, so the count is not shown to be unchanged.
Not run: scripts/test-db.sh, any database test, full suite, lint.
Self-check against the brief:
- WhatsApp setup refuses an existing tonightly_b22 with no flag, through the same helper: row "the WhatsApp database tonightly_b22 is refused..." passes; the setup file reads `setupDatabase("tonightly_b22")`.
- Empty TEST_DB_NAME refused before anything runs: decision rows, and a setupDatabase row that checks neither the check nor the script ran.
- Failed check refuses unless the container is missing: rows "refuses when the check failed..." and "no-container builds"; `timeout: CHECK_TIMEOUT_MS` (30 000) is set on both docker calls.
- test-db.sh and the vitest configs: not touched (only the three files above changed).
Known limits:
- `databaseExists` itself (real docker calls) is not tested; the logic around it is, with injected stand-ins.
- An empty TEST_DB_NAME in the shell is also refused for the WhatsApp setup, though it fixes its own name (the safe side).
- The takes README low was left alone, as the brief said.
What is left or risky: typecheck count on main was not compared; a run on the server with Docker should confirm the real check.

## Founder said
nothing
