Status: finished
Model and effort I ran as: sonnet, medium
What I did: One phone separator set (spaces, dashes, dots, brackets, slashes) in privacy.py and queue.ts with the same cases in both test files. Luma hosts are held on every path (held_hosts, link check, re-check) and refused in other sources; only the luma feed is read, and only with a full permission. Coverage counts public.events on Postgres; drafts store no number and keep a personal-pay flag in `payload`.

Files changed:
- services/discovery/src/discovery/privacy.py, config.py, sites.py, freshness.py, event_coverage.py
- services/discovery/src/discovery/pipeline.py, cli.py (wiring)
- services/discovery/tests/test_ps206_event_sources.py, test_b26lite.py, test_cli.py, test_review_regressions.py, test_seedapply.py, test_store_freshness_takedown.py
- apps/api/src/modules/submissions/queue.ts, routes.ts, README.md
- apps/api/test/submissions/personal-pay.test.ts, submissions.test.ts
- .handover/ps206-fix1.md

Wiring files touched: services/discovery/src/discovery/pipeline.py (PageLinkChecker skips Luma links), services/discovery/src/discovery/cli.py (events-coverage reads public.events on Postgres)

Tests run and result:
- `uv run pytest tests/test_ps206_event_sources.py tests/test_clean_and_score.py tests/test_adapters.py tests/test_b26lite.py tests/test_cheap.py tests/test_plb26b_parsers.py tests/test_store_freshness_takedown.py tests/test_cli.py tests/test_basics.py tests/test_review_regressions.py`: pass, `282 passed, 32 skipped`. The whole discovery `tests` folder also passes (Postgres cases skip).
- `pnpm install --frozen-lockfile` and geo / huddle-engine build: ran, ok.
- apps/api `pnpm run typecheck` and `pnpm run lint`: pass (no output errors).
- `TEST_DB_REUSE=1 pnpm exec vitest run test/submissions/personal-pay.test.ts`: pass, `Tests 45 passed (45)`.

Database tests owed (server gate):
- apps/api/test/submissions/submissions.test.ts: "keeps no phone number in the stored row, at create or at confirm, and still queues the request to pay a person" (reads back event_submissions and place_submissions, and the queue reason code).
- services/discovery/tests/test_ps206_event_sources.py::test_coverage_sql_runs_on_postgres (needs DISCOVERY_TEST_DATABASE_URL; runs the public.events coverage SQL). A fuller case with a published form submission and a removed listing as real rows is also owed: the pure counting (`count_rows`) is tested here, the SQL join (events, places, areas, event_sources, sources) is not.

Self-check against the brief:
- Dotted, bracketed, slashed numbers scrubbed, counted as pay-a-person, dropped from ticket links on both sides: cases added to PERSONAL and the link lists in test_ps206_event_sources.py and personal-pay.test.ts; both pass. Dates and prices ("07/12/2026", "01.12.2026 07.30", "KES 1.500 - 2.500") are still left alone (new keep cases).
- Luma off: neither the link check nor the re-check requests lu.ma, luma.com or api.lu.ma: tests `test_the_link_check_never_opens_a_luma_page` and `test_the_recheck_never_opens_a_luma_page...` (recording transport, log is empty; the event leaves the due list).
- ical, rss, jsonld entries on Luma refused: `test_an_ical_rss_or_jsonld_entry_on_luma_is_refused`.
- With a full permission the luma feed is still read: `test_with_a_full_permission_the_luma_feed_is_still_read...` and the existing luma adapter case.
- Coverage on Postgres counts a published form submission and not a removed listing: `test_coverage_counts_a_published_form_submission_and_not_a_removed_listing` (pure part passes); SQL part owed.
- No number in payload or extracted at create or confirm, flag survives: `cleanDraftForStorage` / `cleanConfirmedFields` tested in personal-pay.test.ts; read-back owed.

Known limits:
- fetch.py is outside this part's files, so there is no fetcher-level exemption for the Luma feed. Instead `held_hosts()` holds Luma's hosts unless the luma source is on with a full permission, and the link check and re-check skip any Luma link in every case (pipeline.PageLinkChecker, freshness._url_held). Luma pages are never read; the link shows.
- Because Luma pages are no longer link-checked, events whose only ticket page is on Luma score lower and go to a person instead of auto-publishing (the fixture "Amapiano Rooftop Party" now queues). I changed the tests that assumed it published (test_cli, test_store_freshness_takedown, test_review_regressions, test_b26lite recheck loop).
- For a place, `payload.fields` keeps the `phone`, `website` and `instagram` fields as typed (the venue's own business line); every other text field has numbers removed.
- The dotted separator can match a date plus a time with dots ("01.12.2026 07.30" does not, tested), but unusual layouts of eight or more digits with dots between them would be scrubbed. This is the same as the API side already was.

What is left or risky:
- `services/discovery/config/seeds/nairobi-jsonld-proposed.txt` still lists `https://luma.com/nairobi`, a Luma page. It is not read today (the live seed list is the other file), but a regenerated list drops it now that Luma is held. test_seedapply.py was loosened to allow that one difference. Regenerate the file (outside this part's files).
- `services/discovery/src/discovery/seedapply.py` and `schedule.py` were not touched; they pick up the new `held_hosts()` as they are.

Founder said
nothing
