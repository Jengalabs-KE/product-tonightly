Status: finished
Model and effort I ran as: opus, medium

What I did: Built the Wikimedia Commons photo job (`python -m tonightly_ingest.commons run|takedown|status`): source `wikimedia_commons` created paused, a polite client that checks robots.txt first, pure match rules, a one-transaction loader, and a takedown command. Wrote COMMONS.md with the policy findings. Commons' robots.txt disallows `/w/` (so `/w/api.php`), and the Robot policy says to honour every directive. The job therefore stops at the robots check (exit 3) and the choice is Nilay's.
Files changed: services/ingest/tonightly_ingest/commons.py, commons_fetch.py, commons_match.py, commons_load.py (all new); services/ingest/COMMONS.md (new); services/ingest/tests/test_commons.py, tests/test_commons_db.py, tests/fixtures/commons_robots_allow.txt, tests/fixtures/commons_robots_disallow.txt (new); .handover/pdwmc-build.md
Wiring files touched: none

Tests run and result:
- `cd services/ingest; python3 -m pytest -q tests/test_commons.py tests/test_commons_db.py`: pass. `84 passed, 7 skipped in 0.13s` (the 7 skipped are the database tests: no DATABASE_URL here)
- `cd services/ingest; python3 -m ruff check tonightly_ingest tests`: pass. `All checks passed!`

Database tests owed (server gate): `services/ingest/tests/test_commons_db.py` (7 tests: source created paused and a paused run writes nothing; every photo has source, licence, credit, file-page link, fetched time; a rerun adds no duplicate, a changed licence is updated, a relicensed or deleted file is removed; takedown removes the rows, records the url opt-out and is never re-added; a paused source's photos are not readable as anon; purge_source removes them; a venue opt-out removes the place's photos). Command: `cd services/ingest && DATABASE_URL=<local db> python3 -m pytest -q tests/test_commons_db.py`.

Waiting on Nilay:
- The robots.txt question (verdict below): whether to call the API at all, for example after asking Wikimedia or reading their API usage guidelines. The code builds no way round it.
- D11: the contact detail for the User-Agent (`INGEST_CONTACT`). Without it the job prints that it waits on D11 and exits 0.
- Switching the source on (`update public.sources set paused = false where key = 'wikimedia_commons'`).
- Hotlinking thumbnails: Commons says it is "possible, but not recommended". The job stores the thumbnail URL. `SHOW_THUMBNAIL = False` in commons_match.py stores the file page instead.
- Whether author names may ever be stored. Until then, only CC0, public domain, CC BY 4.0 and CC BY-SA 4.0 are taken. Other licences are counted as `skipped_licence:<name>`.

Terms and robots verdict: forbidden by robots.txt, read 8 Dec 2026.
- https://commons.wikimedia.org/robots.txt, group `User-agent: *`: `Allow: /w/api.php?action=mobileview&`, `Allow: /w/load.php?`, `Allow: /api/rest_v1/?doc`, `Allow: /w/rest.php/site/v1/sitemap`, `Disallow: /w/`, `Disallow: /api/`. Its comment says the only API exception is "for API mobileview to allow dynamic mobile web & app views to load section content".
- https://wikitech.wikimedia.org/wiki/Robot_policy: "Honor every directive in our robots.txt file." Its action-API rule: "keep the concurrency of your requests to 1 at a time, and below 5 requests per second overall."
- https://www.mediawiki.org/wiki/API:Etiquette: requests "in series rather than in parallel"; non-interactive tasks "should use the `maxlag` parameter"; "API requests to Wikimedia wikis must include a meaningful User-Agent header".
- The Terms of Use forbid automated use that is "abusive or disruptive" or "placing an undue burden on an API". Nothing else we read forbids this use. The full findings, with links, are in services/ingest/COMMONS.md.

Self-check against the brief:
- Terms, etiquette, reuse and robots findings are written with links and dates: done, in COMMONS.md. Each claim is marked "read" or "not checked".
- With the source paused, opted out or no INGEST_CONTACT, no request is made and nothing is written: done (test_commons.py uses FailingTransport, and the CLI test makes no database connection). On a first real run the source row itself is created, paused; nothing else is written.
- A disallowing robots.txt, 401, 403 or a block page stops the run; 429 and maxlag back off; the request cap holds: done (test_commons.py).
- Only the four licence kinds pass; others are skipped and counted: done (licence cases).
- A near file that does not name the place, and a people or map file, are not matched; at most 3 a place: done (match cases).
- No author, uploader or contact value reaches any written row or log line: done (a sentinel test). The API is never asked for those fields.
- Every photo has source, licence, credit, file-page link and fetched time; a rerun adds no duplicate; a relicensed or deleted file is removed: done for row shaping and the diff without a database. The database tests are owed.
- A taken-down URL is removed and never re-added; a paused source's photos are not readable: done without a database (re-add refused). The database tests are owed.
- The hand-over lists the database tests owed, says `Status: finished` and is pushed: yes.

Known limits:
- The people filter reads words in titles and categories only (plus Commons' personality-rights flag). It can miss photos with people in them.
- The name rules can miss a file whose title names the place in another language or with a nickname. A place named by one short word needs its whole name in the text.
- A place whose 3 photos include one removed this run gets a replacement only on the next run.
- The venue opt-out matches by place id or exact name (as the vendor import does), not by website.
- Thumbnail width 960 and the API's `iiextmetadatafilter`, `Restrictions` and `NonFree` fields were not checked against the API's help page. If a field is missing, the job only skips more files, never fewer.
- The thumbnail URL is computed from the file name (MediaWiki's md5 path, tested on the documented Example.jpg), not read from the API.

What is left or risky:
- ps212 schedule line (once Nilay switches the source on and settles robots and D11): `python -m tonightly_ingest.commons run --area nairobi` weekly, one run at a time. Exit 0 = done or switched off; 3 = robots or terms stop (alert Nilay); 4 = blocked or busy (alert, retry next week). Needs `DATABASE_URL` and `INGEST_CONTACT` in the job's environment.
- ps201 could add a `commons` line to cli.py or README.md. That is not needed: the job has its own entry point.
- Place page (ps204): for `origin = 'link_only'` photos from `wikimedia_commons`, show `outside_url` as the image, with `credit`, the licence name linked to `place_sources.raw_facts.licence_url`, and a link to the file page (`raw_facts.file_page`, or the end of `attribution`). The API must join `place_photos` to `place_sources` by place and the file page. A `place_photos` column for the outside page id would make that join simpler (a migration, ps204's call). No crop or edit without saying so.
- This session could not run the database tests (no database). They may need small fixes at the server gate.

## Founder said
nothing
