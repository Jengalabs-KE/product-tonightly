# pex10 seed finder: review round 1

Round: 1
Findings: 7
Blockers: 0
Majors: 2

Reviewed: `git diff origin/main...HEAD` on `oracle/pex10-finder-mac` at e51acfc. Each finding says whether it was reproduced (a throwaway script with a fake transport, no network, deleted after) or confirmed by reading.

## Findings

1. [major] `services/discovery/src/discovery/seedprobe.py:54-57` (`GOOGLE_NAME`, `GOOGLE_HOSTS`, `SOCIAL_SHORT_HOSTS`). The refuse list misses real Google and social hosts, so they are fetched. Reproduced.
   - `refused_host()` returns `None` for `calendar.app.google`, `share.google` (any name under the `.google` ending), `forms.gle`, `goo.gle`, `blogger.com`, `ig.me` and `lnkd.in`.
   - Seed `https://forms.gle/abc` → the finder asks `https://forms.gle/robots.txt` and `https://forms.gle/abc`. Expected: no request, `reason_kind: google-host`.
   - Seed `https://v.example/` that answers `302 Location: https://calendar.app.google/abc` → the finder asks `https://calendar.app.google/robots.txt` and `https://calendar.app.google/abc`. Expected: stopped before any request to that host.
   - A feed link on one of these hosts (for example `https://calendar.app.google/x.ics`) would also be written as a proposal row instead of being dropped and counted.
   - Fix: refuse any host that ends in `.google`; add `forms.gle`, `goo.gle`, `blogger.com` to the Google list and `ig.me`, `lnkd.in` to the short-link list. Add them to the `REFUSED` test table and add one redirect test for a `.google` host.

2. [major] `seedprobe.py:204` (`social_handle`), `:441` (`urljoin(final, parsed.base)`), `:148` and `:622` (`_site_url`), `:627` (`probe_sites` has no guard per site). One bad link, one bad address or one unexpected error stops the whole run with a traceback, and no proposal file is written. Reproduced, four ways:
   - A page with `<a href="http://[your-link]">` (an unfilled template link) → `ValueError: 'your-link' does not appear to be an IPv4 or IPv6 address` from `social_handle`, which gets the raw `href`.
   - A page with `<base href="http://[x">` → `ValueError: Invalid IPv6 URL`.
   - JSON-LD `"sameAs": ["http://[x"]` → the same `ValueError`.
   - A list row `B,https://[venue` passes the `https?://\S+$` check in `load_sites` → `ValueError` in `probe_sites`.
   - A transport error that is not a `FetchError` (for example `LookupError: unknown encoding` when a site names a charset Python does not know; `fetch.py` decodes with the site's charset) → the same crash.
   - Why it matters: the report is written only at the end. On a 200-site run (pex62) one odd page loses every result, and the rerun asks every site again, which breaks "each site once".
   - Fix: make `social_handle` and the `<base>` join return nothing on `ValueError`; skip a seed whose address does not parse (`reason_kind: unreachable`, "not a web address"); and wrap the `probe_site` call in `probe_sites` so any other exception turns into a logged skip for that site only. Add a test for each.

3. [minor] `seedprobe.py:374-378` (`robots_state`). A web page in place of robots.txt is only spotted when the content type has `html` and the text has `<html` in the first 2000 characters. Reproduced: `/robots.txt` answers 200 `text/html` with `<!DOCTYPE html><head><title>App</title></head><body>…` (no `<html>` tag, which is valid HTML) → state `read`, no rules, the page is fetched and the site is proposed. The same for an HTML body sent as `text/plain` or with no content type. Fix: treat a 200 answer as unreadable when its start (after any byte-order mark and blank space) begins with `<`, or matches `<!doctype`, `<html`, `<head` or `<body`, whatever the content type.

4. [minor] `seedprobe.py:664` (`load_sites`, CSV branch). A CSV row whose address has no scheme or an upper-case scheme is dropped without a word. Reproduced: rows `C,www.bare.example` and `D,HTTPS://upper.example` are both left out; the text-file branch accepts the bare name. Nothing is counted or logged, so the person running it cannot see that sites were missed. Fix: accept a bare host name in the CSV branch the same way as in the text branch, match the scheme without regard to case, and log or count rows that were left out.

5. [minor] `seedprobe.py:182-183` (`_feed_kind`). A `<link rel="alternate">` whose type is not one of the three known feed types returns `None` at once, with no look at the address. Reproduced: `<link rel="alternate" type="text/xml" href="/feed.rss">` and `type="application/xml" href="/feed/"` → not proposed, though the same address in an `<a>` tag would be. Fix: when the type is unknown, fall through to the path and query checks.

6. [minor] `seedprobe.py:353-367` (`_Watch.robots`) with `:419-424`. When robots.txt redirects to another path (`/robots.txt` → `/static/robots.txt`), or a page redirect names the host in mixed case (`Location: https://WWW.V.example/`), the fetcher reads the rules correctly and fetches the page, and then the finder throws the page away as `robots-unreadable`. Reproduced: both cases ask for the page. No rule is broken (the fetcher did check robots.txt), but the hand-over's line "its page is never asked for" is not true for these two cases, a readable site is lost, and the request is wasted. Fix: record a robots.txt answer under the URL the fetcher asked for at every hop (not only when the path is `/robots.txt`), and compare hosts in lower case; or correct the hand-over line.

7. [minor] `services/discovery/tests/test_seedprobe.py` (whole file). The tests cover refusals, robots.txt and off-by-default well (spy transport, byte-for-byte seed list check, every row `switch: off` and `approved: false`), and none touches the network (the suite's guard is checked at `:237`). Gaps, confirmed by reading: no test for a malformed link or address (finding 2), none for the `.google` ending or the other missed hosts (finding 1), none for a robots.txt page without an `<html>` tag (finding 3), and none that passes `--out` a path inside `ops/sources` (the command writes wherever `--out` points; `cli.py` has no guard). Fix: add those tests with the fixes above; consider refusing an `--out` path under `ops/sources`.

## Checked and found in order

- Every request goes through `PoliteFetcher.get`; the finder adds a wrapper on the transport and removes it after. User-Agent, the 5 s gap (never less on a live run, `cli.py`), Crawl-delay, opt-outs and the block handling are the fetcher's own and are not bypassed. Only GET; no cookies; no login.
- Seeds on the listed refused hosts get no request at all; a redirect to them is stopped before the request; links to them are dropped and counted. Feeds, sitemaps and social pages are never opened.
- Output: one JSON file; every row `switch: "off"`, `approved: false`; `enabled_sources` is empty; no database, no write to `ops/sources` by default (default path is under the git-ignored `var/`).
- No key and no model call: the module imports the standard library and the service's `fetch`, `robots`, `optout` and JSON-LD parser only.
- Fixtures: made-up places on `.example` and `.test` hosts. No real names, phone numbers or emails found (one made-up address `hello@night-owl.example`, one "A Person" placeholder).
- No AI vendor or model name in the diff.
- "Done when": 12 saved sites with every planted feed and markup: met. Unreadable robots.txt skipped: met (see findings 3 and 6 for edge cases). Social hosts refused: met for the listed hosts (see finding 1). No model call: met. One command in `cli.py`: met.

## Tests

Command: `cd services/discovery && PYTHONPATH=src .venv/bin/pytest tests/test_seedprobe.py tests/test_cli.py -q`

Result: 48 passed, 0 failed (41 in `test_seedprobe.py`, 7 in `test_cli.py`). Nothing else was run.

## Verdict

fix needed
