Round: 1
Findings: 14
Blockers: 0
Majors: 4
1. [major] services/venue-crawl/src/venue_crawl/load.py:188 Hours from every page kind compete as equal `venue_site` values (same licence class, same confidence 0.7), so the newest write wins. A menu page whose JSON-LD names only some days replaces the full week from the hours page. The shipped fixture shows it: the Jiko menu page gives hours for 2 days, the hours page for 7; in a later week only the menu page changes (the hours page is "unchanged" and not loaded), its 2-day hours become the newest value and `places.hours` shows the venue shut 5 days a week. Fix: take hours only from `hours` pages (or from the page with the most days), and never write a venue_site hours value that covers fewer days than the current venue_site value without a person's review.
2. [major] services/venue-crawl/src/venue_crawl/facts.py:143 `hours_from_line` gives every day on a line every time range on that line, and ignores "closed". Probed on this branch: "Mon-Thu 10am-10pm, Fri-Sat 10am-2am, Sun closed" -> all 7 days get both ranges (Sunday shown open); "Mo-Fr 09:00-17:00, Sa 10:00-14:00" -> Mon-Sat get both ranges; "We're open 8am - 10pm every day" -> Wednesday only ("We" read as a day); "Lunch 11 - 3pm Mon-Fri" -> 23:00-15:00; "Open Mon-Sun. Call 0722-123456" -> 07:22-12:34 every day. These are common ways venues write hours, and every line on an `hours` page is read this way. Fix: pair each day group with the time range that follows it; a day group followed by "closed" gets no hours; take two-letter day words (mo, tu, we...) only in schema.org `openingHours` strings; read "11 - 3pm" only when the result is a sane range, else leave the line out; never read a time out of a digit run longer than 4; leave out any line that does not parse cleanly, and add these lines to `test_facts.py`.
3. [major] services/venue-crawl/src/venue_crawl/cli.py:41 The job's opt-out list is only `data/optout.json`, a git-ignored local file. The admin console's takedown (`private.admin_add_optout`, b21_01) writes `source_optouts` and `discovery_optouts` in the database, and this job never reads them, so a host opted out there is still fetched and loaded. `venue-crawl takedown --host` writes only the local file and leaves the site `cleared = "yes"` in `config/sites.toml`, so a run from another checkout, worktree, `--data` folder or a rebuilt server fetches the host again and re-writes the data the takedown removed. "An opted-out host is never fetched again" can be got round in normal use. Fix: load domain and URL opt-outs from `discovery_optouts` (and `source_optouts`) into the fetcher's `OptOutList` before every run, have `takedown --host` record the opt-out in the database (for example through `private.admin_add_optout`), and refuse a live run when the database opt-outs cannot be read.
4. [major] services/venue-crawl/src/venue_crawl/fetching.py:96 The page hash is stored before the load, and `job.py:97-119` keeps it whatever the load says. After `no_match` (the place has no website yet), `review` (several places match), `empty` or `venue_menu_kept`, the page is "unchanged" from then on and never loaded again until its HTML changes; the report shows only "unchanged". So a place whose website is added later, or a chain a person resolves in review, never gets the page's facts. `takedown --all` also leaves `page-memory.json` in place, so after the source is turned back on nothing is reloaded. Fix: keep the new hash only when the outcome is `written` or `unchanged`; pop it for every other outcome; clear the page memory in `takedown --all`.
5. [minor] services/venue-crawl/src/venue_crawl/facts.py:268 `priceRange` "$$$$$" (a "$" before 4 "$") passes the regex and gives price band 5. `places.price_band` allows 1 to 4, so `recompute_place_fields` raises, `job.py:118` re-raises, page memory is not saved, and the same page stops the whole run every week. Fix: fullmatch exactly 1 to 4 "$" and leave anything else out.
6. [minor] services/venue-crawl/src/venue_crawl/facts.py:91 A schema.org `priceCurrency` is kept as any three letters, so the common Kenyan "KSH" or "Ksh" is stored as currency "KSH", which is not ISO 4217. Fix: map it through `CURRENCIES` and keep only known ISO codes; leave the item out otherwise.
7. [minor] services/venue-crawl/src/venue_crawl/facts.py:63 A price of 0 ("KES 0", schema `price: 0`, often a "price on request" placeholder) is kept as a real price. Fix: leave out a zero price and count it in `left_out`.
8. [minor] services/venue-crawl/src/venue_crawl/facts.py:294 Every Markdown heading on a menu page becomes the section of the rows after it, with only contact details filtered. Probed: "# Meet chef Jane Wanjiru" then a priced row stores section "Meet chef Jane Wanjiru", a staff name. Fix: take a section only from a heading directly before a table (or a schema.org `MenuSection`), and drop headings with words such as chef, manager, owner, by, meet.
9. [minor] services/venue-crawl/src/venue_crawl/load.py:104 The `place_sources` upsert keeps the old `place_id` on conflict. If a page URL later matches a different place, its values and menus go to the new place while the provenance row stays on the old one, and `takedown_host` (which finds places through `place_sources`) misses the new place. Fix: update `place_id` on conflict, or find a host's places from its values and menus as well.
10. [minor] services/venue-crawl/src/venue_crawl/load.py:224 `takedown --host` matches the exact host given. `--host example.co.ke` for pages on `www.example.co.ke` opts the host out (the opt-out covers subdomains) but removes nothing from the database and prints `places: 0`. Review candidates (`venue_site_match`) that name the host's URLs are also left. Fix: normalise `www.` and include subdomains in the database step as the opt-out does; delete the host's open review candidates; say plainly when nothing was found.
11. [minor] services/venue-crawl/src/venue_crawl/job.py:85 Paused mid-run: the source is checked at the start and again inside each write, but the page is fetched before the write's check, so one more request goes out after the pause; a dry run checks only at the start. Fix: call `source_on()` before each fetch.
12. [minor] services/venue-crawl/src/venue_crawl/cli.py:42 `run --fixtures` without `--dry-run`, with `DATABASE_URL` set (as on the server), loads the made-up fixture pages into the real database for any place that matches. Fix: make `--fixtures` imply a dry run, or refuse it with a database URL.
13. [minor] services/venue-crawl/src/venue_crawl/load.py:200 A smaller read replaces a good site menu: when a redesign leaves 2 certain items out of 40, a new menu with 2 items is inserted and becomes the newest. Nothing is deleted, but the newest menu is what is current. Fix: when the new item count is well below the last venue_site menu (for example under half), or `left_out` exceeds the items, keep the old menu and send the page to review.
14. [low] services/venue-crawl/src/venue_crawl/job.py:79 `page.url.split("/")[2]` keeps a port, so a listed page `https://host:443/...` (which `check` allows) finds no site and is reported as `stopped_host`, a misleading reason. Fix: use `urlsplit(page.url).hostname`.
Tests: pass
Verdict: fix needed

## Earned check (decision 144 (6))

Round 1 was earned. It rests on these lines of `.handover/pdven-mbuild.md`:
- Tests the diff touches, with output: lines 31-42 (`uv run pytest -q` without a database: `108 passed, 6 skipped`;
  with the local database `114 passed`; `uv run ruff check .`: `All checks passed!`; the fixture dry run's output).
- Self-check against "Done when": lines 47-56, one test file per line.
- Known limits: lines 58-65, and what is left at lines 67-73.
- The build brief's "Done when" with a test per edge case: copied into this review's brief (Context pack and
  "Done when"); each line is judged below.

## Build "Done when", judged

- Uncleared, look-alike or redirected host and a broken list mean no fetch: true (`test_gate.py`; my probe also
  showed `www.`, `.evil.com`, IDN look-alike, userinfo and port 8443 refused).
- robots.txt refusal or unreadable, 429, bot check and login redirect stop that host: true (`test_gate.py`; read in
  `discovery/fetch.py`: an unreadable robots.txt becomes "Disallow: /"; every robots.txt hop goes through `gated`).
- Crawl4AI runs on saved HTML with sockets disabled: true (`test_crawl4ai_offline.py`; I also blocked sockets
  before the first import of Crawl4AI and saw no network attempt and no model client loaded).
- Hours, items and prices read, unclear prices left out, no names, phones or emails kept: partly false. Prices:
  true for the cases tested (findings 5 to 7 are edge cases). Hours: false for common one-line formats (finding 2).
  Names: a staff name can reach a section (finding 8).
- Provenance on every record, paused source makes no request or write, empty read wipes nothing, taken-down place
  never updated: true (`test_load.py`); but a partial read replaces good hours (finding 1) and a menu (finding 13).
  `test_db.py` (6 tests) not run here: no database (owed to the server gate).
- No stealth package in the lock: true (`test_lockfile.py`).
- Dry run works: true (`test_cli.py` and the command below).

## Look for

1. Does what the goal says and nothing extra: yes, nothing extra; the only file outside the service is the
   migration.
2. Bugs: findings 1, 2, 4, 5 and 9 to 14.
3. Tests: on this branch `uv run pytest` gave `108 passed, 6 skipped` (the 6 `test_db.py` tests need a database,
   owed to the server gate); `ruff check .` passed; the fixture dry run worked. They run offline and test the change, but no test covers
   multi-range hour lines, "closed" days, two pages giving hours for one place, or a page re-read after no_match.
4. Rules: no secrets, no personal data (fixtures are made up, `.example` hosts), no hard-coded paths, no `main`
   change, no AI vendor name in commits, code or documents: no issue.
5. Task specific:
   - Gate bypass: no issue. `..`, `%2e%2e`, `%2f`, backslash, `;` segments, double slash, case, trailing dot,
     port, userinfo, `www.`, look-alikes and IDN all refused or harmless; `/seat-plan` is outside the one allowed
     path and robots.txt is still checked at run time. Redirects and robots.txt (with its own redirects) go through
     `fetching.gated`; a redirect to an uncleared host gets "Disallow: /" with no request. Crawl4AI makes no
     request on import or on a page.
   - Kill switch: findings 11 and 12. A missing source row stops the run (`require_on`). Paused or opted out at
     the start: no request (tested).
   - `load.py`: chain and look-alike matching is exact on host and name (no issue); claims and checks rank above
     `public_page` (no issue); partial reads: findings 1 and 13; transactions: one per page, rolled back on error
     by psycopg; SQL read against `b08_03`, `b08_08`, `b08_09`, `b08_17` and `b21_01`: columns, checks and
     function signatures match (`candidates.kind 'venue_change'`, `reason_codes 'mid_confidence'`,
     `recompute_place_fields(uuid, text[])`, `purge_source(uuid)`, `admin_takedown_hold(text, uuid)`); finding 5
     is the one check constraint a value can break.
   - Page memory: finding 4.
   - Takedown: findings 3, 9 and 10. The whole-source path (`purge_source` then menus) removes values, rows and
     candidates and leaves the source paused.
   - `facts.py`: findings 2, 5, 6, 7 and 8. Thousands separators, "from", ranges, "/-", "1.200" and missing
     currency are handled.
   - Migrations on `origin/main` since 9c124f40 (ps13, ps2011_01, pdmus, pp46_01): none inserts a `sources` row
     or changes the tables or functions this job uses; no clash with `20261209122000_pdven_venue_site_source.sql`.
6. Known limits of the hand-over: follow-ups only; none breaks a rule above.
