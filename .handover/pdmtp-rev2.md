# Hand-over: pdmtp rev2 (review round 2)

Status: finished
Model: opus. Effort: high.
Branch: claude/pdmtp-rev2-a1-l490mc

What I did: reviewed the fix diff `e10b1958..c3c896e6` on `oracle/pdmtp` against the three round 1 majors.
Report: `.review/pdmtp-r2.md`. Findings 4: 0 blockers, 1 major, 3 minors. Tests: pass. Verdict: fix needed.

Round 1 majors:
- Major 1 (Meetup open to every source): fixed (probe A).
- Major 2 (purge before the first run): fixed (probe B: 0 requests, nothing stored).
- Major 3 (organiser and group takedowns): group URL fixed. Organiser works on SQLite but not on Postgres.

New major: `job.py:173` runs `payload like ?` on `discovery_items.payload`, which is `jsonb` on Postgres. Postgres has
no such operator, so the organiser takedown path errors on the real store. Fix: let `store.takedown(url=)` match in
Python, or cast `payload::text`.

Tests run (each under `timeout 900`): meetup `uv run pytest` 69 passed; the listed discovery tests 195 passed,
58 skipped; `run --dry-run` stopped with 0 requests. Probes were offline only, with a fake transport and SQLite.
No request was sent to meetup.com or any other site.

Owed to the server gate (Postgres): the organiser path (finding 1), purge before the first run, group URL takedown,
and discovery's existing takedown tests.

## Founder said

(nothing)
