Status: finished
Model and effort I ran as: sonnet, high
What I did: New `partner` adapter reads a feed described by a small JSON settings file (format json, csv or ical) into event RawItems with the credit "via <partner>" on every item.
iCal goes through the existing `parse_ics` and `FeedAdapter.from_ics` (no second parser); each VEVENT is numbered and checked first. JSON and CSV rows are mapped through the settings' field map.
Broken rows are reported with their number and skipped; a bad settings file, a wrong source type or a missing feed gives an error and no items.
Files changed:
- services/discovery/src/discovery/adapters/partner.py (new)
- services/discovery/src/discovery/adapters/__init__.py (registers `partner`)
- services/discovery/tests/test_partner.py (new, 42 tests)
- services/discovery/tests/fixtures/partner/ (new: rooftop.settings.json + rooftop-events.json, brewhouse.settings.json + brewhouse-events.csv, gallery.settings.json + gallery-events.ics; made-up partners on `.example` hosts)
- .handover/pex18-build.md
Wiring files touched: services/discovery/src/discovery/adapters/__init__.py (import, `REGISTRY["partner"]`, `__all__`)
Tests run and result:
- `cd services/discovery && uv run pytest tests/test_partner.py -q`: pass, 42 passed.
- `cd services/discovery && uv run pytest`: pass, `403 passed, 81 skipped, 4912 warnings in 4.71s` (the 81 skips are the Postgres variants; the warnings were there before).
- Not run: repo-wide JavaScript checks, GitHub Actions, database tests (not touched).

## How a partner source is set up

City config source (not added to any config file by this part):
```
[[sources]]
id = "partner:skyline"
adapter = "partner"
source_type = "partner_feed"
licence = "partner-written-yes"
settings = "partner/rooftop.settings.json"     # path relative to the data dir
```
Settings file (JSON): `partner`, `format` (json|csv|ical), `feed` (a file next to the settings file, or an http(s) address), `licence` (falls back to the source's), and optional `timezone`, `horizon_days` (default 365), `records` (JSON: dotted path to the list; default a top-level list or an `events` key), `datetime_format` (strptime, for non-ISO times), `fields` (our name -> their name for id, title, start, end, venue, address, ticket_url, description, organiser, category, lat, lng, price_text, age_limit; JSON names may be dotted like `venue.name`). iCal feeds have fixed fields, so `fields` is refused for them.

## Self-check against the brief

- Three made-up partner feeds (JSON, CSV, iCal) load with the right fields: `test_json_feed_loads_with_the_right_fields`, `test_csv_feed_loads_with_the_right_fields`, `test_ical_feed_loads_with_the_right_fields` check source, url, licence, fetched_at, external_id, title, start, end, venue, address, ticket link, flags; a no-zone time takes the city zone (and the partner's `timezone` when set).
- Every item carries "via [partner]", `partner_feed` and reliability 1.0: `test_every_item_carries_the_credit_and_partner_trust` (all three feeds, every item: `fields["credit"]`, `evidence["credit"]`, source type, `BASE_RELIABILITY` 1.0). `test_the_credit_reaches_the_cleaned_event_through_evidence` shows it arrives on the cleaned `Event.evidence["credit"]`.
- A broken row is reported with its number and skipped, the good rows load: `test_json_broken_rows_...` (no title row 3, bad start row 4, non-record row 5), `test_csv_broken_rows_...` (wrong column count row 3, no start row 4), `test_ical_broken_vevents_...` (no title VEVENT 3, unreadable start VEVENT 5), plus `test_an_unclosed_vevent_...`, duplicate id and bad end.
- A bad or missing settings file, or a wrong source type, gives an error and no items: 11 bad-settings cases, `test_a_missing_settings_file_...`, no `settings` option, missing feed file, feed not in the stated format, and `test_a_partner_source_with_another_type_is_refused` (4 other types).
- `partner` is in `REGISTRY`: `test_partner_is_in_the_registry`.
- No network call: the suite's network guard is on; only local sample files are read. The two feed-address tests check that a refused site is not read, and that an address not in the saved web fails in the fixture transport with an error and no items.
- Hand-over says `Status: finished` and is pushed.

## Known limits

- The credit is in `RawItem.fields["credit"]` and `evidence["credit"]` (value "via <partner>"). It reaches the cleaned `Event` only as `Event.evidence["credit"]`, because `normalise_event` copies evidence for every field the item has. `Event` and `SourceLink` have no credit field of their own, so the store and any screen cannot yet show it as a credit line (see "What is left or risky").
- The settings file is JSON only. Only event items are made (no offers or places).
- CSV is comma-separated, UTF-8 (a byte-order mark is fine). A blank line is not a row; every other row with the wrong number of columns is reported.
- Past and far-future events are left out quietly (not reported as errors), as the other feeds do. A far-future cut-off default is 365 days (60 in the generic iCal feed).
- iCal repeat rules are expanded by the shared reader (daily, weekly, simple monthly); other rules give the first date and an error, as for other iCal feeds.
- A feed given as an address goes through the polite fetcher (robots.txt, 5 s per host, no login). It is never tried here; no partner is contacted. A feed address on a site we never read (`sites.py`) is refused.
- The settings file is read from the data dir on each run; a partner's name in the settings file, not in the city config, sets the credit.

## What is left or risky

- Credit to the store and screens (needs files outside this part's list). Exact change: add `credit: str | None = None` to `SourceLink` in `services/discovery/src/discovery/models.py` (and read it in `item_from_json`, which already passes extra keys through); in `services/discovery/src/discovery/normalise.py` `_link()` set `credit=raw.fields.get("credit")`; add a `credit` column on the source-link rows in the store (`store.py` and a `supabase/migrations` file) and show it on the event card as "via <partner>". Until then the credit travels as `Event.evidence["credit"]` only.
- Going live with a real partner is a later, held row: it needs the partner's written yes, a real settings file in `services/discovery/config/` (or data dir), and a `[[sources]]` entry with `enabled = false` until a person has checked its first 20 items. No such source is added here.
- The source-type rule is checked when the adapter runs, not when the city config is loaded. Adding the same check to `config.py` / `sites.py:check_source` would refuse a mis-typed partner source before any run (those files are off limits here).
- A partner's own `organiser` value is trusted by the cleaner (it is in `TRUSTED_ORGANISER_SOURCES`), so a partner file with a private person's name in `organiser` would pass the organiser-withhold rule; `privacy.scrub` still removes phone numbers and emails. The partner deal should say the column holds a business name.

## Founder said
nothing
