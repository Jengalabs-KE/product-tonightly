# Review: pdmtp (Meetup event job), round 2

Draft, in progress. Reviewed the fix diff `git diff e10b1958 c3c896e6` on `oracle/pdmtp`. Fresh reviewer; report
only, nothing fixed.

Round: 2
Findings: 1
Blockers: 0
Majors: 1
1. [major] services/scrapers/meetup/src/scrape_meetup/job.py:173 `_hide_blocked` runs `payload like ?` on
   `discovery_items`. On Postgres `payload` is `jsonb` (supabase/migrations/20261130101100_b08_12_b02_discovery.sql:42),
   and `jsonb like text` has no operator, so the organiser fix of major 3 errors on the real store. Probe pending.
Tests: pass
Verdict: fix needed
