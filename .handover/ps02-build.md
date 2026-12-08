Status: finished
Model and effort I ran as: opus, high

What I did: Read the LICENSE file of 21 repositories (commits-only git clones), plus their releases (PyPI, npm, tags) and 90-day commits. Read robots.txt and terms, then ran Crawlee (browser, fingerprints off) and Crawl4AI (HTTP mode, stealth packages removed) on three Nairobi venue pages and Ticketsasa, one page each. All 8 runs loaded with no block.
Recommendation: keep `services/discovery` as the backbone, add Playwright for Python as the renderer for allow-listed hosts, and keep trafilatura and the cron tick. Crawlee for Python is the fallback with the settings listed. Crawl4AI is HTTP-only and optional. Social scrapers are Nilay's own lane.

Files changed:
- knowledge/research/2026-12-08-scraper-repo-evaluation.md (new)
- .handover/ps02-build.md (new)

Wiring files touched: none

Tests run and result:
- `git diff --name-only origin/main...HEAD`: pass. It lists only:
  .handover/ps02-build.md
  knowledge/research/2026-12-08-scraper-repo-evaluation.md
- `grep -n "^## " knowledge/research/2026-12-08-scraper-repo-evaluation.md`: pass.
  7:## In short
  16:## How this was checked
  24:## What `services/discovery` already does (do not build it twice)
  45:## Crawling frameworks
  58:## Social scrapers (read about only; never installed or run)
  70:## Place scrapers (Google Maps)
  77:## Schedulers and other candidates
  87:## Trial: Crawlee and Crawl4AI on public Nairobi pages
  169:## Recommended stack
  181:## What plan/19 steps need from this
  190:## Nilay's own lane
  202:## Known limits
- No lint, typecheck, test suite or GitHub Actions run (no code changed; repo rule 11).

Self-check against the brief:
- Every repo in the pack has licence, last release, 90-day activity, what it gets, ban and legal risk, a verdict, and each fact marked "read in repo", "read in registry" or "secondary". The repo-name grep matches 52 lines. It covers Crawlee (Node and Python), Crawl4AI, ScrapeGraphAI, Firecrawl, Scrapy, Playwright (Node and Python), Instaloader, TikTok-Api, twikit, facebook-scraper, MediaCrawler, Scrapfly scrapers, the cporter202 list, and both google-maps-scrapers. Added candidates: APScheduler, Prefect, trafilatura and extruct.
- The trial table shows both tools on Carnivore, Artcaffé, KICC events and Ticketsasa, with status, time, words and hours/prices/events. The trial|not run|robots grep matches 33 lines. A robots.txt table shows how each tool and our fetcher handle robots.
- Settings turned off are named per tool, each with its default (fingerprint, stealth, impersonation, block retries, session pool, proxies, user agent). The doc says no bypass tool was run: `patchright` and `playwright-stealth` came in as Crawl4AI dependencies and were uninstalled before the trial.
- Own lane: Instaloader, TikTok-Api, twikit, anti-block services, the stealth modes, and the Google Maps scrapers are marked, with no how-to.
- One recommended stack, a scheduler choice (keep cron + `discovery tick`), and a table of what 2.5, 2.6, 2.9 and 2.12 need.
- This hand-over says Status: finished and is pushed.

Known limits:
- Open-issue counts and archived status come from GitHub's public pages via a fetch tool (secondary). The GitHub API is closed to this session.
- One page per site. Fact counts come from simple patterns, spot-checked by eye on a line per page (not saved). They are not a full extraction test.
- Terms pages for Tamarind, KICC and Ticketsasa could not be found, so they are unknown, not allowed.
- The trial used Crawl4AI 0.9.5 (the installer's pick); 0.9.6 is current.
- For the Crawlee run only, Chromium's sandbox was turned off, because the container runs as root. This is an environment setting, not an evasion one.
- Two first attempts failed for reasons on my side and loaded no page: the Crawl4AI config error (robots.txt was read, no page) and the Chromium sandbox error. Both are recorded in the doc.
- No Claude Doc copy was made. No first-party document connector is enabled in this session; only a Google Docs connector is listed, and it is not loaded here.

What is left or risky:
- Findings that change the first-look note: Crawl4AI's licence adds an attribution clause (the app needs a credit line). Scrapfly scrapers are under a non-profit licence. MediaCrawler was deleted today. Instaloader's newest release is 4.16.1.
- Both frameworks crawl anyway when robots.txt can't be fetched. If P2 adopts either, our own robots check must stay in front.
- Madfun should be added to `sites.py` as "no parser" (task 2.6).

## Founder said
nothing
