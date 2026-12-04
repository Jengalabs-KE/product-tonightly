# Review: pex18, round 1

Reviewed: `origin/oracle/pex18` at f208b8326 against `origin/main` (diff `origin/main...origin/oracle/pex18`, 10 files).
Reviewer: a fresh session that did not write this code. Model Opus 5.5, effort high.

Round: 1
Findings: 11
Blockers: 0
Majors: 2
1. [major] services/discovery/src/discovery/adapters/partner.py:246 The settings `feed` may be an absolute path (`/srv/any.json`) or climb out with `..` (`../../x.json`), and the file is read and its rows become listings. Checked: both forms loaded "Read from outside" from a file outside the data dir. The docstring says "a file next to this one". Fix: resolve `s.base / s.feed`, refuse an absolute path, and refuse it unless `resolved.is_relative_to(s.base.resolve())` (or the data dir). Add a test for each form.
2. [major] services/discovery/src/discovery/adapters/partner.py:406 One CSV row with an unclosed quote stops every row after it, and only that one row is reported. Checked: rows "One", `"Two,...`, "Three", "Four" gave only "One", plus the error "row 2: malformed record (unexpected end of data)". "Three" and "Four" were lost with no report. The Done-when line "the good rows load" fails here. Fix: split the text into physical lines first and parse each record on its own (re-join lines only while a quoted field is open, and give up at a set number of lines). Or, when the reader reports `unexpected end of data`, re-read the lines after the bad row. Report every row that is lost. Add a test.
3. [minor] services/discovery/src/discovery/adapters/partner.py:459 The iCal path lets duplicate UIDs through, but JSON and CSV refuse them. Checked: two VEVENTs with `UID:same@x` loaded as two items with external_id `same@x`. The cleaner then gives both the same `Event.id` (`stable_id("evt", source, ext)`), so one event overwrites the other. Fix: run the same `seen` check on the items `from_ics` returns. Report the second one with its VEVENT number and skip it.
4. [minor] services/discovery/src/discovery/adapters/partner.py:298 A JSON or CSV row with only a date (all-day) and no end counts as past from 00:00 on its own day. Checked: a market dated today (3 Dec, run at 09:00) was dropped; tomorrow's loaded. Fix: for an all-day row with no end, test `start + 1 day` against now.
5. [minor] services/discovery/src/discovery/normalise.py:225 A partner's `organiser` value skips the business-name-only withhold rule, because `partner_feed` is in `TRUSTED_ORGANISER_SOURCES`. Checked: `organiser: "Jane Wanjiru"` (a made-up person's name) was kept on the cleaned Event. Judged minor: the trust list pre-dates this part, no partner is live, and the go-live row needs a written agreement. But a ticketing-platform partner would list individual hosts in normal use. Fix before go-live: add a settings flag `organiser_is_business` (default false), and run `privacy.looks_like_organisation` for partner rows when it is false. Make this a gate on the go-live row.
6. [minor] .handover/pex18-build.md:43 (Known limits) The credit does reach the store, though the hand-over says it does not. `writer._event_sources` stores `json.dumps(m.evidence)` in `event_sources.evidence`, and `writer` puts `item.evidence` in `candidates.evidence.where`, so `"credit": "via <partner>"` is kept in both. Also, `dedupe.py:226` merges member evidence with `update`, so a merged item keeps only the last member's credit. Judged: the credit is on every item and stored per source link, which meets this round's goal. A screen cannot show it yet. Fix: correct the note, and add `SourceLink.credit` plus a store column in the follow-up row the builder describes.
7. [minor] services/discovery/src/discovery/adapters/partner.py:438 The VEVENT splitter reads raw lines before unfolding, so a folded line that reads ` BEGIN:VEVENT` or ` END:VEVENT` (leading space) moves where a VEVENT starts or ends. The shared parser unfolds first, so the two disagree. Checked with a forged feed: the events still loaded, but in the wrong order and nested. Fix: run `feeds.unfold` on the text before splitting and numbering.
8. [minor] services/discovery/src/discovery/adapters/partner.py:352 A JSON feed fetched by address that starts with a byte-order mark is refused whole. The fetcher decodes with `utf-8`, which keeps the mark, and `json.loads` rejects it ("Unexpected UTF-8 BOM"). A file feed is fine (`utf-8-sig`). Fix: `text.lstrip("﻿")` before `json.loads`.
9. [low] services/discovery/src/discovery/adapters/partner.py:180 `lat` and `lng` accept "nan" and "inf" (checked: lat came out as `nan`), and the range is not checked. Fix: refuse values that are not finite or are out of range.
10. [low] services/discovery/src/discovery/adapters/partner.py:302 Id value types are not checked: `"id": true` gives external_id "True", and `7` and `7.0` give different ids. A partner that changes number type between exports would get new ids. Fix: refuse booleans, and write a whole-number float as an int.
11. [low] .handover/pex18-build.md:2 The build says it ran on Sonnet. CLAUDE.md rule 4 asks for Opus for feature builds. Confirm the build brief chose Sonnet on purpose.
Tests: pass
Verdict: fix needed

## Round 1 earned (decision 144 (6))

Earned. The build brief had a "Done when" list with a test per case (context pack). The builder ran the tests the diff
touches and pasted the output ("42 passed", and the full discovery suite "403 passed, 81 skipped"). The self-check and
known limits are in `.handover/pex18-build.md`.

## Build "Done when", line by line

- Three made-up partner feeds (JSON, CSV, iCal) load with the right fields: met (`test_json_feed_loads_with_the_right_fields`, `test_csv_...`, `test_ical_...`).
- Every item carries the credit "via [partner]" and source type `partner_feed` with reliability 1.0: met (`test_every_item_carries_the_credit_and_partner_trust`).
- A broken row is reported with its number and skipped, and the good rows load (JSON and CSV; a broken VEVENT): met for the tested cases, not met for a CSV row with an unclosed quote (finding 2). VEVENT numbering checked by probe and correct.
- A bad or missing settings file, or a wrong source type, gives an error and no items: met (11 bad-settings cases, missing file, no option, 4 wrong types).
- The `partner` name is in `REGISTRY`: met (`test_partner_is_in_the_registry`).
- No test makes a network call: met (the suite's network guard, `test_no_test_here_reaches_the_network`).

## What was checked and found sound

- iCal reuses the shared `parse_ics` and `FeedAdapter.from_ics`; the pre-pass only numbers and checks VEVENTs.
- A wrong source type is refused before the settings file is read, and gives no items.
- A feed address goes through the polite fetcher (robots.txt, no login, stops on 401/403/429, CAPTCHA or a login redirect). Never-read sites are refused twice: by `no_parser_site` in the adapter and by the fetcher. A `file:` or other scheme with `://` is refused. `file:/x` without slashes is taken as a missing relative file.
- External ids are unique between partners: `Event.id` and the dedupe key both include the source id.
- No long source text is stored: the description goes only to `_text` (`short_text`, scrubbed), as in the shared feeds.
- Fixtures are made up, with `.example` hosts and no real people, phone numbers or partners. No source was added to any config, no secrets were found and no paths are hard-coded.
- Timezones: the partner `timezone` is used for times with no zone, in both the JSON/CSV and iCal paths. `datetime_format` with `%I %p` and with a date only (all-day) works.

## Tests run (offline, no database, no GitHub Actions)

- `cd services/discovery && timeout 900 uv run pytest tests/test_partner.py -q`: 42 passed.
- `cd services/discovery && timeout 900 uv run pytest tests/test_partner.py tests/test_adapters.py -q`: 58 passed. `test_adapters.py` holds the existing iCal feed adapter and registry tests.
- A probe script, kept outside the repo, read temporary files only. It covered path escape, CSV quoting, all-day rows, nested JSON paths, value types, duplicate UIDs, folded lines, VEVENT numbering, a byte-order mark, and the credit and organiser after cleaning.
