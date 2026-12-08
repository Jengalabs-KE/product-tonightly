Status: finished
Model and effort I ran as: opus, medium

What I did: Added a duplicate planner and job (`python -m tonightly_ingest.dedupe --area nairobi [--dry-run] [--limit N]`). It merges sure pairs through a new service-key-only `private.auto_merge_places`, which a person can undo with `admin_merge_undo`. Unsure pairs go to candidates + verification_queue once.
`getPlace` now also credits the sources of every record merged into the place (active merges only, all levels). A removed or held record, or a paused or opted-out source, adds no credit, and a split takes the added credit off.
Wrote the database tests (pgTAP, ingest, API contract). They have not been run.

Files changed:
- services/ingest/tonightly_ingest/dedupe.py (new)
- services/ingest/tests/test_dedupe.py (new, no database)
- services/ingest/tests/test_dedupe_db.py (new, skips without DATABASE_URL)
- supabase/migrations/20261209140200_ps202_one_record.sql (new)
- supabase/tests/ps202_one_record_test.sql (new)
- apps/api/src/modules/places/routes.ts (credits query in getPlace only)
- apps/api/test/contract/places-credits-merge.test.ts (new, needs the test database)
- match.py is unchanged: dedupe.py imports its helpers (`_pair`, `verdict`, `_Grid`, `_contact_keys`, `_numbers`, `_rank`).

Wiring files touched: apps/api/src/modules/places/routes.ts (only the credits query in getPlace; ps13's search filter is untouched); supabase/migrations/20261209140200_ps202_one_record.sql (new).

Tests run and result:
- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in services/ingest: `python3 -m pytest -q tests/test_match.py tests/test_dedupe.py tests/test_dedupe_db.py`: pass
  `55 passed, 3 skipped in 1.01s` (the 3 skipped are the database tests; no DATABASE_URL)
- in services/ingest: `ruff check tonightly_ingest tests`: pass, `All checks passed!`
- `pnpm install --frozen-lockfile`: ok
- `pnpm turbo run lint typecheck --filter=./apps/api`: turbo could not start any task in this container (`@tonightly/geo#build: ERROR command finished with error: Exec format error (os error 8)`, the same for huddle-engine, before any code runs). This is the container, not the code. I ran the same tasks directly instead:
  - `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build`: `packages/geo build: Done`, `packages/huddle-engine build: Done`
  - in apps/api: `pnpm run typecheck` (tsc --noEmit): pass, no errors
  - in apps/api: `pnpm run lint` (eslint .): pass, no findings
- No API unit test needs no database (the change is one SQL query), so no vitest run.

Database tests owed (server gate):
- `supabase/tests/ps202_one_record_test.sql` (pgTAP; with the other supabase tests, e.g. `supabase test db`). It checks rights (anon, signed-in and staff users get 42501; the use check is internal), one automatic merge (hidden, by_staff null, score, IDs moved, audit row), refusals (already merged, hidden keeper, used record, removed, takedown, not live, keeper of earlier merges, bad score), an exact split with `admin_merge_undo`, credit IDs before and after the split, and no re-merge of a split pair in either order.
- In services/ingest with DATABASE_URL set: `python3 -m pytest -q tests/test_dedupe_db.py`. It checks that a dry run writes nothing, that three copies end in one kept record with no chain, that a used record stays live, that a removed place and its twin are left alone, that numbered branches are asked once with `mid_confidence`, that a second run changes nothing, and that a split pair is not merged again.
- In apps/api: `pnpm test:db` then `pnpm vitest run test/contract/places-credits-merge.test.ts`. It checks that a merged place credits both sources, that a split removes the added credit, all levels, distinct rows, and that a paused source or removed record adds no credit.
- Server steps: apply the migration (`supabase db reset` or the usual migration apply); run the three test commands above; then `python -m tonightly_ingest.dedupe --area nairobi --dry-run` and read the counts before the first real run.

Self-check against the brief:
- The same venue from two sources, and twice from one source, is planned as one merge: yes. `test_same_venue_from_two_sources_is_one_merge`, `test_same_venue_twice_from_one_source_is_one_merge_keeping_the_oldest`, and contact proof in `test_spelling_variant_with_a_shared_unique_phone_is_merged`.
- Two chain branches, Sky Bar / Sky Restaurant and numbered branches are never auto-merged: yes. `test_sky_bar_and_sky_restaurant_are_never_auto_merged`, `test_numbered_branches_are_never_auto_merged`, `test_two_branches_of_a_chain_in_a_row_go_to_a_person`, `test_a_second_close_candidate_sends_the_pair_to_a_person`.
- A used or claimed record is never hidden automatically; a split pair is never merged again; removed and held places are left alone: yes in `test_dedupe.py` (`test_a_used_record_is_kept_never_hidden`, `test_two_used_records_go_to_a_person`, `test_a_pair_split_before_is_never_merged_or_asked_again`, `test_removed_and_held_places_are_left_alone`). The function checks the same rules again under row locks. Database tests written, owed.
- Three copies end with one kept record and no chain: yes. `test_three_copies_end_with_one_kept_record_and_no_chain`, plus the database test.
- A dry run writes nothing and a second run finds nothing new: yes. `test_dry_run_writes_nothing_and_counts`, `test_a_second_plan_after_acting_finds_nothing_new`, `test_one_bad_pair_does_not_stop_the_run`. Database test owed.
- `admin_merge_undo` restores an automatic merge exactly, and anon and signed-in users cannot call the new function: pgTAP test written, owed.
- A merged place credits both sources and a split removes the added one: API contract test written, owed.
- Hand-over lists the database tests owed and the server steps, says finished, and is pushed: yes.

Known limits:
- Keeper order: used or claimed first, then a record that already holds merged records, then Overture-keyed, then oldest. The second rule is mine; the brief did not list it. It keeps merges from chaining. Cost: if an older OSM-only keeper already holds merges and a new Overture copy turns up, the Overture record is hidden, so Overture reloads refresh the hidden record and not the shown one.
- What refreshes after a merge when a source reloads:
  - Overture: its upsert matches on the Overture ID in `places.source_ids`, which stays on its own row. If the kept record is the Overture one, reloads refresh the shown record. If an Overture record was hidden, reloads refresh the hidden row. The kept record keeps the values copied at merge time (losers, re-ranked by `recompute_place_fields`), which go stale.
  - OSM: the loader finds earlier links through `place_external_ids`. An OSM ID moved to the kept place, because the kept place had no OSM ID, refreshes the kept place's OSM values, and the reload moves that `place_sources` row onto the kept place. If the kept place already had an OSM ID, the hidden record's OSM ID stays on the hidden row, and reloads refresh only that hidden row.
  - Foursquare (ps201) and other loaders: depends on how they find earlier links. If they key on `place_external_ids`, they behave like OSM.
- After a split, if an OSM reload had already moved a `place_sources` row onto the kept place, that row stays there until the next OSM reload moves it back. `admin_merge_undo` moves the outside ID back, not the `place_sources` row. Until that reload, the kept place still shows the OSM credit.
- Saves, Takes, pitches, bookings and claims stay on the hidden record (as with staff merges). That is why a used record is never hidden automatically.
- Ask rows go to the queue with empty `fields` and the `staff` source. The queue's own "merge" button adds nothing for them. The evidence says to use the place merge (keep `keep_id`, hide `hide_id`). A "publish" decision on such a row fails because there are no fields.
- Reason codes used: `mid_confidence`, plus `closure` for an open/closed clash. The planner's own reason is in `evidence.reason`.
- The live twin of a removed or held place is never merged with other copies. It is left alone, not queued.
- A pair already on the review list is never merged automatically or queued again, whatever the decision was, including reject.
- `--limit N` acts on at most N pairs in total, merges first.
- Contact proof counts a phone or website as unique only when exactly the two places in the pair hold it within the area box. Places have no chain `brand` flag, so a chain whose phone appears on only two branches in the box could count as proof. Name and distance rules still apply, and numbered branches stay capped.

What is left or risky:
- All database tests are unrun. The SQL was written against the schema as read: `saves.place_id`, `takes.place_id`, `pitches.place_id`, `bookings.place_id`, `venue_claims.status`, `venue_staff`, `takedown_requests` columns, and the `staff` source row.
- `getPlace` now calls `private.place_credit_ids`. The API needs this migration applied before it ships.
- The admin console may want a "possible duplicate" view that shows the two places in a dedupe ask row and calls `admin_record_merge`. That is outside this part's files.

## Founder said
nothing
