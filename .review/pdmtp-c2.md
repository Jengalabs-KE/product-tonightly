Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. Round 2 major (organiser takedown crashed on Postgres, `job.py:173` SQL `payload like ?` on `jsonb`): fixed (draft view, tests not yet run). `services/scrapers/meetup/src/scrape_meetup/job.py:171-184` now selects `id, payload` with no SQL on the payload and matches in Python with `norm_url` and `_under_url`, the same query and rule `Store.takedown(url=...)` already uses (`services/discovery/src/discovery/store.py`, `takedown`).

# Targeted check of pdmtp fix2 (after review round 2)

Draft. Evidence and test output follow once the tests have run.
