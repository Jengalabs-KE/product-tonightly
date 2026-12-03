Status: finished
Model and effort I ran as: sonnet, medium (the brief's header; repo rule 4 says Opus for feature builds, launch choice noted)
What I did: Fixed findings 1 to 4 (blockers and the major) and minors 8, 9, 10, 11, each with a test that fails on the starting commit ce22677 and passes now.
The fetcher now carries the three API hosts (token calls only, no robots.txt, usage headers kept, 4xx body returned, `post` added); the two sources are registered and off; dateless social leads queue; a cancelled Page event is caught by the one-call check.
Files changed:
- services/discovery/src/discovery/fetch.py
- services/discovery/src/discovery/scoring.py
- services/discovery/src/discovery/adapters/__init__.py
- services/discovery/src/discovery/adapters/social_fbtt.py
- services/discovery/src/discovery/adapters/social_ig.py
- services/discovery/config/cities/nairobi.toml
- services/discovery/README.md
- services/discovery/tests/test_social_fix1.py (new)
- services/discovery/tests/test_social_ig.py, test_social_fbtt.py, test_b26lite.py
- services/discovery/tests/fixtures/social/fbtt/fb_newest_post.json
- .handover/plsocial-fix1.md
Wiring files touched: services/discovery/src/discovery/adapters/__init__.py (import, two REGISTRY lines, `__all__`); services/discovery/config/cities/nairobi.toml (two sources, `enabled = false`, `venues = []`).
Tests run and result:
- `cd services/discovery && pytest -p no:warnings` (no `uv` on this Mac; I used a venv inside the worktree with the project's pinned deps): pass. `238 passed, 80 skipped in 4.37s`. The 80 skips are the Postgres tests (no `DISCOVERY_TEST_DATABASE_URL`). Start of work: `227 passed, 80 skipped, 1 failed`; the one failure was the git-diff test, which finding 8 removes.
- `tests/test_social_fix1.py`: `11 passed`; against the source of ce22677 all 11 fail (shown by running them with `PYTHONPATH` pointing at a `git archive` of that commit's `src`).
- `ruff check --select E9,F,B --ignore E501` on fetch.py, scoring.py, adapters/__init__.py, social_ig.py, social_fbtt.py, test_social_fix1.py, test_social_ig.py, test_social_fbtt.py: `All checks passed!`. On test_b26lite.py ruff reports 2 B-rule hits (lines 332, 475) that are in the file as it was at ce22677 (not my lines); adapters/feeds.py has one B023 (not changed by me).
- No CI, no Docker, no real Meta or TikTok call.

| Finding | Change | Test |
| --- | --- | --- |
| 1 blocker | `social_lead` items skip the "no date" reject and get the reason "social lead: a person reads the post"; decision is queue | `test_dateless_lead_ends_as_queue_with_a_reason_not_reject[facebook]`, `[tiktok]`; `test_social_ig.py::test_leads_run_through_the_whole_pipeline` (now requires exactly "queue" for Instagram) |
| 2 blocker | `fetch.py`: API host allow-list used only by calls with an Authorization header; no robots.txt; no redirects, no cache; 3 usage headers kept; 4xx body returned; 429 rests the host; `post()` and `post_transport` added | `test_facebook_over_politefetcher_...`, `test_facebook_full_read_over_politefetcher_...`, `test_tiktok_over_politefetcher_...`, `test_instagram_over_politefetcher_...`, `test_a_post_works_under_the_same_rules_as_get`, `test_other_hosts_and_robots_rules_still_refused`, `test_an_api_call_is_never_redirected_and_the_token_is_not_logged` |
| 3 blocker | import, 2 REGISTRY lines, `__all__`, 2 sources (off, `venues = []`); b26lite Meta check covers `tiktok_` | `test_the_two_new_sources_are_registered_off_by_default_with_no_venues` (pipeline dry run for both, no KeyError, no call); `test_b26lite.py::test_default_config_has_every_ticket_site_off_and_zero_spend`; the two lead tests above run the pipeline per platform |
| 4 major | one check call `/{page}?fields=posts.limit(1){id},events.time_filter(upcoming).limit(N){id,updated_time,is_canceled}`; newest post plus a digest of the events goes in the tag | `test_event_cancelled_with_no_new_post_is_marked_on_the_next_run` (cancelled, same newest post: second run reads again and marks `cancelled`; third run is one call) |
| 8 minor | git-diff test and its `subprocess` import removed | the suite |
| 9 minor | README covers Instagram, Facebook Page and TikTok, the token variable names, and the fetcher rules; the lead line is corrected; the old "one code change still needed" paragraph is replaced | quoted below |
| 10 low | "access returns in N minutes" in social_ig.py | covered by the existing rate-limit tests (they check "stopped: rate limit") |
| 11 low | the `claude/plsocial-ig` string left with the removed git-diff test; no vendor name in any test, comment or config I touched | `grep -rn claude` on the social adapters and social tests prints nothing |

README lines quoted:
- "A lead has no date, so it is flagged `social_lead` and always goes to the review queue with the reason "social lead: a person reads the post". It is never auto-published and never rejected for having no date (it is still rejected for the other hard rules, such as a missing title or a place outside the city)."
- "The official API hosts `graph.facebook.com`, `graph.instagram.com` and `open.tiktokapis.com` are allowed only for a call that carries an `Authorization` header ... Every other host, and every social page, is refused as before."
- Token variables: `PLANSY_IG_DISCOVERY_TOKEN`, `PLANSY_IG_DISCOVERY_USER_ID`, `PLANSY_IG_TOKEN_<VENUE>`, `PLANSY_FB_TOKEN_<VENUE>`, `PLANSY_TIKTOK_TOKEN_<VENUE>`.

Self-check against the brief:
- Dateless lead from each platform ends as queue with a reason: Facebook and TikTok by `test_dateless_lead_ends_as_queue_with_a_reason_not_reject`, Instagram by `test_leads_run_through_the_whole_pipeline`; each runs `pipeline.run` as a dry run.
- Over `PoliteFetcher` with a fake transport, host allowed, usage header seen, 400/401 body with the token error read as token, POST works: one test per adapter plus `test_a_post_works_under_the_same_rules_as_get`. TikTok has no usage meter in the adapter, so for TikTok the test checks that the three headers survive the fetcher, and that a 429 rests the host.
- A non-listed host is still refused, robots rules still hold: `test_other_hosts_and_robots_rules_still_refused` (page hosts refused with and without a token; `graph.facebook.com` without a token refused; a robots Disallow still blocks another host; no request ever left for a social host).
- Both sources in REGISTRY, off, `venues = []`, a run with them present does not raise: `test_the_two_new_sources_are_registered_off_by_default_with_no_venues`, plus `test_b26lite.py` (covers `tiktok_`).
- Facebook event cancelled with no new post is marked on the next run: `test_event_cancelled_with_no_new_post_is_marked_on_the_next_run`.
- README covers all three sources and the lead line is true: quoted above; the lead line is backed by the pipeline tests.
- The old reject-accepting test now requires "queue"; the git-diff test is gone: the suite passes.
- No file outside the list changed: `git diff --stat ce22677..HEAD` lists only paths in the list (checked below the table in my last command; `.venv` is git-ignored).
- Hand-over `Status: finished` and pushed: this file.

Known limits:
- `post_transport` is a new optional field on `PoliteFetcher`; existing code that builds a `PoliteFetcher` with only `transport` is unaffected. The API path spaces calls by `min_interval` (5 s default), the same as other hosts: 400 Instagram calls take about 33 minutes. A shorter interval for these hosts is a choice for Nilay and was not made.
- The check call URL uses raw `{}` braces as in Meta's docs; the real Graph API was not called, so how it handles them is not confirmed.
- Meta's Page events edge (and the `updated_time` field on events) is still unchecked against a real team Page (plan/10 marks it [U]); the test is against made-up replies.
- A Facebook event that Meta cancels without changing `updated_time` or `is_canceled` in the check reply would still wait for the weekly full read.
- Authorization-based allow-list: any caller that sends an Authorization header to these three hosts is let through; only the social adapters do, and the stricter check (a named caller) was not added.

What is left or risky:
- Findings 5 (flag a missing or personal Facebook/TikTok venue across runs), 6 (refuse secret keys inside venue entries) and 7 (code 110 flags for good; guard when every account is refused in a row) are NOT done. Nothing blocks them; all are minor and in files this part may touch.
- Next launches for fix parts on Opus (rule 4), as Review 1 noted.
- Meta App Review, TikTok review and the venue Connect step (B20) are still needed before any real token exists.
Blocked on (only if blocked): n/a

## Founder said
nothing
