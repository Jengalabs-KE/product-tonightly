Status: finished
Model and effort I ran as: sonnet, medium
What I did: Changed the API `test` script to run the main config, then the no-database module sets (`test:modules:offline`). Added `test:modules:db` for the four database sets. Left the configs alone.
Files changed: apps/api/package.json (scripts only), .handover/pltmod-fix1.md. No migration.
Wiring files touched: apps/api/package.json (scripts)

Scripts (apps/api):
- `test` = `vitest run && pnpm run test:modules:offline`. Needs a database (main config). Fails if any step fails.
- `test:modules:offline` = consents config, then whatsapp test-offline config. No database. (whatsapp: 9 tests skip without `PEOPLE_TEST_PG_URL`.)
- `test:modules:db` = ask (`tonightly_b28`), seen (`tonightly_seen`), whatsapp (`tonightly_b22`), takes (`tonightly_b30`), one after another. Needs a database. NOT called by `test`. Each set builds its own named database unless `TEST_DB_REUSE=1`. For the README (pltgsu).

Tests run and result:
- consents config: pass. `Test Files 1 passed (1) / Tests 30 passed (30)`
- whatsapp test-offline config: pass. `Test Files 3 passed | 1 skipped (4) / Tests 20 passed | 9 skipped (29)`
- `pnpm run test:modules:offline` (the no-database part of `test`): pass, both sets ran with the same counts as above.
- `pnpm --filter @tonightly/api typecheck`: pass (no errors).
- Not run here (needs a database): `pnpm --filter @tonightly/api test` whole, and `test:modules:db`.
- Note: workspace build printed a lockfile "install failed" warning but built geo and huddle-engine fine.

Self-check against the brief:
- `test` runs consents and whatsapp test-offline as well as main, and `&&` makes it fail if any fails: see package.json; offline part run alone with counts above.
- One script runs the four database sets and `test` does not call it: see package.json.
- Hand-over says what each script runs and which needs a database: above.
- No vitest config, turbo or workflow changed: diff touches only apps/api/package.json and the hand-over.
- Files listed, Status finished, pushed.

Known limits: `test:modules:db` and the full `test` were not run (no database in the cloud box). `&&` chains stop at the first failure, so a failing early set hides later ones.
What is left or risky: nothing. The comment in the ask/seen/takes configs about "when B09 adds ... pnpm test" is now out of date; I did not touch it (configs are off limits).

## Founder said
nothing
