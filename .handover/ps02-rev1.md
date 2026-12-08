# Hand-over: ps02 review, round 1

Status: finished
Model: Opus 5.5, effort high
Branch: this attempt's assigned branch (rev1-a1), started from origin/oracle/ps02 at 1bd7d67
Report: `.review/ps02-r1.md`. Verdict: fix needed (0 blockers, 4 majors, 4 minors, 2 lows).

## Round 1 earned (decision 144 (6))

All present. The build brief's Done-when lines are given with their tests in the review brief. `.handover/ps02-build.md` pastes the output of its checks (the diff file list and the heading grep). It has a self-check per Done-when line and a "Known limits" list. No major for a missing item.

## Look for, one line per point

1. Does what the row says, nothing extra: yes. The doc reads each LICENSE, runs Crawlee and Crawl4AI on three venue pages and one ticket site, recommends a stack, marks Nilay's own lane, and weighs `services/discovery` and `services/ingest`. The extra candidates (APScheduler, Prefect, trafilatura, extruct) fall under F23's "schedulers". No product code was changed.
2. Wrong facts: I re-read the LICENSE of every repository the recommendation depends on, from read-only shallow clones: crawlee-python, playwright-python, playwright, trafilatura (all Apache-2.0), Crawl4AI (Apache-2.0 plus the added "Attribution Requirement", including "About or Credits" for web apps), Scrapfly scrapers (NPOSL-3.0) and Firecrawl (AGPL-3.0). All match the doc. No wrong licence verdict. I also checked the PyPI versions: crawlee 1.11.5 (1 Dec) and crawl4ai 0.9.6 (20 Nov) match. The other repositories' licences were not re-checked.
3. Rule 1: the doc has no how-to for getting round a block. But the recommended fallbacks leave unsafe behaviour on: Crawl4AI cannot be installed without stealth packages (finding 1), Crawlee cannot be installed without impersonation and fingerprint packages that the doc's own guard bans (2), the Crawlee settings table leaves rate limits off and turns off block detection without putting our block-stop in its place (3), and Crawl4AI runs with no robots check of ours in front (4). I confirmed the framework claims in source: Crawlee's `is_allowed` defaults to `*`, it allows everything on a timeout or error, and its `retry_on_blocked` docstring says "bypass bot protections". Crawl4AI's `can_fetch` fails open, and `--disable-blink-features=AutomationControlled` is hard-coded in `browser_manager.py`. Not checked: whether Python 3.14's robot parser is still first-match (Crawl4AI's code comment hints at longest match from 3.14).
4. Trial: robots.txt and terms were read first (table at :93-101). Madfun and Mookh were rightly skipped. Ticketsasa is held off in our config until the founder's D1 decision, and the doc's terms line conflicts with the 3 Dec record (finding 6). The plan row does ask for one ticket site, so I did not call the read itself a major. The stealth packages were installed and then removed (finding 7). The P2 install is not guarded in a way that works (findings 1 and 2).
5. `services/discovery` claims, checked against the code. These hold: `fetch.py` (honest user agent, 5 s gap, no cookies or proxies, stop on 401/403/429, challenge pages and login paths, social hosts refused), `robots.py` (RFC 9309 longest match, our group first, Crawl-delay), `sites.py` (Google, social and other no-parser sites refused; Ticketsasa, Mookh and Quicket parsers), `render.py` (empty allow-list, renderer slot), `pages.py` (trafilatura, lastmod, ETag, Last-Modified, hash), `schedule.py` (15 min tick, night window, cadences, budgets, file lock, heartbeat, night report), the `cli.py` commands (takedown, purge-source, pii-scan), `extract.py` (the local reader on our own server) and `services/ingest/refresh.py`. These do not: the robots "fetch nothing" claim ignores the 4xx case (finding 9), and the lock is in `schedule.py`, not in `tick.sh` (finding 8).
6. No page content, personal data or secrets in the diff (grep for emails, phone numbers, keys and tokens found none). The build hand-over names the AI vendor once (finding 10).

## Tests

- `git diff --name-only cee1baed...origin/oracle/ps02`: pass. It lists only `.handover/ps02-build.md` and `knowledge/research/2026-12-08-scraper-repo-evaluation.md`.
- `git show origin/oracle/ps02:knowledge/research/2026-12-08-scraper-repo-evaluation.md | grep -n "^## "`: pass. It lists 12 sections, from "In short" to "Known limits".
- `git show ... | grep -n -i -E "own lane|fingerprint|stealth|robots|recommend|schedul"`: pass (matches throughout, including the own-lane, settings and robots sections).
- Gate check `git diff --name-only origin/oracle/ps02...HEAD`: only `.review/ps02-r1.md` and `.handover/ps02-rev1.md`.
- No suite, lint, typecheck or GitHub Actions run (no product code changed; repo rule 11). No scraper, social tool or anti-block tool was installed or run, and no venue site was fetched. The only network reads were read-only git clones of public repositories into a scratch folder and two PyPI JSON pages.

## Founder said

(nothing)
