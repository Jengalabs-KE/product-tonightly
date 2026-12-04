# Database test gate 3: results

Server jenga-cloud, 4 Dec 2026. Postgres: container `supabase_db_tonightly`, 127.0.0.1:54422. Own databases only.
Every heavy run went through `heavy` (one slip, see "Set-up notes").

| # | branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|---|
| 0.1 | main | 7cc048bb | `test-db.sh` build (`pdbgate3_main`, `_api`, `_admin`) | built, 52 migrations / 0 / 0 | none |
| 0.2 | main | 7cc048bb | `supabase test db` (whole pgTAP suite, 26 files) | 2873 / 0 / 0 | none |
| 0.3a | main | 7cc048bb | apps/api `npx vitest run` (32 files) | 380 / **1** / 0 | `wiring.test.ts` > feeds > "Events tonight holds a live event tonight": `expected [] to include '88088e82-…'` (line 93) |
| 0.3b | main | 7cc048bb | rerun alone on a rebuilt database: `npx vitest run test/contract/wiring.test.ts` | 15 / **1** / 0 | same test, same assertion |
| 0.4 | main | 7cc048bb | apps/admin `npx vitest run --project db` (4 files) | 99 / 0 / 0 | none |
| 0.5 | main | 7cc048bb | notify `vitest run --config vitest.db.config.ts`, `NOTIFY_DB=1` (5 files, all `test/db`) | 72 / 0 / 0 | none |

## Notes on step 0

- **The one API failure depends on the time of day. It is a fault in the test, not in the merged code.** The test
  starts its event one hour from now. "Events tonight" ends at 05:00 Nairobi time
  (`ranking.tonight_end`, `supabase/migrations/20261201120200_b25_03_feeds.sql:292`). Both runs were between 04:00
  and 05:00 Nairobi, so the event started after the cut-off. Checked in the database at the time:

  ```
          nairobi_now         |        event_start         |    tonight_ends
   2026-12-04 04:10:02.546876 | 2026-12-04 05:10:02.546876 | 2026-12-04 05:00:00
  ```

  So it should fail on any run from 04:00 to 05:00 Nairobi (01:00 to 02:00 UTC) and pass at other times. That
  second half is worked out from the SQL; it was not run outside the window unless a row below says so.
- Gate 1's three `linkouts.test.ts` failures did not happen: every `linkouts` test passed.
