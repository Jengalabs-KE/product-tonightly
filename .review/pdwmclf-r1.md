Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] services/ingest/tests/test_commons_db.py:207 The "other source" pick filters `NOT paused` but not `NOT opted_out`. With the new `ORDER BY key`, if the first unpaused source by key is ever opted out, the photo insert hits the source switch (55000) and the test errors instead of skipping. On a fresh database no source is opted out, so this does not fire today. Fix: add `AND NOT opted_out` to the pick.
2. [low] .handover/pdwmclf-build.md:13 The hand-over says the test did not skip "because the migrations give an `overture` source". After the change the pick is `ORDER BY key`, so on a fresh database it is `google` (first unpaused key), not `overture`; the `overture` in the pasted failure came from the old unordered pick. The assertion reads the key from the pick, so the test is right; only the explanation is off. Also "line 124 > 120" means a 124-character line, not line 124. Fix: reword in the next hand-over; no code change.
Tests: pass (not run in this session: no database built from the repo's migrations is reachable here; see "Tests" below. Based on the builder's pasted run, 8 passed, no skips. Lint of the changed file passed here.)
Verdict: minors only

Reviewer: fresh cloud review session, Opus 5.5, effort high. Branch `oracle/pdwmclf` at f44e473c.

## What was reviewed

The part under review is commit c29690d0 (test file) plus the hand-over commits a0776965 and 00382287, merged as f44e473c. `git diff --stat ff4cb64b f44e473c` (pre-build state to branch head) lists only:

- `.handover/pdwmclf-build.md` (+26)
- `services/ingest/tests/test_commons_db.py` (+5 -2)

I also read `commons_load.py` (`PgStore.takedown_place` and its SQL), `commons.py` (`takedown_place`), `commons_match.py` (`commons_venue_pattern`), the test's `rows()` helper, `conftest.py`, and the B08 migrations for `sources`, `place_photos` and the source switch (b08_03, b08_17) on `origin/main`.

## Round 1 earned? (decision 144 (6))

- Definition of done: the build brief is held by the orchestrator, not in the repo, so I could not read its "Done when" lines myself. The builder's self-check quotes four checks from it (tests pass with nothing skipped on a database built from main's migrations; before-and-after output and real cause in the hand-over; no assertion weakened and no product or migration file changed; source still ships paused), each with a test or command. I accept that as earned, and name the gap: I could not see the brief.
- Tests the diff touches: run and pasted. Before: `1 failed, 7 passed`, with the exact failing assertion. After: `8 passed`, `-rs` shows no skips. Lint: one E501 failure, fixed, then `All checks passed!`.
- Self-check and known limits: present.

## Look-for answers

1. **Does the change do what the goal says, and nothing extra?** Yes. Only the test file and the hand-over changed against ff4cb64b. No product code, migration or other test changed. The change fixes the one failing assertion and makes the other-source pick deterministic.

2. **Was the old assertion wrong, or did it hide a product bug?** It was wrong. `rows()` returns every photo on the place, joined to its source key, and only Commons provenance. The test itself inserts a photo from another source, so `([], [])` could never hold. `PgStore.takedown_place` deletes `place_photos WHERE source_id = <Commons source id> AND place_id = <place>` and `place_sources WHERE source = 'wikimedia_commons' AND place_id = <place>`, then records the Commons-only opt-out `wikimedia_commons:<place id>`, all in one transaction. It never touches another source's rows. The builder's pasted failure confirms it: the left side held exactly the other source's photo, and the count line (`photos_removed: 1, provenance_removed: 1`) passed. No product bug.

3. **Is the new assertion strict enough? Does the skip path still make sense? Is the pick stable?** Strict: it names the one remaining row in full (origin, URL, credit, licence and the picked source's key) and expects no Commons provenance. That is stronger than before, because it also proves no Commons photo is left and nothing else is on the place. The later check that the other photo's id still exists is unchanged. Skip path: still fine. It skips only when no other unpaused source exists. A database built from the migrations has several (google, osm, overture, partner, staff, submissions, tilly_finder, user, vendor.apify, venue), so it runs. Pick: `key` is unique, so `ORDER BY key LIMIT 1` is stable. On a fresh database it picks `google`. The assertion reads the key from the pick, so a different first key does not break it. Edge: see finding 1 (opted-out source).

4. **Tests.** Not run in this session. The cloud container has no Docker daemon, so `services/ingest/bin/run.sh` cannot start the test image. A Postgres answers on localhost:5432 but needs a password I do not have, and nothing shows it was built from the repo's migrations. The brief says not to install or start servers, so I stopped there. What I checked instead:
   - `ruff check --no-cache tests/test_commons_db.py` from `services/ingest`: `All checks passed!`. No line over 120 characters.
   - `test_source_is_created_paused_and_a_paused_run_writes_nothing` is unchanged. `ENSURE_SOURCE` still creates the source with `paused = true`, and nothing in the job unpauses it. The builder's pasted run lists it among the 8 passing.
   - Main has moved since the build (builder used b86e9f51; `origin/main` is now 9996a96b). The new migrations since then (wikidata source, TikTok trend counts, collections, plan album) add no `place_photos` trigger. The new `wikidata` source is inserted paused, so the pick does not change.
   The gap: these tests have not been re-run by the reviewer. The pass rests on the builder's output.

5. **Rules (CLAUDE.md).** No secrets: the only connection string is the local Supabase default in the hand-over, the same one `run.sh` already uses. No client data, no personal data (made-up place name, `example.invalid` URL). No hard-coded paths. No `main` change. No mention of the AI vendor in code, comments or commit text (four commits checked, author `jenga-cloud`). The Commons source still ships paused and still honours a venue takedown at once while paused (the test switches it off before the takedown).
