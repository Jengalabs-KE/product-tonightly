Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed major 2 (opt-out check missed outside ids) in the collections SQL, with two new database tests. Major 1 (e2e never run) could not be done here: no Docker and no Supabase stack in this cloud container.
Files changed: apps/admin/src/collections/sql/b21_02_collections.sql, apps/admin/test/collections/collections.db.test.ts, .handover/pladmin-fix2.md

| Finding | Change | Test |
|---|---|---|
| Major 2: opt-out misses outside ids | New `private.admin_venue_opted_out(place)` follows the importer's `_opted_out`: `discovery_optouts` `place_ids` and venue-scope `source_optouts` now also match `place_external_ids.external_id` (and our uuid). `admin_collection_problems` calls it. | db test "refuses a venue opted out by an outside id" (Google-style id, both lists) |
| Minor 3 (same lines): names, domains | `private.admin_venue_key` (unaccent, non-alphanumerics to one space, trimmed) equals `venue_key`; domain/url/handle opt-outs match `places.website` and `places.instagram`; `domains`/`urls` kinds in discovery list too | db test "matches names the way the importer does ..." |
| Major 1: e2e never run | NOT fixed. Needs the local Supabase stack and `pnpm dev` on 5186 on jenga-cloud. | none |

Tests run and result:
- `pnpm --filter @tonightly/admin typecheck`: pass. `lint`: pass.
- `vitest run -c test/collections/vitest.config.ts --project unit`: 3 files, 33 passed.
- DB tests (`--project db`): NOT RUN, because the container has no Docker, PostGIS or pgvector. I ran the two new SQL functions alone on a scratch Postgres 16 with minimal tables: before inserting opt-outs all 4 test places gave false; after, the accented name, curly-apostrophe name, domain and Google-id places all gave true. The two new db tests themselves have not run against the full schema.
Self-check against the brief:
- Each blocker/major has a fix and test: major 2 yes (tests written, SQL probe run; full db suite unrun). Major 1: no, blocked by environment.
- No file outside the list changed: only the two files above plus the hand-over.
- Hand-over pushed: yes.
Known limits: db suite and both Playwright specs not run here. The new SQL creates the `unaccent` extension (`if not exists`, schema extensions), as B25 does. Domain match is substring, as in the importer.
What is left or risky: Major 1 (run `pnpm --filter @tonightly/admin e2e` and the collections spec on jenga-cloud, paste output). Left open, out of scope: minors 4 (ops pause and handover wrongly refused), 5 (opt-out after publish stays featured), 6 (screen preview has no opt-out flag), 7 (fixture phone `+254700000000` should be `fakePhone("venue", 1)`). Run the db suite on a machine with the full stack before merge.
Blocked on: only for major 1: Docker and local Supabase, not available in this cloud container.

## Founder said
nothing
