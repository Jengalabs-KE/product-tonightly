Status: finished
Model and effort I ran as: Sonnet, high
What I did: Added PartnerFeedAdapter (adapters/partner.py), driven by a JSON settings file (partner, format json|csv|ical, location file or URL, kind, fields map, optional records_path, licence).
It maps rows only through `fields`, scrubs text, drops person-like organisers, reuses the iCal reader from feeds.py, and credits every item "via <partner>" with source type partner_feed.
Registered it as "partner"; added three made-up feeds with settings and tests/test_partner.py.
Files changed: services/discovery/src/discovery/adapters/partner.py (new); services/discovery/src/discovery/adapters/__init__.py; services/discovery/tests/test_partner.py (new); services/discovery/tests/fixtures/partner/* (6 new files); .handover/pex18-build.md
Wiring files touched: services/discovery/src/discovery/adapters/__init__.py (allowed)
Tests run and result: `uv` is not installed on this Mac, so I ran the same suite in a scratch venv (Python 3.13, pytest, tzdata, psycopg, trafilatura at the pinned versions): `PYTHONPATH=src python -m pytest` in services/discovery: pass, "396 passed, 81 skipped" (skips are postgres tests). tests/test_partner.py alone: 36 tests, all pass.
Self-check against the brief:
- Three feeds load with right fields: test_json/csv/ical_feed_loads_with_right_fields.
- Source type partner_feed, trust 1.0, credit "via <partner>": test_trust_and_credit (all three formats) and the forced-source-type test.
- Broken row reported and skipped, others load: test_broken_row_reported_and_skipped (each format), plus collect and unsafe-link tests.
- Missing or invalid settings: one clear error, no items: test_missing_settings_file, test_no_settings_option, test_settings_not_json, test_invalid_settings (8 cases), feed-missing, wrong records_path, not-iCal.
- In registry, no network: test_registered; URL location uses a stub fetcher; file feeds run with a fetcher that fails if touched.
- Personal details not carried: test_personal_details_not_carried (all formats), phone scrub, person organiser dropped, iCal description not kept.
- Hand-over finished and committed: this file.
Known limits:
- No `uv`, so `uv run pytest` itself was not run; the uv.lock versions were not used (pins from pyproject only).
- Credit is carried in `fields` and also in `evidence` ("credit", "partner"); normalise.py keeps filled evidence keys, so `Event.evidence["credit"]` and `Place.evidence["credit"]` read "via <partner>" (tested). A proper `credit` on `SourceLink` is a later wiring change.
- iCal recurring events expand the way feeds.py does (60-day horizon, `horizon_days` option); past events are dropped.
- iCal UIDs that contain "@" are replaced by a hash so an address cannot leak through external_id.
- Place kind (JSON/CSV) supports name, address, area, category, lat, lng, website only.
What is left or risky:
- A city config entry (`adapter = "partner"`, `settings = "<path>"`) is needed to use it; city configs and check_source in sites.py/config.py were not touched. If check_source refuses unknown options, that is a wiring change for a later part.
Blocked on (only if blocked): n/a

## Founder said
nothing

## Review round 1 (4 Dec 2026, Mac build seat, Opus)
Review: `.review/pex18-r1.md`. 0 blockers, 2 majors, 10 minors.
- Major 1 fixed: JSON and CSV rows now get the always-human flags (`text_flags`), read from the text before scrubbing so a personal M-Pesa ask is seen; tested per format with a children's, a private-party and a personal M-Pesa title. Targeted check: `.review/pex18-c1.md`.
- Major 2 fixed: credit in evidence, so it survives normalise (tested for all three formats).
- Minors fixed: 5 (non-finite numbers rejected), 9 (email-like ids hashed), 10 and 11 (fixture phone numbers now repeated-digit placeholders; the privacy test checks all of them).
- Minors left for OPEN-ITEMS: 3 (source link is the settings location), 4 (a bad optional value drops the row), 6 (date-only start), 7 (JSON and CSV keep past events), 8 (fallback id for places), 11 (a place-feed test), 12 (run `uv run pytest` on the server).
Tests after the fixes: `PYTHONPATH=src python -m pytest` in a scratch venv: 402 passed, 81 skipped. Ruff shows only findings that were already in the first build.
