# Hand-over: pdytb rev2 (review round 2)

Status: finished
Model: opus. Effort: high.
Branch: claude/pdytb-rev2-a1-4wbu71 (from origin/oracle/pdytb at 31154ad4).
Report: `.review/pdytb-r2.md`.

## Result

Round 2: 8 findings. 0 blockers, 2 majors, 4 minors, 2 lows. Tests: pass. Verdict: fix needed.

- Round 1 major 1 (takedown paths): fixed for the item itself. Still open when an event's venue (its place) is removed or held (finding 2b).
- Round 1 major 2 (venue opt-outs): fixed for places and for events with a place row. Still open for events with only `venue_text` (finding 2a).
- Round 1 major 3 (person names): partly fixed. "<person> Live at <venue>" titles, and even "DJ <name> Live at Kiza Lounge", are still searched with the person's name in the query (finding 1).
- The owed database tests (pytest and pgTAP) fail at setup as written: events break `events_has_venue`, and turning off the `user` triggers on `takedown_requests` also turns off its `due_at` trigger (finding 3).

## Checks run

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok.
- In `services/ingest`: `timeout 900 python3 -m pytest -q -p no:cacheprovider tests/test_youtube.py tests/test_youtube_db.py` gave `68 passed, 10 skipped in 0.35s`. The 10 skipped are the database tests: no `DATABASE_URL`.
- In `services/ingest`: `ruff check tonightly_ingest tests` gave `All checks passed!`.
- Not run: the 10 database pytest cases and pgTAP `supabase/tests/pdytb_youtube_counts_test.sql`. No database here, as the brief says.

No code changed. No API call, no database, no deploy.

## Founder said

(nothing)
