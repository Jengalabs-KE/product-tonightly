Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review round 2 finding 1 in the scraper evaluation. Items 2 and 7 and row 2.5 now say the renderer does not meet item 7 and stays off. New item 7a lists the renderer's rules, each with a named test.
Files changed: knowledge/research/2026-12-08-scraper-repo-evaluation.md, .handover/ps02-fix2.md
Wiring files touched: none

Tests run and result:
- `git diff --check 3f83618fc5d1463f7fe974188c2c89b918d930d5`: pass (no output)
- `git diff --name-only`: only the evaluation and this hand-over (checked before the final push)
- `grep -n -i -E "render|browser_allow|playwright|PoliteFetcher" <evaluation>`: run, each hit read (lines 9, 36, 55, 183, 188-197, 206 are the changed ones; the other hits are Crawlee/Crawl4AI trial rows and not about our renderer)

Self-check against the brief:
- Items 2, 7 and row 2.5 say the renderer does not meet item 7 and stays off. Quotes:
  - Item 2 (line 183): "The renderer as the code stands does not meet item 7." ... "It stays off (`[render] browser_allow` empty, no renderer plugged in) until it meets item 7a."
  - Item 7 (line 188): "These rules cover plain fetches only. The browser renderer does not meet them today and stays off until it meets item 7a."
  - Row 2.5 (line 206): "The renderer as the code stands does not meet item 7 and stays off (`[render] browser_allow` empty, no renderer plugged in) until it meets the rules and tests in item 7a."
  - Also fixed line 9 (In short), line 36 (Browser pages row) and line 55 (Playwright row).
- Every Step 2.3 rule is written in item 7a with a test: gap wait (`test_render_waits_for_host_gap`), status/final URL/HTML (`test_render_returns_status_final_url_html`), block-stop incl. challenge HTML (3 tests), other hosts refused (`test_render_refuses_other_hosts`), same-host cap (`test_render_caps_same_host_requests`), fresh context (`test_render_fresh_context_per_page`), no retries (`test_render_no_retry`), plus `test_render_default_off`.
- Allowance stated: the renderer is a named exception to "one at a time, 5 s apart" for its own page load only; one visit counts as one request for the gap; same-host requests capped at 20 per page (marked a design choice). Item 7 is now limited to plain fetches, so the two do not contradict.
- No line says the renderer is covered by the fetcher's rules: line 183 now says only the plain fetch before it is checked. Each grep hit read.
- Item 7 also notes the gap holds only inside one process (finding 2), without further work on findings 2 and 3.

Known limits: Tests named in item 7a do not exist yet (documents only). The cap of 20 is a design choice Nilay should accept or change. The per-host gap for the renderer is only as strong as the fetcher's (one process).
What is left or risky: Nilay's decision on the renderer exception (same-host requests during one page visit).

## Founder said
nothing
