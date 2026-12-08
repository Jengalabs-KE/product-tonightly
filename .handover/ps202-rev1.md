# Hand-over: ps202 rev1 (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/ps202-rev1-a1-53fzag, from origin/oracle/ps202 (f1f6e04f).

## Result

Report: `.review/ps202-r1.md`. Verdict: fix needed. 9 findings: 0 blockers, 4 majors, 4 minors, 1 low.

Majors:
1. A person cannot use the ask row: the bench shows "Untitled" with no second place. Its Merge button closes the item without merging, and the pair is then never planned again.
2. Shown values go stale when the Overture record is hidden: Overture reloads keep writing to the hidden row, so a used place can show open after Overture says it closed.
3. A split after an OSM reload leaves the other venue's OSM values on the kept record for ever, without the OSM credit.
4. Two same-name chain branches up to 150 m apart are merged automatically (probe confirmed).

All six "Look for" points are answered in the report.

## Tests (cloud container, no database)

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- services/ingest: `timeout 900 python3 -m pytest -q tests/test_match.py tests/test_dedupe.py tests/test_dedupe_db.py`: 55 passed, 3 skipped (the 3 `test_dedupe_db.py` database tests; no DATABASE_URL)
- services/ingest: `ruff check tonightly_ingest tests`: All checks passed!
- `pnpm install --frozen-lockfile`: packages installed, exit 1 on `ERR_PNPM_IGNORED_BUILDS` (esbuild and sharp build scripts; container policy)
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build`: Done, Done
- apps/api: `pnpm run typecheck`: pass. `pnpm run lint`: pass.
- Database tests skipped (no Postgres, Supabase or Docker started): `supabase/tests/ps202_one_record_test.sql`, `services/ingest/tests/test_dedupe_db.py`, `apps/api/test/contract/places-credits-merge.test.ts`. They read as sound but cover none of the four majors.

## Founder said

(nothing in this session)
