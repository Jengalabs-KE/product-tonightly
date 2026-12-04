# pex25, targeted check c1 (after round 1)

Checked: `git diff d3665583..83652b9c` on `oracle/pex25` (tip `83652b9c`). The fix is commit `dba81aa4` (fix1). Reviewer
ran as opus, high, on a Mac seat; a fresh session that did not write the fix. Report only.

```
Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/tests/pex_city_pack_test.sql The fix lives in SQL (the overlap trigger and the ordered place choice) and has never been run. The pgTAP file is written but not run, and the shared-edge case rests on geography `st_intersects` counting a touching meridian as an intersection (disclosed). Fix: apply the migration and run this file on the server before merge; if `zz-edge` does not raise, add a small buffer to the check.
2. [minor] services/ingest/tonightly_ingest/city.py (`--dry-run`) A dry run never asks the database, so it says a city is fine when its box overlaps a registered city, and only the live run refuses (with one clear line and nothing written). Fix: in the dry run, if `DATABASE_URL` is set, read the registered boxes and warn; or say in the help text that overlap is checked on the live run only.
3. [low] supabase/migrations/20261206130000_pex_25_city_pack.sql:36-52 The migration restates the whole body of `private.place_set_city_area()` from `20261130101200_b08_13_b11_areas.sql` (same body plus `order by c.slug`). Correct today, but a later change to the place trigger must now start from this file, not the areas one. Fix: say so in the areas migration's comment, or in the place-data runbook.
Tests: pass (Python); pgTAP pending (server DB)
Verdict: minors only
```

## Earlier blockers and majors

| # | Round 1 finding | Now | Evidence |
| --- | --- | --- | --- |
| 1 | [major] A draft city's box is registered without checking it against other cities, and the place trigger picks a covering city with `limit 1` and no order, so places in an overlap get either city | Fixed (by reading; database run pending) | New `before insert or update of bbox on public.cities` trigger `private.city_bbox_no_overlap()` (migration lines 5-35): it takes `pg_advisory_xact_lock`, leaves out the same id and the same slug (so a rerun of the same city is not an error), and raises `23P01` naming the other city when `extensions.st_intersects(c.bbox, new.bbox)`. It is `security definer`, `search_path = ''`, revoked from public, anon and authenticated. It covers both doors: `city_pack_register` and a direct insert or update. `private.place_set_city_area()` is restated with `order by c.slug limit 1`; the rest of its body is the same as `b08_13_b11_areas.sql:113-127` (checked line by line), so the area choice is unchanged. The tool catches `psycopg.errors.ExclusionViolation` (SQLSTATE 23P01) around `_register`, prints one `error:` line and exits 2 before the config or any place is written (`test_refused_box_gives_one_error_line_and_writes_nothing`). The pgTAP file covers partial overlap, inside, around, shared edge, direct insert, moving a box, a clear box as a draft, the rerun (`created = false`, same id) and the ordered place choice. |

## Round 1 minors

- 2 [minor] Migration never run, pgTAP missing: half done. `supabase/tests/pex_city_pack_test.sql` is now written (Nairobi untouched is implied by the `zz-*` cities only; the file does not assert Nairobi's row is unchanged, and the `anon`/`authenticated` refusals from round 1's list are not in it). Still pending (server DB). Finding 1 above.
- 3 to 8 [minor] and 9, 10 [low]: not in fix1's scope; still open (shilling threshold, worker image config path, swapped or huge box, writes without an explicit flag, Nairobi byte-for-byte check on the new command, `GENERIC` city words, time-zone name mismatch, vendor-named merge subject).

## Tests (Mac, a scratch venv with only the ingest package's pinned dependencies)

- `python -m pytest -q -p no:cacheprovider` in `services/ingest`: "86 passed, 12 skipped in 0.84s" (the 12 skips are the older database tests)
- `tests/test_city.py` alone: "32 passed in 0.57s"
- `ruff check --no-cache tonightly_ingest tests`: "All checks passed!"
- Not run: `supabase/tests/pex_city_pack_test.sql` and the migration, pending (server DB). No typecheck applies (Python and SQL).
