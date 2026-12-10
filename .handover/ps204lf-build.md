Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Found the cause of the 5 failures: the ps204 migration never let `service_role` (the API) call `private.can_manage_place_photos`.
Added that one grant to the migration, and one database check so a missing grant fails a test. No API code and no contract test changed.
A real project would have failed too: every venue photo upload, add and remove would have answered 500.

Cause in detail: the migration revokes the function from public, anon and authenticated. The revoke from public also removes
the only way `service_role` could call it. The real error, shown by a temporary logger in `apps/api/test/helpers.ts`
(since removed) on all 5 failing requests:
`PostgresError: permission denied for function can_manage_place_photos`
The same error came from calling the function as `service_role` with psql. Storage set-up was not the cause.

Files changed:
- supabase/migrations/20261209120000_ps204_place_photos.sql (the grant)
- supabase/tests/ps204_place_photos_test.sql (the check that the service key may call it)
- .handover/ps204lf-build.md

Wiring files touched: supabase/migrations/20261209120000_ps204_place_photos.sql

Tests run and result (all through the heavy gate, own database `ps204lf_test` rebuilt from zero, no `TEST_DB_REUSE`):
- BEFORE the fix, `npx vitest run test/contract/place-photos.test.ts`: FAIL
  `Test Files  1 failed (1)` / `Tests  5 failed | 3 passed (8)`
- AFTER, same command: pass. `Test Files  1 passed (1)` / `Tests  8 passed (8)`
- `npx vitest run test/place-photo-list.test.ts src/modules/takes/test/photo-consent.test.ts`: pass, but it ran only
  the first file. `Test Files  1 passed (1)` / `Tests  9 passed (9)`
- So the consent file was run through its own config,
  `npx vitest run --config src/modules/takes/vitest.config.ts photo-consent`: pass.
  `Test Files  1 passed (1)` / `Tests  8 passed (8)`
- `npx vitest run test/coverage.test.ts`: pass. `Test Files  1 passed (1)` / `Tests  3 passed (3)`
- `pnpm lint` in apps/api: pass (exit 0). `pnpm typecheck` in apps/api: pass (exit 0).
- `supabase test db` on supabase/tests/ps204_place_photos_test.sql only: pass.
  `All tests successful.` / `Files=1, Tests=53` / `Result: PASS`

Self-check against the brief:
- 8 of 8 on a database rebuilt from zero: the AFTER run above.
- Owner and manager add; host, pending claim, other staff, stranger, signed-out refused: "venue photos" tests pass.
- Bad type, oversize, unknown path, wrong ending, no consent give 400: "refuses a wrong type" passes.
- No unconsented, hidden, old or friends-only Take photo, no person named: "the place photo list" tests and
  photo-consent.test.ts (run through the Takes config) pass.
- Cause named, with the real-project answer, and both runs pasted: above.
- No debug logging left: the temporary logger was never committed; `git status` showed only the migration and the
  database test as changed.
- Hand-over finished and committed: this file.

Known limits:
- Not tried against current main (the brief asks for that only if the test already passed here).
- Of the database tests only the ps204 file was run, not the rest of supabase/tests. No full API suite.
- The migration was corrected in place: a database that already applied the old version does not get the grant
  until it is rebuilt.
- To save waits at the gate, several commands ran one after another inside one slot, from small scripts in the
  session's scratch folder.
- My `ps204lf_test` database is dropped.

What is left or risky:
- Whoever gates this: `apps/api/vitest.config.ts` includes only `test/**`, so naming a file under
  `src/modules/takes/test/` in a plain `npx vitest run` skips it without any warning. Use
  `--config src/modules/takes/vitest.config.ts` (with `TEST_DB_NAME` and `TEST_DATABASE_URL` set to your own database).

## Founder said
nothing
