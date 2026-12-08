# Hand-over: pdwpv, review round 2

Status: finished

Model and effort: Opus 5.5, effort high.
Branch: claude/pdwpv-rev2-a1-3ohyii (from origin/oracle/pdwpv at 98ab2da5).
Report: `.review/pdwpv-r2.md`.

## Result

- 7 findings: 0 blockers, 1 major, 5 minors, 1 low. Verdict: fix needed.
- Round-1 blocker (a day not loaded yet was stored as zero): fixed.
- Round-1 major 2 (a full tile counted as searched): fixed as asked. Side effect, the new major: one full tile marks the whole language cut off. In Nairobi, English links would then never be dropped or renamed, and ended events would be fetched forever.
- Round-1 major 3 (a URL opt-out after linking did not stop `run`): fixed for a live source. Two minor gaps remain: nothing is blocked while the source is paused, and an unreadable pattern is skipped without a word.

## Tests run

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok.
- In `services/ingest`, `timeout 900 python3 -m pytest -q tests/test_wikiviews.py tests/test_wikiviews_db.py`: `77 passed, 11 skipped in 0.20s`. The 11 skipped are all the database tests (no `DATABASE_URL`). No database was started.
- In `services/ingest`, `ruff check tonightly_ingest tests`: `All checks passed!`
- pgTAP not run (needs a database).

## Founder said

Nothing.
