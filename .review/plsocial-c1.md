Check: plsocial targeted, after fix1 (head 2efd615)
Reviewer: opus, high
Result: clean

Scope: findings 1 to 11 of `.review/plsocial-r1.md`, against `git diff origin/oracle/plsocial..HEAD` (two first-parent commits, no merge from main). All 13 changed paths are on the part's list.

Tests run on this Mac (no database, no Docker; the worktree's own venv, with `PYTHONPATH=src` because the package is not installed in it):
- `pytest -p no:warnings` (services/discovery): `238 passed, 80 skipped in 4.40s`. The 80 skips are the Postgres tests (no `DISCOVERY_TEST_DATABASE_URL`). This matches the hand-over.
- `pytest tests/test_social_fix1.py`: `11 passed`.
- `ruff check --select E9,F,B --ignore E501` on the 9 changed Python files: passes, except 2 hits in `tests/test_b26lite.py:332` (B905) and `:475` (B017). Neither line is in the diff, so both were there before.
- I did not rerun the fix1 tests against the starting commit. The hand-over says all 11 failed there. The code supports that: the old scoring rejected a lead for "no date", the old fetcher blocked the Graph hosts, and the old check URL was different.

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
| --- | --- | --- | --- |
| 1. A dateless social lead was rejected for "no date" | blocker | Fixed | `scoring.py:240-242`: `social_lead` skips "no date". `scoring.py:266-267` adds the reason "social lead: a person reads the post" to `always_human`. Covered by `test_dateless_lead_ends_as_queue_with_a_reason_not_reject[facebook,tiktok]` and by `test_social_ig.py:359-360`, which now requires `{"queue"}` plus the reason. All pass. |
| 2. `PoliteFetcher` could not call the API hosts | blocker | Fixed | `fetch.py:51` has `API_HOSTS`. `fetch.py:246-247` takes the API path only for those hosts and only with an `Authorization` header. `fetch.py:131` keeps the three usage headers. `_api_call` (`fetch.py:276-320`) skips robots.txt and keeps the rules on private addresses, opt-outs, held hosts, resting hosts and spacing. It returns a 4xx reply with its body, rests the host after a 429, never follows a redirect and keeps the query string out of the log. `post()` is at `fetch.py:268-274`. Each adapter has a test through `PoliteFetcher` with a fake transport, plus `test_other_hosts_and_robots_rules_still_refused`. All pass. |
| 3. FB and TikTok sources not registered | blocker | Fixed | `adapters/__init__.py:9,27-28` and `__all__`. `nairobi.toml:163-191` adds both sources, `enabled = false`, `venues = []`, tokens by variable name only. `test_b26lite.py:152-154` covers `tiktok_` and checks that both are registered. `test_the_two_new_sources_are_registered_off_by_default_with_no_venues` runs a pipeline dry run with no KeyError and no call. |
| 4. A cancelled or retimed FB event was missed until the weekly full read | major | Fixed | `social_fbtt.py:311` and `:374-385`: one check call fetches the newest post and each upcoming event's id, `updated_time` and `is_canceled`. Their digest goes into the tag, so any change starts a full re-read. `test_event_cancelled_with_no_new_post_is_marked_on_the_next_run` covers a cancellation with no new post: the second run reads 3 calls and marks the event `cancelled`, and the third run costs 1 call. |
| 5. A missing or personal FB/TikTok venue is not remembered across runs | minor | Still open (allowed) | Listed under "What is left or risky" in the hand-over. |
| 6. Secret keys inside venue entries are not refused | minor | Still open (allowed) | Listed in the hand-over. |
| 7. Code 110 flags an account for good, with no guard for a whole run | minor | Still open (allowed) | Listed in the hand-over. |
| 8. The git-diff test fails on the integrated branch | minor | Fixed | Test and `subprocess` import removed from `test_social_ig.py`. The suite passes. |
| 9. The README covered Instagram only, and the lead line was wrong | minor | Fixed | `README.md:140-141` (FB, TikTok), `:145` (lead line, now true), `:157` (fetcher rules), `:159` (token variable names). |
| 10. "s" where Meta means minutes | low | Fixed | `social_ig.py:357`. |
| 11. Vendor branch prefix in a test; feature builds ran on Sonnet | low | Fixed (string) / still open (launch choice) | The string went with the removed test. A case-insensitive grep for the vendor name in the social adapters, social tests and `fetch.py` finds nothing. fix1 also ran on Sonnet: that is the orchestrator's launch choice, and the hand-over notes it. |
| N1. A TikTok POST skips the night budget | minor | New | `budget.py:92-98`: `BudgetedFetcher` wraps only `get`. `post` reaches the inner fetcher through `__getattr__`, so a TikTok `video.list` call is not counted in `fetches` and does not stop when the source's budget or time window is spent. The source is off and zero-spend, so this is not a blocker. Fix (budget.py is outside fix1's list): add `post()` to `BudgetedFetcher` with the same `check()` and count. |
| N2. One 429 rests an API host for 24 hours for every source that uses it | low | New | `_api_call` calls `_check_pushback` on a 429 (`fetch.py:311-312`), which rests the whole host (for example `graph.facebook.com`, shared by Instagram Business Discovery and the FB Page source) for at least 24 h. This is cautious, not unsafe. Meta reports most of its limits as a 400 with a code, which the adapters read themselves. |

Minors and lows left: 5, 6, 7 (allowed by the fix1 brief, listed in its hand-over), N1 (minor, new) and N2 (low, new). The hand-over's known limits also stand: the Graph field-expansion URL with raw braces and the Page events edge have only been tested against made-up replies.

Verdict: no blocker or major left open, and no new one. Findings 1 to 4 are fixed, each with a test that passes here.
