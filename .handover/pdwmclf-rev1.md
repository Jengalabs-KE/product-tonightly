Status: finished
Model and effort: Opus 5.5, high
Kind: review, round 1, of `oracle/pdwmclf` at f44e473c (part under review: commit c29690d0).

What I did:
- Read commit c29690d0 and the build hand-over, then the Commons takedown code (`PgStore.takedown_place`, `commons.takedown_place`) and the B08 schema for sources, place photos and the source switch on `origin/main`.
- Wrote and pushed `.review/pdwmclf-r1.md`: 2 findings (1 minor, 1 low), no blocker, no major. Verdict: minors only.
- The old assertion was wrong, not hiding a bug: the takedown deletes only Commons photos and provenance for the place, and `rows()` returns every source's photos.

Tests:
- `services/ingest/tests/test_commons_db.py` could not run here. No Docker daemon in this cloud session (so `bin/run.sh` cannot run), and no database built from the repo's migrations is reachable. A Postgres answers on localhost:5432 but needs a password, and nothing shows it holds the schema. I did not install or start anything.
- Ran `ruff check --no-cache tests/test_commons_db.py` from `services/ingest`: `All checks passed!`.
- The report's `Tests: pass` rests on the builder's pasted run (8 passed, no skips). The gap is named in the report.

Files changed: `.review/pdwmclf-r1.md`, `.handover/pdwmclf-rev1.md`. Nothing else.

What is left: the two findings go to OPEN-ITEMS.md (minors only end review under decision 144).

## Founder said
nothing
