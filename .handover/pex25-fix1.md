Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added a `before insert or update of bbox` trigger on `public.cities` that refuses (errcode 23P01, names the other city) any box that overlaps or touches another city's box, with an advisory lock.
Made `private.place_set_city_area()` pick the city with `order by c.slug`, so the same point always gets the same city.
A live run the database refuses now prints one error line and exits 2, with no config and no places. Wrote the pgTAP file and the Python tests.
Files changed: supabase/migrations/20261206130000_pex_25_city_pack.sql, supabase/tests/pex_city_pack_test.sql (new), services/ingest/tonightly_ingest/city.py, services/ingest/tests/test_city.py, .handover/pex25-fix1.md
Wiring files touched: supabase/migrations/20261206130000_pex_25_city_pack.sql
Tests run and result:
- `python -m pytest -q -p no:cacheprovider`: pass, "86 passed, 12 skipped in 0.98s"
- `ruff check --no-cache tonightly_ingest tests`: pass, "All checks passed!"
- Typecheck: none, this change is Python and SQL.
DB run pending (server)
Self-check against the brief:
- Partial overlap with Nairobi refused, no row added: pgTAP `zz-partial` (throws_ok 23P01, row count 0). Written, not run.
- Box inside / box containing: pgTAP `zz-inside`, `zz-around`.
- Shared edge: pgTAP `zz-edge` (west 37.10 = Nairobi's east meridian; a meridian is used because latitude edges are curved in geography).
- Changed bbox and direct insert refused: pgTAP `zz-two` update, `zz-direct` insert. A harmless change of the same row passes.
- Clear box is a draft; second call `created = false`, same id: pgTAP `zz-one`. The trigger leaves out the same id and the same slug.
- Deterministic place choice: pgTAP disables the trigger, inserts `zz-b-late` first then `zz-a-early`, and a place in the overlap gets `zz-a-early`.
- Refused live run: `test_refused_box_gives_one_error_line_and_writes_nothing` (passes).
- Migration text checks: `test_migration_refuses_overlap_and_orders_the_place_choice` (passes); the forbidden strings are not in the migration.
- Earlier tests pass and ruff is clean: see above.
Known limits: The SQL and pgTAP are checked by eye only. `st_intersects` on geography counts touching as intersecting; shared-edge behaviour is assumed from that and untested until the server run. Existing rows already in the database that overlap are not re-checked (only new inserts and bbox changes). The ingest tool maps only the Python error 23P01; the city file check itself is not changed (the database is the single place that knows other cities).
What is left or risky: Run `supabase/tests/pex_city_pack_test.sql` and apply the migration on the server. If the shared-edge case does not raise, switch the test or add a small buffer.
Blocked on: n/a

## Founder said
nothing
