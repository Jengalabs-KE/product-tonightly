# Hand-over: pdebr rev1 (review round 1)

Status: finished
Model and effort: opus, effort high

Reviewed `git diff origin/main...origin/oracle/pdebr` (head 6c8c9556, base 9c124f40) and `.handover/pdebr-build.md`.
Report: `.review/pdebr-r1.md`. Verdict: **fix needed**. 9 findings: 0 blockers, 3 majors, 5 minors, 1 low.
Tests: pass. Report only; nothing was fixed. No live Eventbrite call and no Eventbrite web page was read.

## Round 1 earned? (decision 144 (6)): yes
- "Done when" with a test per case: the build brief itself is not in the repo (the only pdebr file on the
  branch is the build hand-over). I judged it from the hand-over's self-check instead. That self-check maps
  every case in the goal to a named test in `tests/test_eventbrite.py`, and all of those tests exist.
- Pasted output of the touched tests: present ("164 passed, 21 skipped in 2.48s", plus the full offline
  suite, "621 passed, 93 skipped").
- Self-check and known limits: both present.

## Tests I ran (services/discovery, no database, no Docker, no GitHub Actions)
- `uv sync` (ok)
- `timeout 900 uv run pytest tests/test_eventbrite.py tests/test_adapters.py tests/test_plb26b_parsers.py
  tests/test_store_freshness_takedown.py tests/test_social_ig.py tests/test_social_fbtt.py tests/test_social_fix1.py`
  (run with `-p no:warnings`, because the repo's `addopts = -q` hides the summary under `-q`):

      164 passed, 21 skipped in 1.02s

  This matches the builder's count. The skips are the Postgres variants.

Database tests the builder owes (NOT run here, server gate):
- `supabase/tests/pdebr_eventbrite_source_test.sql` (pgTAP, 4 checks), after the migration.
- `DISCOVERY_TEST_DATABASE_URL=... uv run pytest tests/test_eventbrite.py` (the Postgres variants: paused and
  purged, planted values, partial reply, re-check cancelled, re-check without a token or when purged,
  takedown by url, organiser and venue, purge-source).
- `tests/test_store_freshness_takedown.py` on Postgres (the `freshness.py` branch moved).

## Each rule judged
- Goal, nothing extra: holds. Listed IDs only, official API only, ships off, and the row is paused.
  `sites.py` is unchanged and eventbrite.* stays "never read".
- Empty list, no token, `enabled = false`, paused, opted out: holds for the nightly run. `city.select` drops
  disabled sources, the pipeline drops `stopped` and purged sources, and the adapter checks off, no token
  and an empty list. It does NOT hold for re-checks: config off still calls the API (finding 1).
- Token only in `Authorization`, never logged: holds. The fetcher log drops the query and never has
  headers, and the adapter and re-check errors cut the token out.
- Only `www.eventbriteapi.com` added: holds. eventbrite web pages are still refused, with or without a
  token. The ticket link check and the re-check fallback hit `sites.py` and are refused before any network
  call.
- At least 5 s between calls: holds for runs. Re-checks rely on the fetcher's `--min-interval`, which can be
  set lower (finding 6).
- Call cap, `Retry-After` and rate headers, stop on 401/403/429, bounded pages: hold for runs. Re-checks do
  not stop on 401/403, ignore the rate headers and have no cap (finding 2).
- A partial or error reply never marks events gone: holds, because nothing in the pipeline marks unseen
  events gone. The adapter's `complete` state is unused (finding 9).
- Fields kept and dropped: holds. Only the four needed expansions are asked for, and the description,
  logo, attendees and orders are never asked for or kept. Phones and emails are scrubbed from the title,
  venue and address. The organiser is kept only when `looks_like_organisation` says so, because the
  ticketing source type is not trusted. Private-home venues are a gap (finding 7).
- Nairobi only, online-only rejected: holds. Coordinates must be in the box; with no coordinates, the venue
  city must be Nairobi and the country KE. `online_event` and a missing venue are both dropped.
- Provenance (source tag, event ID, link, licence class, credit "Eventbrite", fetch time): holds. It is in
  the raw fields and in the evidence.
- Re-checks use the API, never the web page: holds. Cancelled leaves the feeds with a 7-day page. Moved
  time, venue or online goes to a person. 404/410 means removed and goes to a person. Sold out gets a
  label. All of this matches the README. Merged events lose their other source's re-check (finding 3).
- Takedown (url, venue, organiser) and purge-source, with no revival: holds for url, venue, business
  organiser and purge (tests pass). A withheld person-name organiser does not hide existing items
  (finding 8).
- Shared `fetch.py`: refusing an API host asked without a token is safe for every caller. `pipeline.py`'s
  link check catches `Blocked`; `pages.py`, `base.py`, `ticketing.py` and `seedprobe.py` surface it as a
  `FetchError`, just as they already do for social hosts. The TikTok adapter always sends a token, and
  `post()` already required one.
- Shared `freshness.py`: for items without an Eventbrite link, the re-indented path is line-for-line the
  old one. `recheck_event` returns None for non-Events and for Events without an Eventbrite link.
- Migration row against the writer: the writer looks up by `key`, finds `eventbrite:nairobi` and leaves
  `paused` alone, so no second row is made. The handle and the config id match. There is an ordering risk
  if the code runs before the migration (finding 4).
- Privacy in git: fixtures are made up and hold no secrets. `approved_by` invites real names into the
  config (finding 5).
- No `main` changes, no workflow changes, and no vendor mention in the diff: holds.
- Plan 19 item 2.6 and the free-source verdict ("do not use, except organisers who connect their own
  account"): this build reads approved IDs with Nilay's own token, which the review brief says is the
  founder's free-source order under DECISIONS #46. It ships off until the terms are read. Holds, with that
  note.

## Founder said

(nothing in this session)
