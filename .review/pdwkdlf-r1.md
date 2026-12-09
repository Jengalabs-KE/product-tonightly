Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

# Review: pdwkdlf, round 1

Reviewer: a fresh review session (Opus 5.5, effort high). It did not write this code.
Reviewed: `git diff -M 3edaa947..oracle/pdwkdlf` (tip e0172fda), and how it lands on `origin/main` (0d9fafc6).

## Round 1 earned (decision 144 (6))
- The brief has a definition of done with a test for each point: yes.
- The builder ran the tests the diff touches and pasted the output in `.handover/pdwkdlf-build.md`: yes.
- The builder's self-check against the brief is there, with its known limit (database test owed on the
  server): yes.

## What the change does
It does the goal and nothing more:
- `services/agents/src/guardrails/cost-map.ts:187`: `wikidata.py` is listed in `PYTHON_NETWORK_FILES`.
  The reason is true: Wikidata's data is CC0, there is no fee, and the source ships paused.
- The migration is renamed to `20261209112100_pdwkd_wikidata_source.sql`. `git diff -M` shows a pure
  rename (100% similar, 0 lines changed). The old file is gone.
- The three references to the old name follow (ingest README, `test_wikidata.py`, a comment in
  `wikidata.py`). No fetch code changed.

## Checks against this task
- Old name: `git grep 'pdwkd_wikidata\|2026120911200'` over the whole tree finds only the new name
  (outside the build hand-over). No seed, doc, test or script depends on the old name.
- Stamp: `origin/main` has no migration stamped 20261209112100. The merged tree has no duplicate stamp.
- Order on main: 20261209110000 data quality, 20261209112000 music charts, **20261209112100 Wikidata**,
  20261212090000 text hold. None of main's new migrations (20261208170000, 20261209110000,
  20261209112000, 20261212090000) touches `private.recompute_place_fields`, `sources.fills_gaps_only` or
  the `wikidata` source row. The data-quality view reads `public.sources` but not the new column. The
  Wikidata SQL needs nothing from the old order. The order is safe.
- Merge: `git merge-tree --write-tree origin/main oracle/pdwkdlf` gives a clean tree (no conflict in
  `cost-map.ts` or anywhere else). Nothing was merged or pushed.
- Paused: the SQL is unchanged. It inserts the row with `paused = true`, and its `on conflict` branch
  only sets `fills_gaps_only`, so it never unpauses. No test or change makes a live Wikidata request.
  The unit tests use saved replies (36 tests in 0.3 s).
- Rules: no secrets, personal data or hard-coded paths. No `main` change. The builder's commits carry no
  AI vendor name, and are authored as Jenga Labs.

## Tests run (branch as it is, targeted only)
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass, 54/54, including
  "matches the Python code on main".
- The same cost-map test on a local merge of `origin/main` and `oracle/pdwkdlf` (a throw-away worktree,
  never pushed): pass, 54/54. Main's own cost-map and discovery changes do not break it.
- `pnpm --filter @tonightly/agents typecheck`: pass (no errors).
- `pnpm --filter @tonightly/agents lint`: pass (no errors).
- In `services/ingest`, throw-away virtual environment outside the repo with `requirements-dev.txt`:
  `python3 -m pytest -q tests/test_wikidata.py`: pass, 36 passed. (The builder ran only
  `-k the_migration_ships`; this run covers the whole file.)
- `bash services/ingest/bin/run.sh --pytest tests/test_wikidata_db.py`: **not run**. This session has
  the Docker client but no daemon (`/var/run/docker.sock` missing), so no local database could start.
  Not worked around. It is **owed on the server** before merge. The SQL is byte-identical to the file
  that passed there on `oracle/pdwkd`, so the risk is low.

## Notes (not findings)
- A local database that applied `oracle/pdwkd`'s old `20261209112000` file has that version recorded,
  so it would treat main's music-charts migration as applied. Reset such a database
  (`pnpm db:reset`) after this lands. This is the clash being fixed, not a fault of the fix; the
  Wikidata SQL is safe to run twice.
- The orchestrator's merge commit (e0172fda) names the session branch `claude/pdwkdlf-build-...`. That
  is the orchestrator's usual merge message (already on main many times), not the build's work, so it
  is not scored here. It sits against decision 146's spirit; Nilay may want the merge message changed.
