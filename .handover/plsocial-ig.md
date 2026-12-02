Status: blocked
Model and effort I ran as: Sonnet 5.5 (sonnet), high

Blocked on: one old assertion in a file I may not touch. `services/discovery/tests/test_b26lite.py` line 151,
`test_default_config_has_every_ticket_site_off_and_zero_spend`, says "no adapter fetches Instagram or Facebook":
`assert not any(k.startswith(("ig_", "fb_", "instagram", "facebook")) for k in REGISTRY)`.
The brief tells me to register `ig_business_discovery` and `ig_connected` in REGISTRY, so that assertion now fails.
It passes on main (it fails only because of this part). That file is not on my list, so I did not change it.
Exact fix (one line, line 151): replace it with
`assert not any(k.startswith(("fb_", "instagram", "facebook")) for k in REGISTRY) and {k for k in REGISTRY if k.startswith("ig_")} <= {"ig_business_discovery", "ig_connected"}`
I tried that edit locally, then reverted it: with it the whole suite is green (214 passed, 80 skipped; the only other
red was my own diff-stat test, which correctly flagged the stray edit). Everything else in this part is done and pushed.

What I did:
- `social_ig.py`: `IgBusinessDiscoveryAdapter` (official Business Discovery call, one per account) and `IgConnectedAdapter` (a venue's own posts); captions become event leads (pre-filter) or venue-change leads (opening, move, pop-up, closure); registered as `ig_business_discovery` and `ig_connected`.
- Both are `enabled = false` in config, read tokens by env-var NAME only (header, never URL), obey rate-limit headers, newest-post check, business accounts only. README section "Social sources".
- 34 tests on made-up recorded answers (`tests/fixtures/social/ig/`), including a dry run through `pipeline.run`.

Files changed:
- services/discovery/src/discovery/adapters/social_ig.py (new)
- services/discovery/src/discovery/adapters/__init__.py
- services/discovery/config/cities/nairobi.toml (two sources, off)
- services/discovery/config/seeds/nairobi-ig-accounts.txt, nairobi-ig-connected.txt (new, no real handles)
- services/discovery/tests/fixtures/social/ig/*.json (new, 8 made-up files)
- services/discovery/tests/test_social_ig.py (new)
- services/discovery/README.md
- .handover/plsocial-ig.md

Wiring files touched: adapters/__init__.py (REGISTRY and `__all__`); config/cities/nairobi.toml (two off sources). config.py: none (the generic `options` already carry everything).

Tests run and result:
- `cd services/discovery && uv run pytest -p no:warnings` -> `1 failed, 214 passed, 80 skipped in 2.35s` (the one failure is the test_b26lite line above; the 80 skips are the Postgres tests, which need DISCOVERY_TEST_DATABASE_URL).
- `uv run pytest tests/test_social_ig.py -p no:warnings` -> `34 passed in 0.30s`.
- Lint: README names no lint step and `pyproject.toml` has no linter. I ran `uvx pyflakes` on social_ig.py and test_social_ig.py: no output (clean).

Self-check against the brief:
- New posts become RawItems with source, URL, licence, fetched_at: `test_social_ig_newest_posts_become_raw_items` checks each field; `test_items_go_through_the_pipeline_shapes` and `test_leads_run_through_the_whole_pipeline` run them through normalise and a dry-run pipeline (all end up queued or rejected, never published).
- Unchanged account costs one call, yields nothing: `test_unchanged_account_costs_one_call_and_yields_nothing_new` (state file; exactly one more call); `test_a_dry_run_remembers_nothing`.
- Rate limit at its limit stops with a logged reason: `test_rate_limit_header_at_its_limit_stops_the_run` (three header shapes, incl. regain-access), `..._error_body_and_429_and_pushback_...`, `test_rate_limit_below_the_line_keeps_going`; the second account is never called and no exception.
- Personal account flagged and never read: `test_personal_account_listed_is_flagged_not_reachable_and_never_read` (zero calls), `..._in_the_file`, `test_account_meta_refuses_is_flagged_once_and_never_called_again`.
- No token: skipped with plain reason; default off: `test_off_by_default_and_no_token_skips_with_a_plain_reason` (both real config and fixture config; `select("all")` excludes both; reason names the variables, never a value). Token never in URL, items, state or errors: `test_token_travels_in_a_header_never_in_the_url_or_output`.
- Opt-out dropped by collect(): `test_opted_out_venue_posts_are_dropped_by_collect`; a handle opt-out is not even called (`test_opted_out_handle_is_not_even_called`), and every item carries `fields.instagram` (`test_every_item_carries_the_handle...`); connected venue: `test_connected_opt_out_venue_is_dropped`.
- No file outside the list changed: `test_git_diff_stat_only_touches_allowed_paths` (runs only on this part's own branch) passes; `git diff --stat 12413b1..HEAD` shows only the files above.
- Hand-over pushed: this file.

Known limits:
- Cannot run live with the current `fetch.py` (off my list). It refuses `graph.facebook.com` and `graph.instagram.com` (social-host block), keeps only etag, last-modified and retry-after headers (so `X-App-Usage` is lost), and raises on a 4xx without the body (so "personal account" and "token expired" answers cannot be told apart from other errors). The adapters are written against the `Response` shape; tests use a stub. A real run needs those three changes first (see below).
- Meta field names, error codes (110, subcode 2207013 for "not a business account"; 190 token; 4, 17, 32, 613 rate), API version `v23.0` and `Authorization: Bearer` on the Graph API are written from the docs and memory, not checked against a real call. Confirm in the first live dry run; `api_version`, and the code sets at the top of social_ig.py, are easy to change.
- Pre-filter is applied inside the adapter: a caption that is not about an event or a change produces no RawItem (counted as `filtered`). Reading "new posts become RawItems" strictly would emit all.
- Without a model reading (zero spend), event leads are title-less ("Possible event announced by <venue> on Instagram") with no date; a person reads the post link. With an extractor set, its model-read events replace the lead.
- The newest-post state is a JSON file under `var/social/` (ids and times only), because `store.py` is off limits; it is written before the rest of the pipeline finishes. A crash after the read loses those posts' leads.
- Not built here (not asked): `fb_page_connected`, `tiktok_connected`, hashtag search, the "Connect Instagram" step on the venue page, token storage in the API's secrets.
- 5 s minimum gap per host in the fetcher means 1,000 accounts take about 83 minutes per pass.

What is left or risky:
1. test_b26lite.py line 151: the one-line change above (Mac or orchestrator).
2. `fetch.py`: add `graph.facebook.com` and `graph.instagram.com` as an official-API allow-list in `is_social_host`/`_get_one` (skip robots.txt for them), add `x-app-usage` and `x-business-use-case-usage` to `KEEP_HEADERS`, and let a 4xx from those two hosts return its `Response` (with body) instead of raising `FetchError`.
3. Nilay: Meta app and App Review steps (plan/10 section 13 steps 1 to 4); then set `PLANSY_IG_DISCOVERY_TOKEN` and `PLANSY_IG_DISCOVERY_USER_ID` on the server, fill `config/seeds/nairobi-ig-accounts.txt` (business handles only), set `enabled = true`, dry-run first.
4. `services/discovery/tests/fixtures/config/cities/nairobi.toml` (the fixture copy of the city config) does not list the two sources; no test needs them there.

## Founder said
nothing
