Round: 1
Findings: 3 (draft, review in progress)
Blockers: 0
Majors: 2
1. [major] services/discovery/src/discovery/search_trends.py:509 The filter checks norm_name(term), which drops every character with no ASCII form, but the row stores the raw feed title. A title like "Mawingu Rooftop <a name in Cyrillic, Arabic or Chinese script>" normalises to "mawingu rooftop", passes, and the person's name is written to SQLite and Postgres as `term`. Fix: store only the normalised key as the term, or drop a term when normalising removes any letter (compare letter counts of the raw and the normalised text); add a test.
2. [major] services/discovery/src/discovery/search_trends.py:303 On SQLite the job never creates its `discovery_sources` row, so `discovery purge-source --source gtrends:nairobi` on a store where only this job ran updates no row: `purged_sources()` stays empty and the next hourly run fetches and stores again. The purge tests pass only because they call `ensure_sources` first. Fix: call `store.ensure_sources(city, now)` (or insert the one source row) in `source_ref` on SQLite too, or have purge-source refuse an unknown source; add a test that purges without seeding.
3. [minor] services/discovery/src/discovery/search_trends.py:544 The run saves the state file (last good hour) before `db.commit()`. A crash or lost connection between the two marks the hour as read with no rows, and the next run in that hour says "already". Fix: commit first, then save the state.
Tests: not yet run
Verdict: fix needed (draft)
