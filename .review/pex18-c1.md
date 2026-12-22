# Check: pex18, partner feed import (fix round 2)

Check: origin/claude/pex18-fix2-a1-l02k3s at 2e674f7e, fix diff 880a25c7..2e674f7e (partner.py, test_partner.py), read by a session that did not write it. Report only. Tried on a local merge with origin/main (dc13a409), not pushed. The merge is clean (adapters/__init__.py auto-merged), but the importer cannot be switched on after it (finding 1).

Fixed:
- Round 1 major 1 (feed path leaves the settings folder): fixed. This diff does not touch it; its tests pass on the merged tree.
- Round 1 major 2 (one unclosed quote loses every later row): fixed. A, "Bad1, B, C, D style files load every good row; the bad row is reported with its number.
- Round 2 major 1 (two unclosed quotes lose good rows): fixed. A, "Bad1, B, "Bad2, C, D now loads A, B, C, D and reports rows 2 and 4. The same file on 880a25c7 loads only A, C, D. Also correct with CRLF, with the bad quote in the last column, with five bad rows (rows 1, 3, 5, 7, 9 reported) and with a bad row before a valid two-line field.
- There were no earlier blockers.

Still open:
- None of the earlier majors. New from this check: one blocker (1) and one major (2). Round 2 findings 2 and 3 were not part of this fix.

Tests:
- Merged tree, services/discovery, `uv run pytest tests/test_partner.py tests/test_adapters.py`: `76 passed in 0.40s`
- Same with tests/test_partner_feeds.py (main's partner rules): `98 passed, 1 skipped in 0.57s`
- Whole discovery suite on the merged tree: `1431 passed, 129 skipped, 5272 warnings in 24.81s`
- The skipped tests were not looked into; no database was started. No lint or typecheck. No GitHub Actions.
- The tests pass because none loads a `partner` adapter source through the city config.

## Findings

1. [blocker] services/discovery/src/discovery/config.py:218 (origin/main) with adapters/partner.py:303. On the merged tree no city config can use this importer. main (since 10 Dec) allows `source_type = "partner_feed"` only with adapter `ical` or `rss`; the importer is adapter `partner` and accepts only `partner_feed`. Checked with load_city on a copy of nairobi.toml plus one `partner` source, with and without `name` and `agreement`: both raise `PartnerSourceRefused: a partner feed is read as iCal or RSS`. Behind that, writer.source_kind reads `options["name"]` and raises KeyError without it. A fix must keep main's written-agreement gate (the importer has none of its own), and settle one credit name: the writer uses the config `name`, the importer uses the settings `partner`.
2. [major] services/discovery/src/discovery/adapters/partner.py:435. With no id column, the id is made from partner, title and start only. Two different events with the same title and time at two venues (a chain's quiz night) load as one: the second is refused as "already used by an earlier row". The loss is reported, but a real event is missing. The same rule means a changed start time gives a new id, so an updated file may add a second listing (ids checked; the store was not run). Suggest adding venue and address to the made-up id, or requiring an id.
3. [minor] partner.py:223 (new in this fix). When a two-line description holds an unescaped quote, its lines are now read again as rows. A description line with the same number of columns and a time loads as a listing ("Not an event" in the probe; 880a25c7 did not do this). Errors are reported, but description text becomes a stored title.
4. [minor] partner.py:216. A quote at the start of one row, closed by a quote and comma on a later row, is valid CSV: the rows between become one 63-character title with line breaks and are lost with no error. Refuse line breaks in title and other one-line fields.
5. [minor] partner.py:544. A half file (cut download) can load its last row with a cut value and no error: venue "Riverside Hall" loaded as "Riv". A cut that drops columns is reported. Half JSON is refused whole, half iCal keeps the closed events and reports the open one, a cut inside a multi-byte character refuses the file.
6. [minor] partner.py:457. No length limits. A 100,000-character venue or address reaches the cleaned event whole (title is cut to 91), and a 100,000-digit id is kept. Over 131,072 characters the row is refused and reported.
7. [minor] partner.py:400. A NUL character stays in title and venue after cleaning. The database would likely refuse that one listing (not run).
8. [minor] partner.py:457. A cell starting with `=`, `+` or `@` is stored as written, in title and venue. No CSV export of listings was found, so nothing runs it today; escape these if an export is added.
9. [minor] partner.py:345. A file in the wrong encoding (cp1252, UTF-16) is refused whole, which is safe, but the message says only "UnicodeDecodeError". Say "save the file as UTF-8".

## Awkward files, short answers

- Wrong encoding: refused, nothing loaded (9). UTF-8 with a byte-order mark loads. Text already garbled before saving ("CafÃ©") loads as is.
- Repeated row: loaded once, each repeat reported with its number.
- Missing source tag: settings with no `partner` are refused. A blank licence takes the config's licence.
- Cell starting with = or @: kept as text (8).
- Very long value: see 6. A long title is cut; the row after it still loads.
- Half a file: see 5.
- Same file twice: same ids both times.

Severity count: 1 blocker, 1 major, 7 minor.
