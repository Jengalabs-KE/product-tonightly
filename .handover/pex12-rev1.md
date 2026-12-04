# Hand-over: pex12, review round 1

Status: finished

Model: opus, effort: high
Branch: `claude/pex12-rev1-a1-1z6pen` (from `oracle/pex12` at a67d42ff)
Started and finished: 2026-12-04 UTC.

## Result

Report: `.review/pex12-r1.md`

```
Round: 1
Findings: 11
Blockers: 0
Majors: 6
Tests: pass
Verdict: fix needed
```

The labelled set passes (0 wrong merges, 28 of 30 true merges), and undo still works. But simple real cases outside the set still merge two different events. Matching against live events is built but not wired into the writer.

## The six majors

1. Two shows of one night with the same title, 2.5 hours apart, merge.
2. A shared ticket link ignores session words and time slots: early and late shows on one ticket page merge.
3. Organiser pages and link-in-bio pages count as sure keys, so different events at one venue merge.
4. Chains merge through a third record: four sessions of one show, two branches through a name-only post, and two dates of a weekly series through a dateless sighting.
5. `match_live_event` is not wired: the live writer still matches by ticket link alone. The brief's file list caused this, not the builder.
6. The proposed wiring reads only live listings. A sighting of a removed or taken-down listing would be published again under a new ID (repo hard rule 1).

Minors: the step that should queue an "ask" does not reach a person; the labelled set is shaped to the code; the queue reason drops the why; one v1 case is now lost (one venue under two place IDs). One low: comment wording.

## Done when

- 0 wrong merges: met on the set, not met beyond it (8 attacks merge wrongly).
- 27 of 30 true merges: met (28).
- Undo still works: met on SQLite; Postgres not run, needs the database.
- Round 1 was earned: tests per case, pasted output, self-check with limits.

## What I did

- Read the diff `82737cad..a67d42ff`, the build hand-over, the writer's event path and the scoring queue reason.
- Ran 14 made-up attacks against `dedupe` and `match_live_event` (scratch script, not committed). The table is in the report.
- Ran the brief's test command. Nothing else.

## Tests run

- `timeout 900 uv run pytest -q tests/test_event_matching.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_writer.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py` from `services/discovery`: pass, `218 passed, 72 skipped`. It printed `event pairs: wrong merges 0 of 30; true merges 28 of 30`. The skips are Postgres variants: not run, needs the database.
- No lint or typecheck (none set up). No GitHub Actions or CI.

## Files changed

- `.review/pex12-r1.md` (new)
- `.handover/pex12-rev1.md` (new)

Nothing else. Report only; nothing was fixed.

## Not checked

- Postgres store and writer tests (needs the database).
- Whether the made-up venue and act names clash with real ones (no web look-up).

## Founder said

Nothing. Nilay did not type in this session.
