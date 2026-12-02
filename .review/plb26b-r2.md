# Review plb26b, round 2

Branch `oracle/plb26b` at a2895f8 against `main` at 3b27c1240. Fix read: 9fc685d..a2895f8 (commit 58de992, part fix1). Reviewer: a fresh session that did not write this code. Model opus, effort high.

Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/sites.py:93 The path check compares the raw path text, so a Google Maps URL with a doubled slash or an encoded letter gets through: `https://www.google.co.ke//maps/place/x` and `https://www.google.co.ke/%6Daps/place/x` both return None from `no_parser_site` (probe). Only a forged or odd website field would look like this, and the fix did not add it (the check is from the parsers part). Fix: percent-decode the path and collapse repeated slashes before the prefix check, and add both forms to `test_never_read_sites_are_matched_on_any_country_domain_and_with_a_trailing_dot`.
2. [minor] services/discovery/src/discovery/sites.py:68 Google's newer share links (`https://share.google/...`) are not on the Google list, while `maps.app.goo.gl` and `goo.gl/maps` are. A place website saved as such a link gets its first hop fetched from Google (robots.txt and the redirect). The redirect into google.com/maps is then refused, because every hop is checked again (fetch.py:225), so no Maps page is read. Fix: add `share.google` to the Google hosts, with a test.
Tests: pass
Verdict: minors only

## Round 2 earned (decision 144 (6))
- Done when, with a test per line: yes, in the review brief; round 1 mapped each line to named tests.
- Full tests and lint, output pasted: yes, in `.handover/plb26b-fix1.md`: discovery `234 passed, 81 skipped`, ingest `26 passed, 4 skipped`, ruff F/E9 clean, plus the before-fix run (`14 failed`).
- Self-check against the brief, with known limits: yes (over-blocking of `google.evil.com/maps` named; Postgres not run).

## Earlier blockers and majors
Round 1 had no blocker and one major.
- Finding 1 (major), never-read sites only matched exact hosts: FIXED. `sites.py` now lists `google.*/maps`, `maps.google.*`, `g.page` and `eventbrite.*`; `_matches` reads `.*` as any one- or two-label country ending. Tests: `test_never_read_sites_are_matched_on_any_country_domain_and_with_a_trailing_dot` (14 URL forms), `test_country_domain_matching_does_not_catch_other_pages` (5 forms that must stay allowed), and `test_the_top_300_job_never_fetches_a_place_whose_website_is_google_maps_on_a_country_domain` (through `run_top_recheck`, zero requests). I put the pre-fix `sites.py` back and ran them: 14 failed (13 URL forms, `goo.gl/maps` was already listed, plus the top-300 test), then restored. So the tests catch the bug.
- Finding 2 (minor, same function), trailing dot: fixed in `_host`, covered by four cases in the same test.

## What the fix might have broken (checked, nothing found)
- Only `sites.py` uses the host list (`no_parser_site`, called by `check_source` and the fetcher at fetch.py:247). Nothing else reads `Site.hosts` as plain host names, so the `.*` entries break no other code.
- Still refused: `www.eventbrite.com`, `eventbrite.co.ke`, `events.eventbrite.co.uk`, `eventbrite.com.mx`, `eventbrite.sg`, upper case with two trailing dots, a port, userinfo, a tab after the host, leading and trailing spaces; `google.com/maps`, `/MAPS/`, `/maps?q=`, `/maps/@lat,lng`, `maps.google.com.au`, `google.com.ke/maps`, `g.page/r/...`, `maps.app.goo.gl`.
- Still allowed (as they should be): ticketsasa.com, mookh.com, a Google Calendar feed on calendar.google.com, google.co.ke search, `notgoogle.co.ke/maps`, `myeventbrite.com`, `eventbrite.co.ke.evil.com`.
- Over-blocking is safe-side only (`google.evil.com/maps`, as the builder said).
- Redirects: every hop goes through `_get_one` again (fetch.py:225), so a short link that lands on a Maps or Eventbrite page is refused at that hop.
- The fix touched only `sites.py`, its test file and its hand-over. No `main` change, no workflow change, no secrets or personal data.

## Carried from round 1, not re-counted
Minors 3 to 9 and low 10 of round 1 were left alone, as the fix brief said (they go to OPEN-ITEMS.md). Two are worth repeating for whoever merges:
- Round 1 finding 8: the 81 Postgres tests (now including the Postgres run of the new top-300 test) have still not been run. Run `DISCOVERY_TEST_DATABASE_URL=... uv run pytest` on jenga-cloud before merge.
- Round 1 finding 10 recurs: merge commit a2895f8 names the part branch `claude/plb26b-fix1-a1-lliztp` (rule 8, decision 146). The orchestrator names these branches.

## Checks run by this review (on the branch as it is, this cloud container)
- `cd services/discovery && uv run pytest -p no:warnings`: `234 passed, 81 skipped in 2.50s`, exit 0. The 81 skips are the Postgres tests (no database here).
- `cd services/ingest && uv run --with pytest python -m pytest -q`: `26 passed, 4 skipped in 0.33s`.
- `uvx ruff check --isolated --select F,E9 src/discovery/sites.py tests/test_plb26b_parsers.py`: `All checks passed!`
- The fix's tests against the pre-fix `sites.py`: `14 failed, 6 passed, 1 skipped`.
- A probe of 38 URL forms against `no_parser_site` (scratch script, not committed).
- No CI was run (CLAUDE.md rule 11).
