# Hand-over: pdytb rev1 (review round 1)

Status: finished

Model: opus. Effort: high.
Branch: claude/pdytb-rev1-a1-ypmu83, from origin/oracle/pdytb (608bfc88).

What I did: I reviewed the pdytb diff (YouTube Data API trend counts) against the build goal, DECISIONS #46 and rules 1 and 3. The report is `.review/pdytb-r1.md`. I changed no code.

Result: 11 findings: 0 blockers, 3 majors, 5 minors, 3 lows. Verdict: fix needed.
- Major 1: a takedown through the app's usual path (admin removal, takedown hold, buzz or venue opt-out) leaves YouTube count rows for up to 29 days. Only this job's own `takedown` command deletes them.
- Major 2: venue opt-outs are matched by place id, but the admin console stores the venue name. Events have no opt-out check beyond buzz.
- Major 3: event words such as "Live", "Concert" and "Party" get a person's name past the person-name filter (for example "DJ Kalonje Live").
All three can run only after the verdict flips. Today the `forbidden` verdict blocks every request and write. The verdict itself stands: I checked the quotes logged out.

Tests run on the branch as it is (in services/ingest):
- `timeout 900 python3 -m pytest -q -p no:cacheprovider tests/test_youtube.py tests/test_youtube_db.py`: `59 passed, 8 skipped in 0.29s` (the 8 skipped are the database tests: no DATABASE_URL)
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: pgTAP `supabase/tests/pdytb_youtube_counts_test.sql` (no database allowed).

Files: `.review/pdytb-r1.md` (new), `.handover/pdytb-rev1.md` (new).

## Founder said

(nothing)
