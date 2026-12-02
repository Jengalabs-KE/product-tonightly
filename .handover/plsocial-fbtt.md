Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `FbPageConnectedAdapter` (Page events become dated event items; posts become leads) and `TikTokConnectedAdapter` (video captions become leads) in one new file, `social_fbtt.py`. Both are off by default, read the venue token by env-var name only, and read rate-limit headers and obey them. A newest-post check means an unchanged account costs one call. 13 new tests use saved, made-up replies.
Files changed:
- services/discovery/src/discovery/adapters/social_fbtt.py (new)
- services/discovery/tests/test_social_fbtt.py (new)
- services/discovery/tests/fixtures/social/fbtt/*.json (new, 10 files)
- .handover/plsocial-fbtt.md
Wiring files touched: none
Tests run and result:
- `cd services/discovery && uv run pytest -p no:warnings`: pass. `194 passed, 80 skipped in 2.17s`. On the base commit it was `181 passed, 80 skipped`, so +13 are mine. The 80 skips are the Postgres tests (no `DISCOVERY_TEST_DATABASE_URL` here), the same on the base.
- `uv run pytest tests/test_social_fbtt.py`: `13 passed`.
- README names no lint command and `pyproject.toml` has no ruff config. I ran `uv run ruff check --select E9,F,B --ignore E501` on both new files: `All checks passed!`.
- No CI and no Docker database tests (rule 11; no store package changed).
Self-check against the brief:
- Page event becomes a RawItem with start, venue, source URL and licence: `test_fb_page_event`. It checks start/end times, `venue_name`, the `facebook.com/events/<id>` URL, licence `venue-connected-facebook`, and that a cancelled event is marked, a past one is dropped and a recurring one expands to its upcoming dates only.
- TikTok caption with a date and place becomes a lead, one with none is dropped by the pre-filter: `test_tiktok_caption` (karaoke caption kept; sunset caption dropped; `stats["filtered"] == 1`). FB posts behave the same: `test_fb_posts_become_leads_and_chatter_is_dropped`. Lead = short title, time posted, link, flags `social_lead` + `date_missing`. The place is the connected venue's name. The caption text is not stored.
- Rate-limit or expired-token reply stops that venue with a logged reason, no crash: `test_token_expired` (Meta 190 reply, a fetcher that raises on 401, TikTok `access_token_invalid`; the next venue is still read; reason is in `errors` and in the log). `test_rate_limit_stops_the_source_without_a_crash` (Meta code 4, fetcher 429, TikTok `rate_limit_exceeded`: the whole source stops, the next venue is not called). `test_usage_headers_are_obeyed_before_the_platform_says_no` (X-App-Usage at 85% stops calls; calm meters do not; `estimated_time_to_regain_access` stops). `test_a_broken_reply_does_not_crash`.
- No token: skipped with a plain reason: `test_off_by_default` (source switched off; no token; no venues; TikTok no token; zero calls made in all of them; a token placed in config or in `token_env` is refused). Also `test_personal_accounts_are_never_read` (not marked business: "not reachable", no call; Meta saying the account does not exist: same flag).
- Opted-out venue's items dropped by collect(): `test_opt_out` (an event at an opted-out place is dropped and listed in `dropped`; the rest comes through; a connected venue that opts out loses every item, FB and TikTok).
- Unchanged account costs one call: `test_unchanged_account_costs_one_call` (3 calls, then 1; a new post means a full read; a week later a full read anyway). The token stays out of URLs, stored page memory and errors: `test_token_only_in_the_header`.
- No file outside the list changed: `git status --short` before commit showed only the three new paths above; `git diff --stat 12413b1..HEAD` lists 13 files, all inside the allowed list (the adapter, the test, 10 fixtures, this hand-over); a name check for anything outside the list printed nothing. I did not add a permanent test for it: it would fail as soon as the Mac merges other parts.
- Hand-over says `Status: finished` and is pushed: this file.
Known limits:
- Meta's Page events edge was not re-checked by plan/10 (404 on 30 Nov, marked [U]). The adapter reads `/{page_id}/events` as the plan expects. Test with a team Page before promising it.
- TikTok `video.list` is a POST in TikTok's docs, but `Fetcher` has only `get`. The adapter uses `fetcher.post(url, headers=..., json_body=...)` if it exists and otherwise skips the venue with the reason "this fetcher cannot send POST yet". So TikTok cannot run live until the fetcher change below is made. Tests use a fake fetcher that has `post`.
- One page of events and one of posts per venue (`limit`, default 25); TikTok one page of up to 20 videos. No paging yet.
- The newest-post check watches posts only. An edited or cancelled Page event with no new post shows up at the weekly full read (`full_read_days`, default 7).
- A lead has no start time (`date_missing`); a human or the model reader fills it in later. I did not call the model reader (zero spend).
- Over the real PoliteFetcher, a 400 reply (for example an expired token) arrives as a plain "HTTP 400" error with no body, so the reason is generic ("the call failed") instead of "token expired". See change 3 below.
What is left or risky:
Wiring needed from other parts, none made here (all exact):
1. `adapters/__init__.py` (owned by plsocial ig). Add the import and two REGISTRY lines:
   `from .social_fbtt import FbPageConnectedAdapter, TikTokConnectedAdapter`
   `"fb_page_connected": FbPageConnectedAdapter,  # a claimed venue's own Facebook Page: events and posts (off by default)`
   `"tiktok_connected": TikTokConnectedAdapter,  # a claimed venue's own TikTok videos (off by default)`
   and add both class names to `__all__`.
2. `config/cities/nairobi.toml` (config owner). Two sources, both off, no venues until a venue connects:
   ```
   [[sources]]
   id = "fb_page_connected:nairobi"
   adapter = "fb_page_connected"
   source_type = "claimed_venue"
   licence = "venue-connected-facebook"
   risk_tier = "low"
   onboarded = false
   cadence = "nightly"
   enabled = false
   # Each venue: { id, name, page_id, token_env = "PLANSY_FB_TOKEN_<VENUE>", account_type = "business", area }
   # token_env is the NAME of an environment variable. Never put a token here.
   venues = []
   usage_stop_pct = 80
   full_read_days = 7

   [[sources]]
   id = "tiktok_connected:nairobi"
   adapter = "tiktok_connected"
   source_type = "claimed_venue"
   licence = "venue-connected-tiktok"
   risk_tier = "low"
   onboarded = false
   cadence = "nightly"
   enabled = false
   # Each venue: { id, name, open_id, token_env = "PLANSY_TIKTOK_TOKEN_<VENUE>", account_type = "business", area }
   venues = []
   full_read_days = 7
   ```
   Check that `cadence`, `risk_tier` and `onboarded` are accepted exactly as the other sources use them. If a `social_hosts` allow-list needs a config field, that is change 3.
3. `fetch.py` (not mine, three changes, found while reading it; without them the real PoliteFetcher cannot carry these calls):
   a. `is_social_host` blocks `graph.facebook.com` (any `facebook.com` host). Give the official API hosts `graph.facebook.com` and `open.tiktokapis.com` a narrow allowance for adapters that read them with a venue token. Keep pages blocked. `open.tiktokapis.com` is not blocked today (it is not under tiktok.com), but `graph.facebook.com` is.
   b. `KEEP_HEADERS` keeps only etag, last-modified and retry-after. Add `x-app-usage`, `x-page-usage` and `x-business-use-case-usage`, or the adapter never sees Meta's usage meter. The adapter reads them from `Response.headers`, lower-case keys.
   c. For these two API hosts, return a 400 body to the caller instead of raising "HTTP 400", so the adapter can tell "token expired" (code 190) from other errors. Also add `post(url, headers=None, json_body=None) -> Response` to `PoliteFetcher` with the same rules as `get` (it is needed by TikTok `video.list`; the adapter calls it by that name).
   Also: `robots.txt` for `graph.facebook.com` and `open.tiktokapis.com` should not be consulted for token-authenticated API calls.
4. Meta App Review, the TikTok app review and the venue "Connect" step (B20) are still needed before any real token exists; nothing here calls either platform.
Blocked on (only if blocked): n/a

## Founder said
nothing
