Status: finished
Model and effort I ran as: Opus (claude-opus-5-5 as configured for this session), medium

What I did: Built the takedown drill for plan/19 row 2.13 (T5): a pgTAP drill for one place, one review excerpt, one Take, one event, one item's social counts and one whole-source purge, with re-loads that must stay out.
Fixed eight real gaps the drill found in a new migration (search docs, buzz, discovery store, deals, Takes, social counts, a console action for item takedowns, purge closing its request).
Added a drill script that refuses any non-local or non-test target, a warehouse step, and a plain-English runbook.

Files changed:
- supabase/migrations/20261209120000_ps2013_01_takedown_gaps.sql (new)
- supabase/tests/ps2013_takedown_drill_test.sql (new)
- services/warehouse/tests/test_takedown_drill.py (new)
- scripts/takedown-drill.sh (new)
- docs/runbooks/takedown-drill.md (new)
- docs/runbooks/README.md (wiring: one row)
- .handover/ps2013-build.md

Wiring files touched: docs/runbooks/README.md (one table row). No change to apps/web/app/api/places/route.ts (it sends max-age=300, under the 1-hour limit) and none to tonightly_warehouse code.

Tests run and result:
- `bash -n scripts/takedown-drill.sh`: pass (`bash -n exit=0`)
- Refusal, made-up remote address: `bash scripts/takedown-drill.sh "postgresql://postgres:pw@db.drill-remote.example:5432/tonightly_drill"` → `REFUSED: host 'db.drill-remote.example' is not this machine. ...` `exit=2` (no connection tried). Also refused: `10.0.0.5:54322` (exit 2), `localhost/tonightly_staging` (exit 2, "names a live, staging or hosted database"), `127.0.0.1:5432/postgres` (exit 2, "does not look like a test copy"). A local `127.0.0.1:54322` target is accepted and then fails to connect here (no database), exit 1.
- `python -m pytest tests/test_takedown_drill.py -q` (services/warehouse, pinned duckdb 2.0.1, psycopg 3.3.9, pytest 9.2.0 in a scratch venv): `1 skipped in 0.01s` (skips without tonightly_b32, as the other integration tests do)
- `ruff check tests/test_takedown_drill.py` (ruff 0.17.6, the pinned version): `All checks passed!`
- No file under apps/ changed, so no package typecheck or lint was owed.
- Base: nothing here was red before my change that I could run; my change adds no new failure to the checks above.

Database tests owed (server gate, needs Docker / a database):
- `supabase test db` → `supabase/tests/ps2013_takedown_drill_test.sql` (the drill; 3 checks are pgTAP todo naming ps209 S11) and `supabase/tests/005_purge_drill_test.sql` (regression for the purge path my triggers hook into). Also run the whole suite once, since the migration adds triggers on places, events, takes, deals, purge_runs, ranking.place_docs, ranking.event_docs, ranking.buzz_observations, discovery_items and discovery_item_sources, and replaces private.discovery_append_only. Watch in particular: 001_coverage_test.sql (function grants, search_path), b30_takes_test.sql, pex_activities_test.sql, pbp_good_for_test.sql, b27_vendor_import_test.sql, b32_warehouse_test.sql.
- `scripts/takedown-drill.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres` after `supabase db reset` (prints PASS/FAIL and the seconds).
- Warehouse step: `services/warehouse/bin/test.sh` (builds tonightly_b32), then `WAREHOUSE_DATABASE_URL=<local tonightly_b32 URL> python3 -m pytest tests/test_takedown_drill.py -q -s` in services/warehouse (test `test_removed_place_leaves_every_landing_file`), or the drill script with WAREHOUSE_DATABASE_URL set.
- Admin and API database suites (`apps/admin/test/db`, `apps/api/test/contract/buzz.test.ts`) touch tables my triggers guard; run them in the batched gate.

Gaps found:
- G1 removed place/event kept its search document (text and vector) in ranking.place_docs / event_docs, and B25 rebuilt it on every change. Fixed in the migration (deleted on removal; guard stops rebuild while removed).
- G2 removed place/event kept its outside social counts, buzz label and trending row; ranking.record_buzz still accepted new counts for it. Fixed (cleared on removal; counts refused while removed).
- G3 removed listing's copy in B02's discovery store (payload, sightings, history) stayed, and new sightings could be added. Fixed (taken down and emptied, history deleted through a new narrow door in discovery_append_only, proof row in discovery_takedowns; kept empty while removed).
- G4 removed place kept its deals (outside title and terms) and their old versions; loaders could add new ones. Fixed.
- G5 no takedown for one Take: a moderator's remove kept text, old versions and photos. Fixed: private.take_takedown erases them, blocks by text hash per place/event, and the Take cannot be shown again.
- G6 no takedown for one item's social counts. Fixed: private.buzz_item_takedown (counts, label, trending, buzz opt-out, re-load refused).
- G7 the console had no action for an excerpt, Take or social-count takedown (admin_takedown_act takes places, events and things to do only). Fixed: private.admin_takedown_item, same roles and founder rule, closes the request.
- G8 admin_source_purge left its takedown request open, so the 24-hour alert would fire after the data was gone. Fixed: a finished purge closes the request it names.
- Not fixed here (ps209's S11): a purge or pause does not clear ranking.buzz labels and ranking.trending_lists / trending_entries rows. Three drill checks are `todo` naming ps209.
- Not fixed, by design or outside my files: a removed place keeps place_external_ids and its places.source_ids keys (B21 keeps them so loaders recognise and skip it; the drill asserts this explicitly); venue_changes evidence and open candidates / verification_queue items for a removed place stay (staff-only; a purge deletes them, a removal does not). Exact change if wanted: in private.ps2013_on_listing_removed, also close open verification_queue rows for candidates that match the place and delete venue_changes for it under `tonightly.purging_source`-style permission; needs a decision because venue_changes is append-only by rule.

Self-check against the brief:
- Place takedown removes every 6.5 copy on this branch: the drill section 2 checks row columns, field values, history, raw facts, ratings, excerpts, photos, deals and deal history, embedding, search doc, answer cache, buzz counts, label, trending list and entry, discovery item/sightings/history and proof, thing to do, warehouse tombstone, request state (owed: drill).
- Review excerpt and Take: sections 3 and 4 check the text is gone from every source and copy, blocks exist, others stay (owed: drill).
- Event: section 5 checks event row, sightings, history, search doc, answer cache, discovery store and history, buzz, trending, tombstone; E2 untouched (owed: drill).
- Social counts: section 6 checks observations, label, trending cleared for an item takedown; purge leftovers marked todo naming ps209 S11 (owed: drill).
- Re-load brings nothing back: section 7 reloads through place_sources, field values, ratings, deals, a named loader update, record_buzz, search refresh, discovery sightings and payload, excerpts from two sources, Take re-show and re-post (owed: drill).
- Whole-source purge: section 8 checks no row from vendor_td in every table, other sources' values stay, request closed, source stays out (owed: drill).
- Script refuses non-local targets before connecting: tested above, exit 2.
- Runbook exists and names every copy with how long each may take: docs/runbooks/takedown-drill.md, table "Every copy, and how long it may take", compared row by row with plan/20 6.5 (adds Takes and deals; omits the `own` inbox, which is ps209's).
- Hand-over says finished, lists database tests owed, and is pushed: this file.

Known limits:
- No database in this session: the drill SQL, the migration and the warehouse test have never run. Expect a first-run fix or two at the server gate.
- admin_takedown_item closes a request on its first item; use one request per item until the console handles lists.
- The drill does not check phones' offline cache (no mobile test harness here).
- Backup retention for production is not recorded; staging keeps 7 nightly dumps plus every pre-deploy dump.
- A takedown'd Take's text block is per place or event: the same words elsewhere are allowed on purpose.

How to turn on the S11 checks and extend to `own` sources after ps209 merges:
- When S11 is merged, the three `todo` checks in section 8 will report "unexpectedly passing": delete the `select todo('ps209 S11: ...', 3);` line.
- Add an `own` source to the drill set-up (type 'own', licence 'own_collected', started paused then switched on with a decision reason), with one place value, one excerpt, one event sighting and one trend count shared with fixture open data. Take each down with `private.own_item_takedown(source, kind, id, request)` through the console, check `own_import_blocks` rows, re-load the same rows and check they are dropped, then purge the source and check a platform block stops a new source key. The 6.5 rows for the inbox folder go in the warehouse/script step.

What is left or risky: the migration replaces private.discovery_append_only (same rules plus one door) and adds before-triggers on busy tables; the full suite at the server gate is the real check. Nothing else.

## Founder said
nothing
