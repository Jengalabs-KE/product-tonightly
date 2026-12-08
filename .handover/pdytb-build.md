Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium. Web look-ups by three Sonnet subagents (lookup, low).

What I did: Read YouTube's terms, policies, quota pages and robots.txt (8 Dec 2026). Verdict: `forbidden`.
Built the job `python -m tonightly_ingest.youtube run|takedown|status` with the verdict as a code constant, so `run` makes no request.
Added a migration, 59 unit tests (all pass) and database tests (pytest and pgTAP), written but not run.

Files changed:
- services/ingest/YOUTUBE.md (new)
- services/ingest/tonightly_ingest/youtube.py (new)
- services/ingest/tonightly_ingest/youtube_db.py (new)
- services/ingest/tests/test_youtube.py (new)
- services/ingest/tests/test_youtube_db.py (new)
- supabase/migrations/20261209114000_pdytb_youtube_counts.sql (new)
- supabase/tests/pdytb_youtube_counts_test.sql (new)
- .handover/pdytb-build.md

Wiring files touched: supabase/migrations/20261209114000_pdytb_youtube_counts.sql (new tables ranking.youtube_counts, ranking.youtube_optouts, ranking.youtube_calls; source-switch, purge and opt-out triggers). No other wiring file was touched.

Tests run and result (in services/ingest, Python 3.12.3 venv built with the scratch uv from requirements-dev.txt; the server's python3 has no pip):
- `heavy -- python -m pytest -q -p no:cacheprovider tests/test_youtube.py tests/test_youtube_db.py`: pass
  `59 passed, 8 skipped in 0.51s` (the 8 skipped are the database tests: no DATABASE_URL)
- `ruff check tonightly_ingest tests`: pass
  `All checks passed!`

Database tests owed (server gate):
- `cd services/ingest && DATABASE_URL=<own test db> python -m pytest -q tests/test_youtube_db.py` (8 tests)
- pgTAP: `supabase/tests/pdytb_youtube_counts_test.sql` (rights, the paused, opted-out and purged source refusing writes (55000), one row per item and day, the 30-day check, the expiry delete, an opt-out deleting rows, a purge deleting rows, buzz_observations unchanged). Needs migration 20261209114000 applied.

Waiting on Nilay:
- The terms decision. Apply for YouTube's API Compliance Audit with an analytics use case, or drop the job (YOUTUBE.md, "What would make it allowed").
- The switch: `public.sources` key `youtube_data_api`. It is created paused, and unpausing does nothing while the verdict is `forbidden`.
- The key `YOUTUBE_API_KEY`. YOUTUBE.md lists the steps. Nothing was created.
- Screen credit, and lines in Plansy's terms and privacy policy, if this ever goes live.

Terms and robots verdict: forbidden. Read 8 Dec 2026, logged out. The lines that decide it:
- Developer Policies III.E.4.h: API clients must not "access or use API Data to create new or derived data or metrics."
- Developer Policies guide: "Don't use YouTube's API to offer independently calculated or derived metrics or data that replace or provide new data that isn't available via YouTube's API services."
- Guide, the only allowed metrics: "Acceptable metrics are those that use only YouTube API data and combine them via simple mathematical calculations ... These metrics must not incorporate any other external data sources."
- Guide, not allowed: "Merge or combine YouTube API data with any other data."
- Guide: "If you have not applied for this permission and/or your use case has not been approved, don't create derived metrics and/or store data beyond what is permitted in the developer policies."
- Developer Policies III.E.2.a: "Do not aggregate API Data except that you may only aggregate API Data relating to YouTube channels" of the same content owner.
- Storage, III.E.4.b: "must not store statistics retrieved as Non-Authorized Data for more than 30 days." (The code keeps rows 29 days.)
- Quota: 100 search.list calls a day in their own bucket, plus 10,000 units for other calls. videos.list costs 1 unit. Quotas reset at midnight Pacific time.
- robots.txt: youtube.googleapis.com does not disallow /youtube/v3/. www.googleapis.com/robots.txt returns 404. The API host is allowed by robots.txt. The terms are what forbid this use.
- Not checked word for word: the definitions in Developer Policies section IV, and the end of the errors page.
A count of videos naming one of our venues is a new metric built from our own place list. Feeding it into the trending score (ps208) mixes it with other data. Both need YouTube's approval first. The choice is Nilay's.

Self-check against the brief:
- Terms, quota and robots findings are written with links, dates and a verdict: yes, in YOUTUBE.md. Each page is marked "read", and the parts not read word for word are named.
- No request and no count when the verdict is not `allowed`, the source is paused or opted out, or there is no key: yes. Covered by test_forbidden_verdict_*, test_paused_or_opted_out_*, test_no_key_*, test_dry_run_* and test_main_run_with_shipped_verdict_*, each with a transport that fails on any call.
- The budget is never passed; quota-exceeded, 401 and 403 stop the run; 429 and 5xx back off: yes. Covered by test_budget_*, test_per_run_*, test_units_budget, test_quota_401_403_*, test_429_and_5xx_*, test_retries_run_out_*.
- A video that does not clearly name the item is not counted; removed, held and opted-out items are never searched: yes. Covered by test_title_names_item (15 cases), test_names_that_could_be_people_*, test_pick_* and test_removed_held_opted_out_*.
- No channel, author, title, description or key value reaches a row or a log: yes. Covered by test_no_channel_author_*, test_requests_ask_only_for_counting_fields_*, test_status_never_prints_the_key and test_quota_401_403_* (a 400 that echoes the key).
- Every row has source, method, query and fetched time; a rerun adds no duplicate; expired rows go: row shaping is tested (test_row_shape, test_rerun_same_day_*, test_day_is_the_nairobi_day). The database parts are owed (test_youtube_db.py, pgTAP sections 3 and 5).
- A taken-down item is removed and never read again; a paused source refuses writes; a purge deletes its rows: database tests written and owed (test_youtube_db.py, pgTAP sections 2, 6, 7 and 8).
- The hand-over lists the database tests owed, says `Status: finished` and is committed: yes. This session commits and does not push, as the orchestrator brief says.

Known limits:
- The person-name check uses a fixed list of about 200 common Kenyan and English given names and honorifics (mama, DJ and so on), an event's performers, and "'s" possessives. A surname-only or rare-name venue with no venue word can still be searched.
- Title matching needs the name's distinctive words in order, with only generic words between them. A title that names a venue in another word order, or with a typo, is missed. A short, distinctive name that is also a common word is accepted when an area word appears.
- The place-word list is the city's area names plus "nairobi", "nbi", "nai" and "kenya". Area aliases are not used, because they include generic words such as "town".
- Opt-outs read are ranking.youtube_optouts, ranking.buzz_optouts, and public.source_optouts with scope 'venue' where the pattern is the place id. The meaning of a 'venue' pattern is not defined anywhere I could find; I assumed the place id. Events have no source_optouts check.
- The `takedown` command records the opt-out in this source's own table only. It does not write public.source_optouts or discovery_optouts, because a 'venue' opt-out there would stop other sources too.
- The quota numbers (100 searches a day) come from Google's pages as read on 8 Dec 2026. Google says they are "subject to change".
- The database tests have not been run.

What is left or risky:
- Schedule line for ps212, only if the verdict ever becomes `allowed`: `youtube-counts: daily 06:15 Africa/Nairobi, python -m tonightly_ingest.youtube run --area nairobi --limit 20` (cwd services/ingest, DATABASE_URL and YOUTUBE_API_KEY in the environment). Exit 0 means done or waiting; exit 3 means stopped by the API and should alert. At most four runs a day fit the budget. Today the run is harmless: it deletes expired rows, prints the waiting line and exits 0.
- ps208 (one trending score) must NOT read ranking.youtube_counts while the verdict is `forbidden`. Mixing these counts into a score with other data is exactly what III.E.4.h and the guide forbid. If approval ever comes: read `video_count` and `view_total` for `expires_at > now()` joined to a source with `not paused and not opted_out`, keep it a separate, labelled "From YouTube" signal, and drop items in ranking.youtube_optouts.
- No change is needed elsewhere. cli.py, README.md, requirements and refresh.py are untouched.

## Founder said
nothing
