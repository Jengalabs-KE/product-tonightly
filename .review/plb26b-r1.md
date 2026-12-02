# Review plb26b, round 1

Branch `oracle/plb26b` at 535c972 against `main` at 3b27c1240. Reviewer: a fresh session that did not write this code. Model opus, effort high.

Round: 1
Findings: 10
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/sites.py:67 The never-read list matches only the exact hosts it names, so Google Maps on Kenya's own Google domain gets through. `https://www.google.co.ke/maps/place/Jiko` and `https://maps.google.co.ke/?cid=1` both pass `no_parser_site`, and the fetcher fetched them (robots.txt, then the page; probe run on the branch). The same holds for Eventbrite's other country sites (`eventbrite.co.uk`, `.com.au`, `.ie`) and for `g.page`. A place whose website field is a google.co.ke Maps link is fetched by the top-300 re-check and the nightly re-check (`freshness.recheck_url` takes `item.website`; nothing else filters Google). That gets round plan P3 ("never our own scraper of Google") in normal use, with the Maps key at risk. Fix: match Google by name on any country domain (`google.<tld>/maps`, `maps.google.<tld>`, plus `g.page`, `goo.gl/maps`, `maps.app.goo.gl`) and Eventbrite on `eventbrite.<any tld>`. Add a test per country form, and one where a place website goes through `run_top_recheck`.
2. [minor] services/discovery/src/discovery/sites.py:76 `_host` does not strip a trailing dot, so `https://eventbrite.com./e/1`, `https://hustlesasa.com./` and `https://www.meetup.com./x` are not refused. The fetcher fetched both robots.txt and the page. `is_social_host` and `is_held` already do `.rstrip(".")`. Fix: `.rstrip(".")` in `_host` (and in the `_matches` domain), plus a test.
3. [minor] services/discovery/src/discovery/config.py:117 "Off by default" holds only because each config block writes `enabled = false`. A ticketing source with no `enabled` line loads as on: probe on the branch printed `enabled when unset: True`, it was picked by `select("all")`, and `held_hosts()` was empty. The test checks only nairobi.toml, so a second city (built to work worldwide) gets no check. Fix: default `enabled` to false for `adapter == "ticketing"` (or for every PARSER_SITES source), and test a block with the line left out.
4. [minor] services/discovery/src/discovery/sites.py:7 The docstring says the seed list reader refuses never-read sites, but no seed reader was changed. `check_source` reads `seeds` (URL_OPTIONS, line 100) but not `seeds_file` (jsonld.py:145), and `test_the_real_config_loads_and_names_no_never_read_site` does not open `config/seeds/*.txt`. The fetcher still refuses such a URL at fetch time, so this is a doc mismatch with a weaker load check. Fix: read `seeds_file` in `check_source` (or the test), or correct the docstring.
5. [minor] services/discovery/src/discovery/adapters/ticketing.py:178 A listing that answers 304 takes its event links only from the separate `links:` row. If the listing's own row is saved but the links row is not (a crash between the two saves in `read_listing`, or the links row removed on its own), `links()` returns [] on every later night while the listing stays unchanged, and its event pages are never queued again. Nothing is logged. Fix: when the links row is missing, fetch the listing again without conditional headers (or keep the links in the listing's own row). Add a test that deletes the links row.
6. [minor] services/discovery/src/discovery/adapters/ticketing.py:221 `from_sitemap` calls `fetcher.get` directly, so Mookh's sitemap (and each child sitemap) is downloaded and parsed in full every night, with no ETag or hash check. That leaves a gap in "unchanged pages are skipped". The second-run test passes only because it counts `parse_page` calls, which do not cover sitemaps. Fix: send the sitemap through the change checks (keep its lastmod pairs the way the listing links are kept), and count it in the second-run test.
7. [minor] .handover/plb26b-parsers.md:1 The goal is "per-site parsers for more public event sites", but no new site parser was added: Ticketsasa, Mookh and Quicket were already on main (B26b-lite). The hand-over says so and gives a reason (no candidate passed robots.txt plus the terms test). It is a fair reason, but it means the "each new parser" Done-when line is met only vacuously. Fix: Nilay decides whether this part closes with no new site, or whether a candidate list (beyond plan/10 section 6) should be checked.
8. [minor] services/discovery/tests/conftest.py:1 The 80 Postgres tests were run by neither the builder nor this review: this container has no Supabase stack, and `apps/api/scripts/test-db.sh` needs one. `store._forget_pages` (store.py:663) and the new links rows run on Postgres in production. Fix: run `DISCOVERY_TEST_DATABASE_URL=... uv run pytest` on jenga-cloud before merge, and paste the result.
9. [low] services/discovery/tests/conftest.py:87 The no-network guard treats any name that starts with "127." as local (`127.example.com` would be looked up for real). It also leaves `socket.gethostbyname`, `gethostbyname_ex` and `connect_ex` open. No current test uses these. Fix: check for an IP literal with `ipaddress`, and patch the other lookups too.
10. [low] (merge commit 535c972) The merge message names the part's branch `claude/plb26b-parsers-a1-d6jdu4`, against CLAUDE.md rule 8 and decision 146. The orchestrator assigns that branch name; the builder's own commits are clean. Fix: the orchestrator names part branches and merge messages without the vendor name.
Tests: pass
Verdict: fix needed

## Round 1 earned (decision 144 (6))
- Done when, with a test per line: yes, in the review brief. Each line maps to named tests in the hand-over.
- Full tests and lint, output pasted: yes, with result lines. Discovery 214 passed, 80 skipped (Postgres); ingest 26 passed, 4 skipped; ingest ruff clean. Discovery has no lint config; the builder ran ruff on the default rules and on F/E9. The Postgres skips are said openly (finding 8).
- Self-check against the brief, with known limits: yes.

## Checks run by this review (on the branch as it is, this cloud container)
- `cd services/discovery && uv run pytest -p no:warnings`: `214 passed, 80 skipped in 2.62s`. The 80 skips are the Postgres tests (no database here).
- `cd services/ingest && uv run --with pytest python -m pytest -q`: `26 passed, 4 skipped in 0.34s`.
- `uvx ruff check --isolated --select F,E9` on every changed Python file: `All checks passed!`
- No CI was run (CLAUDE.md rule 11).
- Probes (scratch scripts, not committed): URL forms against `no_parser_site` and the fetcher; a ticketing source with no `enabled` line; site-name casing; takedown and source purge of the links rows.

## Done when, line by line
- Each new parser turns its saved fixture page into events that match the schema (test per site): met for the three existing parsers (`test_each_parser_turns_its_saved_page_into_events_that_match_the_schema[...]`). No new parser was added (finding 7).
- An unchanged page is skipped on the second run (test): met for event and listing pages (`test_an_unchanged_site_is_skipped_on_the_second_run[...]`). The sitemap is not skipped (finding 6), and an unchanged listing can stop leading to its events (finding 5).
- Every site switch is off by default and robots.txt is honoured (test): met in the Nairobi config, and robots.txt is obeyed per site. The code default is on (finding 3).
- The top-300 re-check list is built from the places table (test): not changed in this part. The SQLite test passes; the Postgres test was not run (finding 8).
- No network call in tests (test): met (`no_network` autouse, `test_no_network_call_can_happen_in_a_test`), with small holes (finding 9).
- Rule lines: zero caps and the nightly schedule are untouched; no secrets, no personal data, no hard-coded paths, no main changes. Rule 8: see finding 10.

## What held up (attacks that did not work)
Upper-case hosts, userinfo in the URL, `google.com/mapsfoo`, calendar.google.com feeds, redirects into eventbrite.com, a never-read site named as a ticketing `site`, a takedown by domain (the links row goes), a source purge (the links row goes by source_id), a 429 on the listing (the source stops), robots.txt shutting the site or its event pages, and a changed listing (new links kept).
