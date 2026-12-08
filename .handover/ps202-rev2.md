# Hand-over: ps202 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/ps202-rev2-a1-iib1cx (from origin/oracle/ps202 at 9d65c5ad)

## What I did

Reviewed the fix diff `019001a2..9d65c5ad` against round 1's four majors and the six "Look for" points. Report:
`.review/ps202-r2.md`. Report only; no code changed.

Result: 5 findings, 0 blockers, 2 majors, 3 minors. Verdict: fix needed.

- Round 1 major 1 (ask row): fixed.
- Round 1 major 2 (stale shown record): fixed for the named cases; still wrong when the kept place holds several
  merges and one is split (finding 2), and after a staff chain merge (finding 5).
- Round 1 major 3 (merge, reload, split): fixed for one merge; not exact with several merges onto one keeper (finding 2).
- Round 1 major 4 (chain branches merged): still open. An OSM-joined Overture place against a second OSM-only branch
  is not seen as "one source", so two branches up to 150 m apart are still merged (finding 1, probe confirmed).
- New minors: pgTAP section 5 expects `unverified` where `places.status` defaults to `open` (will fail at the gate);
  the closure mark can now flag a live, still-listed kept place; the Overture key is lost after a chain merge then split.
- No later migration (on oracle/ps202 or origin/main) redefines the three replaced admin functions; the copies keep
  roles, grants, audit, `search_path` and locks. Other queue item types behave as before.

## Tests run (cloud container)

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in services/ingest: `timeout 900 python3 -m pytest -q tests/test_match.py tests/test_dedupe.py tests/test_dedupe_db.py tests/test_load.py tests/test_osm.py tests/test_osm_load.py tests/test_refresh.py`: pass, `133 passed, 22 skipped` (skipped: database tests, no DATABASE_URL)
- in services/ingest: `ruff check tonightly_ingest tests`: pass, `All checks passed!`
- `pnpm install --frozen-lockfile`: installed 1192 packages, exit 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), the container's policy
- `pnpm --filter "@tonightly/admin^..." --if-present build`: done
- `pnpm --filter @tonightly/admin lint`: pass (no findings)
- `pnpm --filter @tonightly/admin typecheck`: pass (no errors)
- `pnpm --filter @tonightly/admin test`: pass, `39 passed (39)`
- Skipped (no database or Docker here): `supabase/tests/ps202_one_record_test.sql` and the database tests in
  `test_dedupe_db.py`, `test_load.py`, `test_osm_load.py`, `test_refresh.py`.

## Founder said

(nothing)
