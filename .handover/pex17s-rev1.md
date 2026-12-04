# Hand-over: pex17s, review round 1

Status: finished

Model: opus, effort: high
Branch: `claude/pex17s-rev1-a1-twxj3x` (from `oracle/pex17s` at bb8e7b6c)
Started and finished: 2026-12-04 UTC.

## Result

Report: `.review/pex17s-r1.md`

```
Round: 1
Findings: 11
Blockers: 0
Majors: 5
Tests: pass
Verdict: fix needed
```

The check itself is solid: every rule has a planted test, and all 12 rule-breaking mutants I tried were caught. It passes on this branch and on current `origin/main` with the same five known gaps, and all five gaps are real. The goal is half met.

## The five majors

1. Yield and last success are not in the night report, and the `source_mismatch` alert is never raised: `schedule.py` does not call the new functions (it was outside the part's files). Needs a follow-up part or an explicit move into pbp20.
2. "Last success" counts a night where every fetch was blocked (403, robots.txt, adapter failed) as a success, because such runs finish with no `failed:` reason.
3. The check's risk scale is not the writer's (`medium` 3 against the writer's 2, `high` 4 against 3), and the rows the writer makes from the config are never compared with the list. Switching on Ticketsasa would write a tier-2 row against list tier 3, and the check passes.
4. A list row switched on that no config source and no seed stands for passes (probe: `fsq-os` on → pass).
5. The database test of the history queries cannot fail on a wrong filter (it only checks an empty city).

Six minors: known gaps pinned by id only, a seed parser that fails open, a second city, crashes on naive time and on a stored report, the module docstring, repeated config ids.

## What I did

- Read the diff `b93662a6..bb8e7b6c`, the build hand-over, and the code it touches (`schedule.py`, `writer.py`, the migrations that seed `sources`, the city config, `sources.csv`).
- Ran the four test commands of the brief (output pasted in the report).
- Probed in scratch copies only: the check against a read-only worktree of `origin/main` (09eab08); 11 planted cases; 12 mutants of the check's rules; 3 probes of `monitor.source_health`.
- Installed the discovery package's three pinned runtime packages with pip in this container to run its tests (`PYTHONPATH=src`).

## Tests run

- `python3 -m unittest discover -s ops/tools/tests`: pass, 161 tests OK.
- `python3 ops/tools/opscheck.py source-health`: pass, 0 problems, 5 known gaps.
- `python3 ops/tools/opscheck.py validate`: pass, 10 files, 0 problems.
- `pytest tests/test_source_health.py tests/test_schedule.py tests/test_basics.py -q -rs`: 33 passed, 10 skipped.
- DB tests not run: no `DISCOVERY_TEST_DATABASE_URL`. A skip is not a pass.
- No CI, no workflow runs.

## Files changed

- `.review/pex17s-r1.md` (new)
- `.handover/pex17s-rev1.md` (new)

Report only; nothing fixed.

## Founder said

Nothing. Nilay did not type in this session.
