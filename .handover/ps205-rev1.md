# Hand-over: ps205 rev1 (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/ps205-rev1-a1-1mfxv5, started from origin/oracle/ps205 (7745632c). Reviewed `git diff origin/main...origin/oracle/ps205`.
Report: `.review/ps205-r1.md`. Verdict: fix needed (10 findings: 0 blockers, 4 majors, 5 minors, 1 low). Tests: pass.

## Founder said

Nothing was said in this session.

## Was round 1 earned (decision 144 (6))

- Build "Done when" with a test per case: present. This brief summarises it, and `.handover/ps205-build.md` names a test for each case.
- Pasted output of the touched tests: present (`37 passed` for test_clearance, `631 passed, 82 skipped` for the whole service, and the dry-run output).
- Self-check and known limits: both present.
Round 1 was earned. No major for a missing item.

## Rules and "Look for" points, one line each

1. Does what the goal says: mostly. Majors 1 and 2: the gate leaks in the scheduled run and in the re-check jobs. Minor 9: menu and booking links are read but not saved.
2. Getting past the gate: ports, userinfo, trailing dots, upper case (fails closed), IDN (fails closed), `%2f`, `..`, path prefixes (`/movies-x`, `/menus`), http/https and query strings all hold in `Clearance.why_not`. Redirect chains hold with a bare `PoliteFetcher` but not behind `BudgetedFetcher` (major 1; offline probe output below). The link checker is gated only when every source is a venue page (minor 8). A second command reads sites outside the gate: `seed-probe` (minor 7, predates this part), and the re-check jobs (major 2). No robots.txt is fetched for an uncleared seed in the reader itself (tested), but one is fetched behind `BudgetedFetcher` (major 1).
3. Browser path: navigation, redirects, sub-requests, POST, other hosts, images and fonts go through the gated fetcher or are refused. Service workers are blocked, downloads are off, and 401, 403, 429, bot checks and login pages stop the host. WebSockets (and WebRTC and preconnect) are not routed by `context.route` (major 4). Timeout against the gap: minor 5.
4. `fetch.py`: old behaviour holds for every other source. `hop_check=None` keeps the API path, the cache and the redirect loop as before. `_precheck` is the old body moved, plus a return. `may_fetch` is unused (low 10).
5. Clearance list against table B: 24 rows `no`, each matching its row. Westgate `yes` with only `/movies/` and the robots-barred paths: major 3. Nilay should decide whether Westgate's film times may be read now. Until he says yes, set `cleared = "no"` and comment out the seed. If he says yes, record his word in `reason`.
6. Kill switch, provenance, takedown: hold. `purge-source jsonld:seeds` and domain takedown cover it, source tag and `page-link:` evidence are on each record, and setting a site to `no` stops the weekly read (but not the re-checks: major 2). Personal-data scrub: holds. New links go through `privacy.safe_link`, the venue name comes from our own seed list, the page-state cache runs `_scrub_value` on every field, phone comes from schema.org `telephone` only, and the tests prove free-text numbers and e-mails are not taken.
7. Fixture clearance lists: hold. The made-up fixture hosts are cleared, so the older tests still exercise robots, opt-outs and the bot check, and the dry run gives the same output as before. The new tests assert on the fake web's request log, so they would fail with the gate removed.
8. Menu and booking links not saved: minor 9. A follow-up part is needed for the goal's "menu and booking links" to reach the app.
9. Repo rules: hold. No secrets, no personal data (made-up hosts and `example` addresses only), no hard-coded paths, no `main` change, no page copied from a real site.
- Plan 19 row 2.5 and plan/18 (no logins, nothing that gets round blocks, stops at block, login or CAPTCHA, facts and links only): holds in the reader, except majors 1, 2 and 4. "Use now for sites cleared one by one": major 3. DECISIONS #46 and repo rule 1 (robots, terms, no proxies or paid unblocking, slow rates, source tag, kill switch, takedown): hold, apart from the same majors. The stealth bar is narrow (minor 6).

## Tests run (no database, no browser, nothing live)

`uv sync` in services/discovery: ok.

```
$ timeout 900 uv run pytest tests/test_clearance.py tests/test_adapters.py tests/test_basics.py tests/test_cli.py
72 passed in 0.40s
```
(test_adapters 16, test_basics 11, test_clearance 37, test_cli 8. There are 120 DeprecationWarnings from pages.py:138, which predate this part.)

```
$ uv run discovery run --source jsonld:seeds --city nairobi --dry-run --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00
Discovery run: nairobi, sources jsonld:seeds (DRY RUN, nothing saved)
As of Thu 03 Dec 2026 09:00 EAT. 4 raw items -> 4 records, 0 merged.
Would publish 0, queue for a person 4, reject or hold 0.
HUMAN CHECK (4) ... SOURCE NOTES (3): robots.txt disallow, captcha stop, opted out
```
This matches the build hand-over.

Offline probe for major 1 (a fake web from test_clearance.py, `GatedFetcher(BudgetedFetcher(PoliteFetcher))`, a cleared page answering 301 to an uncleared host):
```
hop checks on: False
raised: NotCleared ... ends at https://elsewhere.example/menu, which is not cleared ...
asked: ['https://kahawa.example/robots.txt', 'https://kahawa.example/menu', 'https://elsewhere.example/robots.txt', 'https://elsewhere.example/menu']
```

Not run: the Postgres tests (owed to the server gate) and the real browser (the brief bars installing it). Major 4 rests on Playwright's documented routing behaviour, not on a browser run.
