# Hand-over: ps02 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps02-rev2-a1-fkayv5
Started: 2026-12-08 22:05 UTC

## What I did

Reviewed the fix diff `e727438a..origin/oracle/ps02` (head 57333277) of the scraper repository evaluation against round 1 (`.review/ps02-r1.md`) and the fix hand-over. I checked the new fetch-rule claims against `services/discovery/src/discovery/fetch.py`, `render.py`, `adapters/jsonld.py` and `cli.py`. Report: `.review/ps02-r2.md`. I fixed nothing, and installed and ran nothing.

## Result

- Findings: 3. Blockers: 0. Majors: 1. Tests: pass. Verdict: fix needed.
- Round 1 majors 1 to 4: all four fixed.
- New major: item 7 says every P2 fetch goes through `PoliteFetcher`, but the Playwright renderer it recommends is called straight from `adapters/jsonld.py:176`. It returns only HTML, so it skips the 5 s gap, one-at-a-time and the block-stop. This makes round 1 minor 5 worse.
- Two minors: the 5 s gap and one-at-a-time rule hold only inside one process, and `--min-interval` has no floor on `run` and `tick`. The lock-file guard does not name `crawlee` or `crawl4ai`, and it leaves out other common anti-block packages.
- Note, not a finding: `plan/19-sprint-plan-2026-12-08.md:91` still titles 2.5 "Crawlee or Crawl4AI, per 0.2".

## Checks (output)

- `git diff --check e727438a..origin/oracle/ps02`: printed nothing.
- `git diff --name-only e727438a..origin/oracle/ps02`:
  - `.handover/ps02-build.md`
  - `.handover/ps02-fix1.md`
  - `knowledge/research/2026-12-08-scraper-repo-evaluation.md`
- `grep -n -i -E "crawl4ai|crawlee|impit|browserforge|apify-fingerprint|patchright|stealth"` on the evaluation at origin/oracle/ps02: hits at lines 10, 11, 12, 22, 49, 50, 51, 54, 87, 105, 112, 114, 120, 130, 135, 141, 143, 151, 152, 157, 161-168, 175, 178, 183, 187, 189, 191, 197, 209, 220. No line keeps either tool as kept, optional or a fallback.
- `grep -n -i -E "crawl-delay|429|challenge|5 s"` on the same file: hits at lines 28, 29, 30, 108, 109, 110, 151, 153, 188.
- Grep for AI vendor or assistant names in the three changed files: none.

## Founder said

(nothing)
