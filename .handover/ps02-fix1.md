Status: finished
Model and effort I ran as: sonnet, medium
What I did: Took Crawl4AI and Crawlee out of the recommended stack in the scraper evaluation. Kept the trial settings table as a record only. Wrote the P2 fetch rules (one request per host, 5 s gap, Crawl-delay, block-stop). Fixed the one line in the build hand-over.
Files changed: knowledge/research/2026-12-08-scraper-repo-evaluation.md, .handover/ps02-build.md, .handover/ps02-fix1.md
Wiring files touched: none

Recommendation changed: yes. The old doc kept Crawlee as a fallback and Crawl4AI as optional. Now neither is in the stack; any framework later is Nilay's decision.

Tests run and result:
- `git diff --name-only e727438a...HEAD`: pass. Lists only `.handover/ps02-build.md`, `.handover/ps02-fix1.md`, `knowledge/research/2026-12-08-scraper-repo-evaluation.md`.
- grep for crawl4ai|crawlee|impit|browserforge|apify-fingerprint|patchright|stealth: pass. No line keeps either in the stack. Remaining hits are the trial record, the "not in the stack" lines (:12, :49, :51, :187, :197) and the guard list.
- grep for crawl-delay|429|challenge|5 s: pass. Rules at :108-110 and :188.

Findings:
| Finding | Change | New line quoted |
| --- | --- | --- |
| 1 | Crawl4AI out of the stack at :12, :51, :187 | "Read about only; not installable without stealth packages. Not in the stack, in any mode" |
| 2 | Crawlee not a fallback; guard stays strict and gains `apify-fingerprint-datapoints` | "The guard stays strict, so Crawlee and Crawl4AI cannot be added." |
| 3 | Trial table is a record; rules written beside it and as stack item 7 | "Settings turned off in the trial (a record only; do not copy into P2)" and "A gap of at least 5 s between requests to one host." |
| 4 | Crawl4AI no longer fetches anything, so no unchecked robots path | "Neither fetches any page for us." |
| 10 | Hand-over line reworded | "No readable document copy was made." |

Minor and low findings:
- 7: also fixed (process-miss note added in the doc, on a line I was already editing).
- Left: 5 (Playwright renderer checks), 6 (Ticketsasa terms cell and D1 hold), 8 (2.12 flock and retry rule), 9 (robots 4xx wording at :29 and :11).

Self-check against the brief:
- Crawl4AI out of the stack, no `patchright`/`playwright-stealth` route: true. The grep shows :12, :51 and :187 say read about only.
- Crawlee not a fallback; guard holds `impit`, `browserforge` and `apify-fingerprint-datapoints`: true. :49, :187 and :197. `impit` and `browserforge` are named in :12, :49, :187 and `apify-fingerprint-datapoints` is added to the :197 list.
- Rate-limit, Crawl-delay and block-stop rules written for P2: true. The grep shows :108-110 and :188.
- No file outside the list changed: true, per the name-only diff.
- This hand-over says `Status: finished` and is pushed.

Known limits: Findings 5, 6, 8 and 9 are left. :11 still says "both crawl anyway" (a trial fact, not a stack claim). :141 still says "Both tools still ran" (old wording, not touched). Nothing was installed or run.
What is left or risky: the left minors and lows above.

## Founder said
nothing
