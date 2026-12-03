# pex10 finder (seed finder)

Status: finished

Branch: `oracle/pex10-finder-mac` (from `origin/main` at 761daea). Not merged. Mac build, 3 Dec 2026.

## What it does

`discovery seed-probe` looks at each known website once and writes a proposal file. It enables nothing.

- **Input:** a path you give it. `--sites-file` reads a CSV with a `site_url`, `website`, `url` or `url_or_handle` column (the pex04 list `ops/sources/event-feeds.csv` reads as it is; all 68 rows parse), or a text file with one address per line. `--site` adds one address. No file is read from a fixed place, so it does not need the pex04 list on `main`.
- **Per site:** `/robots.txt` and the one page, once each, through the service's polite fetcher (`fetch.PoliteFetcher`: robots.txt obeyed, 5 s per host and never less on a live run, no login, a bot check stops the host). Two venues on one host share one robots.txt read.
- **Finds:** iCal, webcal, RSS and Atom links (`<link rel=alternate>`, typed anchors, `.ics`/`.rss`/`/feed` paths, `?ical=1`, `?format=ical`); schema.org Event blocks (JSON-LD and microdata, all `*Event` types and `Festival`); event sitemaps named in robots.txt or linked from the page (not fetched); business social handles as text only.
- **Refuses, before any request:** social hosts (Instagram, Facebook, fb.me, fb.com, TikTok, X, Twitter, t.co, Threads and more) and Google (every `google.<country>` name, goo.gl, g.co, g.page, sites.google.com, googleusercontent, YouTube, Blogspot, FeedBurner). This holds for a seed, for a redirect target and for a link on a page. A feed, sitemap or event link on a refused host is dropped and counted (`refused_links`); it is never written to the proposal.
- **Skips and logs:** a host whose robots.txt cannot be read (network error, 401/403/429/5xx, a web page in its place, a redirect chain that ends unreadable). Its page is never asked for and nothing from it is proposed. Also skipped: robots.txt says no, opted out, bot check, not a web page.
- **Output:** one JSON file (default `services/discovery/var/seed-proposals.json`, git-ignored). `rows` holds one row per proposed source in the columns of `event-feeds.csv` plus `approved`; every row has `switch: "off"` and `approved: false`. `sites` holds the detail per site (feeds, event blocks, sitemaps, handles, robots state, skip reason). `enabled_sources` is always empty.
- No model call, no key, no database. The module imports only the standard library and the service's `fetch`, `robots`, `optout` and JSON-LD parser (a test checks this).

## Files changed

- `services/discovery/src/discovery/seedprobe.py` (new)
- `services/discovery/src/discovery/cli.py` (one command: `seed-probe`)
- `services/discovery/tests/test_seedprobe.py` (new), `services/discovery/tests/test_cli.py` (3 tests added)
- `services/discovery/tests/fixtures/seedprobe/` (new: 20 saved pages, `web/index.json`, `expected.json`, `seed-list.csv`; made-up places on `.example` hosts)
- `services/discovery/README.md` (one row in the command table)
- `.handover/pex10-finder.md`

`fetch.py` is not changed. `ops/sources`, migrations and other services are not touched.

## Tests

Run from `services/discovery` (virtualenv inside the worktree, Python 3.13, with pytest, tzdata and trafilatura 2.4.0 only):

```
PYTHONPATH=src .venv/bin/pytest tests/test_seedprobe.py tests/test_cli.py
```

Result after fix round 1: **74 passed, 0 failed** (66 in `test_seedprobe.py`, 8 in `test_cli.py`). Before the fix round: 48 passed. Offline: the suite's network guard is on, pages come from fixtures.

Not run: the full suite, database tests, Docker, any live probe, CI. Lint and type check: the service has no ruff or mypy set up, and neither is installed; both files compile (`py_compile`).

## Self-check against the row's "Done when"

| Row says | Result |
| --- | --- |
| On 12 saved sites it finds every planted feed and markup | Yes: `test_finder_lists_every_planted_seed_on_12_saved_home_pages` checks feeds, events, sitemaps and handles on 12 sites against `expected.json` |
| A host with unreadable robots.txt is skipped | Yes: 500, 403, a web page in its place, a network error and a redirect to a host with a 503 robots.txt; the page is never asked for |
| Social hosts are refused | Yes: as seeds (no request at all), as redirect targets and as links; Google hosts the same way |
| No model call | Yes: import check plus a run with an empty environment |
| Writes a proposal file; never enables a source | Yes: one file; every row `switch: off`, `approved: false`; the seed list is unchanged byte for byte |
| One command in `cli.py` | Yes: `seed-probe` |

## Known limits

- It reads the one page given for each site. A feed that is only linked from an inner "events" page is not found; no second page is read by design.
- Microdata events are counted by type only (no name or date). JSON-LD events carry name, date and link.
- A sitemap is proposed only when its address looks like an events sitemap (`event`, `calendar`, `whats-on`, `agenda`, `gigs`, `shows`). A plain `sitemap.xml` is not proposed, and no sitemap is opened.
- Feeds are not opened, so a proposed RSS feed may be site news with no events. The approver, or pex11, must check.
- Many venues publish their calendar as a public Google Calendar file, and some feeds sit on FeedBurner. These are dropped under the never-Google rule and only counted. If Nilay wants them, that is a decision, not a code fix.
- The finder puts its refuse list and its robots.txt memory on the fetcher's transport for the length of a run and takes it off after. `fetch.py` itself still does not refuse Google hosts for other callers.
- The proposal is JSON. pex11 (`seedapply.py`) has to read `rows` where `approved` is true; how a person marks a row approved is pex11's to settle.
- Never run against the live web. The first live run belongs on the server (pex11 or pex62).
- Leftover work from the stopped run in `~/Work/scratch/2026-12-03-mac-api-lane/wt/pex10-build-mac` is untouched and can be removed.

## Fix round 1

Answers `.review/pex10-r1.md` (2 majors, 5 minors). All seven are fixed. Tests now: **74 passed, 0 failed** (66 in `test_seedprobe.py`, 8 in `test_cli.py`), same command as above with `-q`.

| Finding | What changed | Test |
| --- | --- | --- |
| 1 (major) refuse-list gaps | Rule by name ending: any host under `.google`, `.gle`, `.goog` or `.youtube` is refused (covers `calendar.app.google`, `share.google`, `forms.gle`, `goo.gle`). Added `blogger.com`, every `blogspot.<country>` name, `ig.me`, `lnkd.in`. LinkedIn was already refused by the fetcher's own list; now tested. Holds for a seed, a redirect target and a link | `test_refused_hosts_are_named`, `test_look_alike_hosts_are_not_refused`, `test_a_redirect_to_a_dot_google_or_short_link_host_is_stopped_before_any_request`, `test_feed_links_on_the_newly_refused_hosts_are_dropped_and_counted` |
| 2 (major) one bad link or error stops the run | A malformed link, `<base>` or `sameAs` is ignored and the rest of the page is still read. A seed address that does not parse is skipped (`unreachable`, "not a web address"). Any other error on a site (also one that is not a fetch error) becomes a skipped result with `reason_kind: error` and the reason; the run goes on, the fetcher is left as it was, and the proposal file is written. New count `errors` | `test_a_malformed_link_on_a_page_does_not_stop_the_site_or_the_run` (3 cases), `test_a_bad_seed_address_is_skipped_and_the_run_goes_on`, `test_an_unexpected_transport_error_skips_that_site_only` (robots.txt and page) |
| 3 (minor) web page in place of robots.txt | A 200 answer whose text starts with `<` (after a byte-order mark and blank space) is unreadable, whatever content type it claims | `test_a_web_page_in_place_of_robots_txt_is_unreadable_whatever_it_claims_to_be` (4 cases), `test_a_plain_robots_txt_with_a_comment_or_a_byte_order_mark_is_read` |
| 4 (minor) CSV rows dropped silently | A bare name gets `https://` in both kinds of file; the scheme may be in capitals. A row whose address column holds something that is not a web address is left out, logged, and listed by the command ("Left out of the list") | `test_csv_rows_with_a_bare_or_upper_case_address_are_read_and_the_rest_are_reported`, `test_seed_probe_cli_never_writes_inside_the_source_lists_and_reports_rows_left_out` |
| 5 (minor) `text/xml` alternate links | An alternate link with no type or a general XML type is judged by its address, like an anchor. Other typed alternates (a translation, JSON) are still not feeds | `test_an_alternate_link_with_a_general_xml_type_is_a_feed_when_its_address_says_so` |
| 6 (minor) robots.txt redirect to another path, host in capitals | The robots.txt answer is remembered at every hop of a redirect, and hosts are compared in lower case. Both cases are now read and proposed. The line in "Known limits" is removed | `test_robots_txt_that_redirects_to_another_path_is_read_and_the_site_is_kept`, `test_a_redirect_that_spells_the_host_in_capitals_is_still_one_host`, `test_a_robots_txt_redirect_that_ends_at_a_web_page_is_unreadable_and_the_page_is_not_asked_for` |
| 7 (minor) test gaps | Tests added for findings 1, 2 and 3 as above. The command now refuses an `--out` path inside `ops/sources` (exit 2, nothing written) | `test_seed_probe_cli_never_writes_inside_the_source_lists_and_reports_rows_left_out` |

Changed behaviour to know about: a site that cannot be reached because of an error that is not a fetch error is now `reason_kind: error` (it used to raise). The real pex04 list still reads in full: 68 rows, none left out.

Not fixed: nothing. `.review/pex10-r1.md` is not edited.
