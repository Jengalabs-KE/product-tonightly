# Scraper repository evaluation (8 December 2026)

Plan/19 item 0.2. Covers F23 and N11 in plan/17.

Readable copy for Nilay: none made in this session (see the hand-over `.handover/ps02-build.md`).

## In short

- **Recommended stack: keep building on our own `services/discovery` (Python).** It already does the polite crawling, robots.txt, rate limits, block-stops, opt-outs, takedowns, change checks, scheduling and alerts that a framework would give us. Plan **Playwright for Python** as the page renderer for the few allow-listed sites that need a browser. **The renderer as the code stands does not meet the fetch rules (Recommended stack item 7). It stays off (`[render] browser_allow` empty, no renderer plugged in) until it meets the rules written in item 7a.** Keep **trafilatura** for page-to-text. Keep the **cron tick** as the scheduler.
- **Crawlee and Crawl4AI both work on Nairobi pages,** with every anti-detection setting off. Both loaded all four trial pages. Neither hit a block, a bot check or a login wall.
- **Neither is a safe default as it ships.** Both crawl a site anyway when its robots.txt cannot be fetched. Crawlee turns on browser fingerprints, Firefox impersonation and "bypass bot protections" retries by default. Crawl4AI installs two stealth packages and hard-codes a flag that hides browser automation. Our own fetcher refuses all of this already.
- **So neither is in the recommended stack.** Crawl4AI is read about only: it cannot be installed without two stealth packages (`patchright`, `playwright-stealth`). Crawlee is not a fallback either: its core packages (`impit`, `browserforge`, `apify-fingerprint-datapoints`) fail our lock-file guard. If P2 needs more than `services/discovery` can do, that is a new decision for Nilay, not a quiet add. Crawl4AI's licence also adds a credit-line clause.
- **Social scrapers are Nilay's own lane** (Instaloader, TikTok-Api). They were only read about, never installed or run. twikit and facebook-scraper are not maintained. MediaCrawler was deleted by its author today after a platform's compliance notice.
- **Google Maps scrapers stay out of the pipeline** (Google's terms and our "no Google scraping" rule).

## How this was checked

- **Licence:** the LICENSE file itself, read from each repository's default branch on 8 Dec 2026 through a commits-only git clone. Marked "read in repo".
- **Last release:** the package registry (PyPI or npm) where the project publishes there, otherwise the newest git tag. Marked "read in registry" or "read in repo".
- **Activity:** commits on the default branch from 9 Sep to 8 Dec 2026 (90 days), counted from git history. Marked "read in repo".
- **Open issues and archived status:** the public GitHub page, read through a web fetch tool. The GitHub API was not open to this session, so these are **secondary**. deps.dev gave higher counts that seem to include pull requests; they are not used.
- **Trial:** Crawlee for Python 1.11.5 and Crawl4AI 0.9.5, in a temporary folder outside the repository, on 8 Dec 2026. The installer picked Crawl4AI 0.9.5; 0.9.6 has been on PyPI since 20 Nov.

## What `services/discovery` already does (do not build it twice)

| Need | Already in `services/discovery` | File |
| --- | --- | --- |
| Polite, logged-out fetching | Honest user agent, at least 5 s between requests to one host, no cookies, logins or proxies | `fetch.py` |
| robots.txt | Read by RFC 9309 (longest match wins), our own agent group first, Crawl-delay obeyed. **If robots.txt cannot be read, nothing on that host is fetched** | `robots.py`, `fetch.py` |
| Stop at a block | 401, 403, 429, a bot-check page or a login redirect stops that host for the run. Never worked around | `fetch.py` |
| Social and Google refused | Social pages and Google Maps are never fetched, whatever link leads there | `fetch.py`, `sites.py` |
| Site list with terms notes | Ticketsasa, Mookh and Quicket parsers (all off until Nilay says yes), and sites we never read | `sites.py`, `adapters/ticketing.py` |
| Page to text | trafilatura main text | `pages.py` |
| Structured data | schema.org JSON-LD events and venues, iCal, RSS | `adapters/jsonld.py`, `adapters/feeds.py` |
| Change checks | Sitemap date, ETag, Last-Modified, text hash; unchanged pages are not parsed again | `pages.py` |
| Browser pages | An allow-list for hosts that need a browser (empty), and a slot for a renderer (none installed). The slot's code does not yet meet item 7: it returns HTML only, with no status or final address, so it stays off (see item 7a) | `render.py` |
| AI extraction | Rules first, then a model in one nightly batch, fixed output shape, no tools. Optional reader on our own server | `extract.py` |
| Scheduler | Cron runs `discovery tick` every 15 min: night window, cadences, budgets, file lock, heartbeat, night report | `schedule.py`, `deploy/` |
| Alerts | Blocked or empty source, budget, breakers, stopped schedule, opt-out breach | `monitor.py` |
| Takedown and kill switch | `discovery takedown`, `discovery purge-source`, opt-out list | `store.py`, `optout.py` |
| Personal data | Phones and emails scrubbed; `discovery pii-scan` | `pii.py` |

`services/ingest` runs the Overture and OpenStreetMap refresh on its own timetable (`refresh.py`). `services/vendor-import` handles vendor files.

## Crawling frameworks

| Repo | Licence | Last release | 90-day activity | Open issues, archived | What it gets | Ban and legal risk | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Crawlee for Python (`apify/crawlee-python`) | Apache-2.0, plain (read in repo) | 1.11.5, 1 Dec 2026 (read in registry) | 243 commits (read in repo) | 63; not archived (secondary) | Crawl queues, sitemaps, HTTP and browser crawlers, robots.txt option | Low for the code. The risk is in its defaults: fingerprints, browser impersonation, block retries and session rotation are on (see trial) | **Not in the stack.** Its core packages (`impit`, `browserforge`, `apify-fingerprint-datapoints`) fail our lock-file guard. Read about only |
| Crawlee for Node (`apify/crawlee`) | Apache-2.0, plain (read in repo) | 4.0.0, 3 Dec 2026 (read in registry) | 297 commits (read in repo) | 78; not archived (secondary) | Same as above, in TypeScript | As above. The repo also works with Camoufox, an anti-detection Firefox (a branch updates it) | **Not used.** Our data service is Python |
| Crawl4AI (`unclecode/crawl4ai`) | **Apache-2.0 plus an added "Attribution Requirement"** (read in repo). Not MIT. Web apps must credit it in an About or Credits section | 0.9.6, 20 Nov 2026 (read in registry) | 258 commits (read in repo) | 64; not archived (secondary) | Page to clean Markdown, AI extraction helpers, HTTP and browser modes | Its package pulls in `patchright` and `playwright-stealth`. Browser mode always adds `--disable-blink-features=AutomationControlled`. Prints an advert for its paid cloud. Robots check fails open | **Read about only; not installable without stealth packages.** Not in the stack, in any mode |
| ScrapeGraphAI (`ScrapeGraphAI/Scrapegraph-ai`) | MIT (read in repo) | 2.3.1, 6 Oct 2026 (read in registry) | 11 commits (read in repo) | 11; not archived (secondary) | One AI call per page to pull fields from odd pages | Low licence risk. Costs model calls on every page; we already have a batched reader | **Skip.** `extract.py` covers it at lower cost |
| Firecrawl (`firecrawl/firecrawl`) | **AGPL-3.0** for the server (read in repo). Its JS client on npm says MIT (read in registry) | Server tags daily, newest v2.11.908, 8 Dec 2026 (read in repo) | 787 commits (read in repo) | 173; not archived (secondary) | Hosted or self-hosted crawl-to-Markdown service | AGPL: running a changed copy as a service obliges us to publish our changes. The hosted service is paid | **Avoid self-hosting.** Hosted use is paid (Nilay's call) |
| Scrapy (`scrapy/scrapy`) | BSD-3-Clause (read in repo) | 2.20.0, 6 Nov 2026 (read in registry) | 337 commits (read in repo) | 98; not archived (secondary) | Mature HTTP crawler, robots.txt middleware, auto-throttle | Low. Plain HTTP; no stealth by default | **Not needed now.** Good second choice for plain-HTML sites if we outgrow our fetcher |
| Playwright for Python (`microsoft/playwright-python`) | Apache-2.0 (read in repo) | 1.65.3, 1 Dec 2026 (read in registry) | 134 commits (read in repo) | 6 (deps.dev, secondary) | Real browser for pages that need scripts | Low. A plain launch keeps `navigator.webdriver` true, so sites can see it is automated | **Planned as the renderer behind `render.py`, but off until it meets item 7a.** Nothing is installed or switched on today |
| Playwright (`microsoft/playwright`) | Apache-2.0 (read in repo) | 1.65.2, 1 Dec 2026 (read in registry) | 817 commits (read in repo) | 27; not archived (secondary) | The browser driver under all of the above | As above | Used underneath |

## Social scrapers (read about only; never installed or run)

| Repo | Platform | Licence | Last release | 90-day activity | Open issues, archived | Ban and legal risk | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Instaloader (`instaloader/instaloader`) | Instagram | MIT (read in repo) | 4.16.1, 29 Nov 2026 (read in registry). The first-look note's 4.15.3 is out of date | 67 commits (read in repo) | 46; not archived (secondary) | Against Instagram's terms. Most useful runs need a logged-in account, and Instagram blocks heavy use (secondary) | **Nilay's own lane.** Lawful route: Meta's official API (`ig_business_discovery`, built, off) |
| TikTok-Api (`davidteather/TikTok-Api`) | TikTok | MIT (read in repo) | 7.3.6, 27 Nov 2026 (read in registry) | 4 commits (read in repo) | 138; not archived (secondary) | Against TikTok's terms. It works by driving a browser to get past TikTok's bot checks (secondary) | **Nilay's own lane.** Maintained, but only just |
| twikit (`d60/twikit`) | X | MIT (read in repo) | 2.3.3, 7 Feb 2025 (read in registry) | 0 commits; last commit 10 Mar 2026 (read in repo) | 135; not archived (secondary) | Needs a logged-in X account; against X's terms | **Skip.** Not maintained |
| facebook-scraper (`kevinzg/facebook-scraper`) | Facebook | MIT (read in repo) | 0.2.59, 31 Aug 2022 (read in registry) | 0 commits; last commit 30 Oct 2023 (read in repo) | 435; not archived (secondary) | Facebook's robots.txt and terms forbid it | **Skip.** Dead. Use ticket sites and venues' connected Pages |
| MediaCrawler (`NanmiCoder/MediaCrawler`) | Chinese platforms | No LICENSE left; history wiped to one commit (read in repo). Earlier licence was non-commercial learning only (first-look note, secondary) | None | 1 commit, 8 Dec 2026: "remove source code and publish discontinuation notice" (read in repo) | Archived 8 Dec 2026 (secondary); README says a platform's compliance notice led to deletion (read in repo) | Shows the real takedown risk of social scrapers | **Not usable.** Gone |
| Scrapfly scrapers (`scrapfly/scrapfly-scrapers`) | Many sites | **NPOSL-3.0, the Non-Profit Open Software License** (read in repo), not a normal open licence | No releases or tags (read in repo) | 353 commits (read in repo) | 2; not archived (secondary) | The examples are built on Scrapfly's paid anti-block service (first-look note, secondary) | **Reference only.** Anti-block service: Nilay's own lane, and paid |
| `cporter202/social-media-scraping-apis` | Lists | No LICENSE file (read in repo) | None | 17 commits (read in repo) | Unknown; not archived (secondary) | A list of about 3,268 links to paid scraper "actors" in a vendor's store, with affiliate codes in the links | **Not a tool.** Link list only |

## Place scrapers (Google Maps)

| Repo | Licence | Last release | 90-day activity | Open issues, archived | Ban and legal risk | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `gosom/google-maps-scraper` | MIT (read in repo) | v1.30.1 tag, 28 Nov 2026 (read in repo) | 35 commits (read in repo) | 59; not archived (secondary) | Google Maps terms forbid scraping. Our rule: no Google scraping (`sites.py`) | **Not in our pipeline.** If Nilay ever runs one, it is his own lane through the 0.3 import route |
| `omkarcloud/google-maps-scraper` | MIT (read in repo) | No tags (read in repo) | 20 commits (read in repo) | 5; not archived (secondary) | As above | **Not in our pipeline,** as above |

## Schedulers and other candidates

| Repo | Licence | Last release | 90-day activity | Open issues, archived | What it gets | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Existing cron + `discovery tick` | Ours | In repo | In repo | n/a | Night window, cadences, budgets, lock, heartbeat, alerts, night report | **Keep.** Extend to 2.12 |
| APScheduler (`agronholm/apscheduler`) | MIT (read in repo) | 3.11.3, 28 Jun 2026 (read in registry) | 13 commits (read in repo) | 54; not archived (secondary) | In-process job timer | **Skip.** Needs a long-running process; cron already does the job. Version 4 is still not released |
| Prefect (`PrefectHQ/prefect`) | Apache-2.0 (read in repo) | 3.9.6, 30 Nov 2026 (read in registry) | 697 commits (read in repo) | 747; not archived (secondary) | Workflow server, retries, UI | **Skip for now.** A server and database to run and watch. Revisit if jobs pass about 20 |
| trafilatura (`adbar/trafilatura`) | Apache-2.0 (read in repo) | 2.4.0, 23 Nov 2026 (read in registry) | 156 commits (read in repo) | 50; not archived (secondary) | Page to main text | **Keep.** Already pinned in `services/discovery` |
| extruct (`scrapinghub/extruct`) | BSD-3-Clause (read in repo) | 0.18.0, 8 Nov 2024 (read in registry) | 13 commits (read in repo) | 55 (deps.dev, secondary) | JSON-LD, microdata, RDFa from a page | **Skip.** Our JSON-LD adapter covers it; slow releases |

## Trial: Crawlee and Crawl4AI on public Nairobi pages

### Sites, robots.txt and terms

robots.txt was read once per host with an honest user agent before any page fetch: `PlansyEvalBot/0.1 (research trial: one public page per site; honours robots.txt; no login)`. Terms pages were read, logged out, the same day.

| Site | Kind | Page | robots.txt | Terms | Used? |
| --- | --- | --- | --- | --- | --- |
| Carnivore (Tamarind group) | Venue | `tamarind.co.ke/carnivore/` | Allows all | No terms page found (footer has none; /terms and /terms-and-conditions give 404) | Yes |
| Artcaffé | Venue | `artcaffe.co.ke/` | Allows the page | Terms cover online orders; no clause on automated reading or copying | Yes |
| KICC | Venue | `kicc.co.ke/kicc-events/` | Allows the page (only /wp-admin/ blocked) | No terms page found | Yes |
| Ticketsasa | Ticket site | `ticketsasa.com/` | Allows all | No terms page found (404), so unknown rather than absent. Still off in our config until Nilay's terms check | Yes |
| Madfun | Ticket site | `madfun.com/` | Allows general crawlers; blocks named AI crawlers | Terms (30 May 2025) bar "unauthorized reproduction" | **Skipped:** the robots.txt signals no AI use |
| Mookh | Ticket site | n/a | Public pages allowed | Terms limit use to personal, non-commercial (read 2 Dec, `sites.py`) | **Skipped** |
| Alliance Française, carnivore.co.ke, About Thyme, The Alchemist | Venues | n/a | Not read: the network proxy returned "502 Bad Gateway" | n/a | **Skipped** |

### Settings turned off in the trial (a record only; do not copy into P2)

This table records what the trial set. It is not a recipe for P2, because Crawlee and Crawl4AI are not in the stack. It also leaves out the rules every fetch in P2 must follow:

- One request at a time per host.
- A gap of at least 5 s between requests to one host.
- Crawl-delay in robots.txt obeyed.
- Our own block-stop: a 401, 403 or 429, a challenge page or a login redirect stops that host for the run. No retry, no switch of session.

The trial did not set these. Crawlee's defaults are 100 concurrent requests and no cap per minute. With `retry_on_blocked` off, its content block check is off too, so a bot-check page would count as a success.

**Crawlee for Python 1.11.5, `PlaywrightCrawler`:**

| Setting | Default | Set to | Why |
| --- | --- | --- | --- |
| `fingerprint_generator` | `'default'`: a generated browser fingerprint per context | `None` | Fingerprint spoofing |
| Browser headers | A header generator invents browser-like `User-Agent` and `sec-ch-ua` headers | `browser_new_context_options={"user_agent": UA, "extra_http_headers": {"User-Agent": UA}}` | Honest user agent |
| `http_client` (used for robots.txt) | `ImpitHttpClient`, which impersonates Firefox's network fingerprint | `HttpxHttpClient(header_generator=None, headers={"User-Agent": UA})` | Browser impersonation |
| `retry_on_blocked` | `True`; the code calls it "attempts to bypass bot protections automatically" | `False` | Getting round blocks |
| `use_session_pool` | `True`; swaps session when blocked | `False` | Getting round blocks |
| `max_request_retries` | 3 | 0 | Stop at the first failure |
| `proxy_configuration` | None | None | No proxies |
| `respect_robots_txt_file` | **`False`** | `True` | robots.txt |
| `browser_launch_options` | sandbox on | `{"chromium_sandbox": False}` | Only because the trial container runs as root. Not an evasion setting. Leave the sandbox on in production |

Not available: the `curl-impersonate` client and Camoufox were not installed or used.

**Crawl4AI 0.9.5:**

| Setting | Default | Set to | Why |
| --- | --- | --- | --- |
| Crawler mode | Browser (Playwright) | `AsyncHTTPCrawlerStrategy` (no browser) | Browser mode always adds `--disable-blink-features=AutomationControlled`, which hides automation. There is no setting to remove it |
| `enable_stealth` | `False` | `False` | Stealth scripts |
| `user_agent_mode` / `magic` | `""` / `False` | `""` / `False` | Random user agents |
| `simulate_user`, `override_navigator` | `False` | `False` | Fake user actions, fake browser properties |
| User agent | A fake Chrome (browser mode) or Windows (HTTP mode) string | Our honest string, in both configs | Honest user agent |
| `max_retries`, `fallback_fetch_function`, `proxy_config` | 0, none, none ("anti-bot retry" loop with proxy rotation) | 0, none, none | Getting round blocks |
| `check_robots_txt` | **`False`** | `True` | robots.txt |
| Packages `patchright`, `playwright-stealth` | Installed with Crawl4AI | **Uninstalled before the trial.** Both tools still ran | Stealth browser and stealth scripts |

No social scraper, anti-block service or stealth tool was run. `patchright` and `playwright-stealth` arrived as Crawl4AI dependencies and were removed unused. Crawlee also installs `browserforge`, `apify-fingerprint-datapoints` and `impit` as dependencies; they were left installed but switched off as above.

Process miss: installing those packages at all went against rule 1 (anti-block tools are read about, never installed). They were not run. Future trials install with dependencies off and confirm the packages are absent before anything runs.

### How each tool treats robots.txt

| | Turned on by default? | Which rules it reads | When robots.txt cannot be fetched |
| --- | --- | --- | --- |
| Crawlee for Python | No, needs `respect_robots_txt_file=True` | The `*` group only, not our own agent's group. RFC-style longest match (Protego). Crawl-delay ignored unless a `ThrottlingRequestManager` is set | 4xx: crawl everything (as RFC 9309 says). 5xx: crawl nothing. Timeout or network error: **crawl everything** |
| Crawl4AI | No, needs `check_robots_txt=True` | Our user agent string, through Python's first-match parser, which can read rules wrongly (see `robots.py`) | Any non-200 answer, timeout (2 s) or error: **crawl everything** |
| Our `services/discovery` | Always on | Our group first, then `*`; longest match; Crawl-delay obeyed | **Fetch nothing** on that host |

### Results

One page per site per tool. Times include the robots.txt check and, for Crawlee, starting the browser. "Words" is the text the tool gave us. Facts were counted by simple patterns; one line per page was spot-checked by eye in the terminal and not saved. No page content or personal data was saved.

| Site | Tool | Loaded | Time | Words | Text usable? | Hours | Prices | Events |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Carnivore | Crawlee (browser) | 200, no block | 6.1 s | 759 | Yes | An "opening hours" phrase, no times | None found | Yes: dated events (checked) |
| Carnivore | Crawl4AI (HTTP) | 200, no block | 0.9 s | 928 | Yes, with menus and links | Phrase and one time | 2 price-like matches, not checked | Yes: 10 date matches |
| Artcaffé | Crawlee (browser) | 200, no block | 4.1 s | 775 | Partly: home page is offers and blog | None | None | No. Dates are blog post dates (checked) |
| Artcaffé | Crawl4AI (HTTP) | 200, no block | 0.4 s | 1,245 | Partly, as above | None | None | No; 15 date matches, likely blog dates |
| KICC events | Crawlee (browser) | 200, no block | 13.6 s | 148 | Thin | Yes: opening hours line (checked) | None | None listed in the page text |
| KICC events | Crawl4AI (HTTP) | 200, no block | 2.3 s | 929 | Mostly menus and links | Hours phrase and times | None | None found |
| Ticketsasa | Crawlee (browser) | 200, no block | 5.7 s | 295 | Yes | n/a | Yes: KES prices (checked) | Yes: dated events with times (checked) |
| Ticketsasa | Crawl4AI (HTTP) | 200, no block | 2.0 s | 373 | Yes | n/a | Yes: 4 matches | Yes: 4 dates, 4 times |

No site showed a bot check, CAPTCHA or login wall. No request was retried.

### What the trial shows

- These four sites serve their text without a browser. The plain HTTP tool was 3 to 6 times faster and found the same facts. So most Nairobi venue pages should go through our existing fetcher, not a browser.
- Crawl4AI's Markdown keeps menus and link lists. That gives more words but more noise for the model. trafilatura in `pages.py` strips more of it. The Carnivore price matches in Crawl4AI's output were not in the browser's visible text and were not checked.
- A home page is rarely the right page. Artcaffé's facts (menu prices, branch hours) sit on other pages. P2 needs seed URLs per venue for menu, hours and events pages, not home pages.
- Pages carry people's names (for example blog authors). The existing personal-data scrub must run on any new source.
- First attempts failed for reasons on our side, not the sites': Crawl4AI's HTTP mode crashed when a user agent was set on the run config (it must go on the HTTP config), and Chromium needed its sandbox off in this container. No page was fetched in either failed attempt (Crawl4AI had read robots.txt only).

## Recommended stack

1. **Backbone: `services/discovery` as it is,** extended per source. It already obeys every rule in repo rule 1 and fails closed on robots.txt.
2. **Renderer: Playwright for Python (planned, off),** to go into `render.py`'s `BrowserRenderer` slot, only for hosts on `[render] browser_allow`. Plain launch, our user agent, no fingerprint or stealth package, sandbox on. **The renderer as the code stands does not meet item 7.** Today `jsonld.py` calls `browser.render(url)` right after the fetcher's GET, so the browser asks for the page again with no 5 s gap, and `BrowserRenderer.render` returns only HTML, with no status and no final address, so a block the browser meets is never checked. It stays off (`[render] browser_allow` empty, no renderer plugged in) until it meets item 7a. Only the plain fetch before it is checked by the fetcher for robots.txt, opt-outs and the gap.
3. **Page to text: trafilatura** (already pinned). JSON-LD, iCal and RSS first, as now.
4. **AI extraction: the existing `extract.py`** batch and the optional reader on our own server. No ScrapeGraphAI.
5. **Scheduler: cron + `discovery tick`,** plus the same pattern for `services/ingest refresh`. No APScheduler or Prefect.
6. **No fallback framework.** Crawlee for Python and Crawl4AI are read about only. Crawlee's core dependencies (`impit`, `browserforge`, `apify-fingerprint-datapoints`) fail the lock-file guard in 2.5, and Crawl4AI cannot be installed without `patchright` and `playwright-stealth`. Neither fetches any page for us. If big multi-page crawls are ever needed, that is Nilay's decision first.
7. **Rules for every plain fetch in P2** (all go through `PoliteFetcher`): one request at a time per host; at least 5 s between requests to a host; Crawl-delay obeyed; stop the host on a 401, 403 or 429, a challenge page or a login redirect. **These rules cover plain fetches only. The browser renderer does not meet them today and stays off until it meets item 7a.** Note too that the fetcher holds the gap only inside one process; two processes could each ask the same host within 5 s.
7a. **Rules the renderer must meet before it is switched on** (each with the test that proves it; the test names are for P2 to create under `services/discovery/tests/`):
   - The fetcher waits for and records the per-host gap before the browser opens the page. Test: `test_render_waits_for_host_gap`.
   - The renderer returns status, final address and HTML, not HTML only. Test: `test_render_returns_status_final_url_html`.
   - The same block-stop runs on them: a 401, 403 or 429, a login redirect, or a challenge marker in the rendered HTML stops the host for the run, and the HTML goes no further. Tests: `test_render_block_status_stops_host`, `test_render_login_redirect_stops_host`, `test_render_challenge_html_stops_host`.
   - Requests to any other host are refused. Test: `test_render_refuses_other_hosts`.
   - **The renderer's allowance, stated plainly:** a page that needs scripts cannot load "one request at a time, 5 s apart", so the renderer is a named exception to those two rules for its own page load only. One page visit counts as one request for the per-host gap, and the next visit to that host waits the full gap. During a visit, same-host requests (the page's own scripts and data calls) are capped at 20 per page (a design choice, to be set in config) and the rest are cut; the visit is not slowed to 5 s between them. If Nilay does not accept this exception, the alternative is the main page only, which defeats the reason for a browser. Test: `test_render_caps_same_host_requests`.
   - A fresh browser context for every page: no cookies, no stored login, nothing kept between pages. Test: `test_render_fresh_context_per_page`.
   - No retries: one visit per page per run. Test: `test_render_no_retry`.
   - Until all the tests above exist and pass, `browser_allow` stays empty and no renderer is plugged in. Test: `test_render_default_off`.
8. **Never: Firecrawl self-hosted (AGPL), Google Maps scrapers, social scrapers, stealth or anti-block packages.**

Cost: all free and open source. Nothing to buy. Crawl4AI and Firecrawl both advertise paid hosted versions; neither is needed.

## What plan/19 steps need from this

| Step | What it needs |
| --- | --- |
| 2.5 Our public-page scraper | Build on `services/discovery`, not a new crawler. The renderer as the code stands does not meet item 7 and stays off (`[render] browser_allow` empty, no renderer plugged in) until it meets the rules and tests in item 7a. Only then fill `[render] browser_allow`, only for hosts the plain fetch cannot read, and add a Playwright `BrowserRenderer` (plain launch). Add per-venue seed pages (menu, hours, events), checked for robots.txt first. Add a test that no stealth, fingerprint or impersonation package is in the lock file (`patchright`, `playwright-stealth`, `browserforge`, `impit`, `curl-cffi`, `camoufox`, `apify-fingerprint-datapoints`). The guard stays strict, so Crawlee and Crawl4AI cannot be added. Every plain fetch follows the rules in Recommended stack item 7, and every rendered page the rules in item 7a |
| 2.6 Ticket sites and venue event pages | The Ticketsasa, Mookh and Quicket parsers exist and are off. Nilay's terms check per site, then switch on. The trial found Ticketsasa's home page has dated events with KES prices in plain HTML. Mookh's terms limit use to personal, non-commercial: likely a no. Add Madfun to `sites.py` as "no parser" (robots.txt blocks AI crawlers; terms bar reproduction) |
| 2.9 Import route for Nilay's own data | Nothing from a crawler. Reuse the vendor-file pattern: source tag, provenance, `purge-source` kill switch, takedown, review-text switch. Store trend counts only from Nilay's own lane, never personal data |
| 2.12 Scheduled server jobs | Keep cron. Events daily and re-checks already run in `discovery tick`. Places weekly: run `services/ingest refresh` from cron with the same lock, log and alert-webhook wrapper as `deploy/tick.sh`. Trends hourly: a third cron entry on the same wrapper. Add a disk check (alert at 80%) to the wrapper |

## Nilay's own lane

These work by getting round a platform's blocks or need a logged-in account. Build agents never install or run them. Nilay may run them himself, at his own risk, and bring the output in through the 0.3 import route as trend counts only:

- Instaloader (Instagram)
- TikTok-Api (TikTok)
- twikit (X), if it is ever maintained again
- Any anti-block service (Scrapfly and the like), and any stealth or fingerprint mode in Crawlee or Crawl4AI
- Google Maps scrapers (gosom, omkarcloud)

Repo rule 1 is unchanged. Only Nilay can change it (N12).

## Known limits

- Open-issue counts and archived status are from GitHub's public pages through a fetch tool (secondary). The GitHub API was not open to this session.
- The trial covered four home or listing pages, one fetch each. It does not show how menus, hours pages or larger crawls behave.
- Fact counts come from simple patterns, spot-checked on one line per page. They are signals, not verified extraction.
- Terms for Tamarind, KICC and Ticketsasa could not be found. "No clause found" there means unknown, not allowed.
- The trial ran Crawl4AI 0.9.5, one release behind.
