Status: finished
Model and effort I ran as: sonnet, medium
What I did: Rewrote plan/18 to follow DECISIONS #46: Google Maps public pages, TikTok Creative Center and Instaloader now have source rows (2a, 2b, 2d), a guardrail table (new 2e), by-area rows (section 3) and plan rows (2.14). Removed the lines that said these were forbidden, never built or Nilay's own lane. Fixed the two round 1 majors and several minors.
Files changed: plan/18-free-source-plan.md, .handover/ps01-fix46.md
Wiring files touched: none
Tests run and result: `git diff --check origin/oracle/ps01...HEAD`: pass (no output). `grep -nEi "never built|no tiktok trend|own lane|repo rule 1|repo rule 2|do not build on|no free, lawful|Do not use.\*\* beyond|daily, inside" plan/18-free-source-plan.md`: no matches.
Self-check against the brief:
- Three rows with all columns and every #46 guardrail: 2a (Google), 2b (Google rating), 2d (TikTok, Instaloader), and 2e table lists each guardrail per source (source tag, provenance, kill switch, slow rate and back-off, stop on CAPTCHA/block/login, takedown 24h, freshness alert, LICENSE, AGPL).
- By-area: section 3 second table covers all ten area rows for the three sources, every cell "not measured"; the measuring step is named for each; TikTok stated as country or city level.
- Kenya on TikTok: stated as "not checked". Logged-out fetch loaded only menu and log-in button, no country list (grep "Kenya" lines 32, 133, 209, 224, 348).
- No line says the three are forbidden, not built or Nilay's own lane: grep above is empty.
- Majors: hashtag refresh now hourly for a fixed 30 tags with Meta's re-query quote (and 2.12 row updated); rate limit now the app-level formula with quote, plus sizing rule.
- Also fixed minors/lows: Meta surveillance quote (3), D3 rule-2 wording (4), Luma/Wikidata moved to "free once yes" (5), Embed Player (7), gap 5 lists all unread terms (9), Google Maps logo wording (10).
Known limits:
- Google Maps terms read via a page reader summary (partial). Instagram Terms of Use did not load [not checked]. Google Earth terms not read.
- Licences of Playwright, Crawlee, Crawl4AI are cited from the ps02 note [2nd]; Instaloader's MIT read on its GitHub README.
- The Instagram seed file has no active accounts, so the Business Discovery sizing is a rule, not a number. Real app user count must be read from the Meta dashboard.
- Not fixed (not asked): review minors 6 (14-day events check vs D5), 8 (honest name tag note), 11 (Overture credit optional). Source tags `gmaps_public`, `tiktok_cc`, `ig_own_account` are my proposed names.
What is left or risky: Nilay should confirm whether Kenya shows on the TikTok page in a normal browser. Google API key suspension risk (D2) is noted in section 1.

## Founder said
nothing
