# Review: pex18, round 2

Reviewed: the fix diff `e30e4343..963ad6eb` on `oracle/pex18` (`partner.py` and `test_partner.py`).
Reviewer: a fresh session that did not write this code. Model sonnet, effort medium.

Round: 2
Findings: 3
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/adapters/partner.py:208 Two unclosed quotes in one file lose the good rows between them, and the loss is reported as one row. `_csv_records` joins lines while the quote count is odd, so a bad row 2, a good row 3 and a bad row 4 are glued into one record whose quote count is even; the csv reader then fails once. Checked: rows A, `"Bad1`, B, `"Bad2`, C, D loaded A, C, D. B was lost, and only "row 2: malformed record" was reported. Two bad rows next to each other gave one error for two lost rows, and every later row number is one too low. Round 1's major 2 still holds for one bad row, but not for two. Fix: when a joined group fails or is bad, report each physical line that was in it as lost (or retry each line alone first and join only when the single line has an odd count and the next line closes it cleanly). Keep a running row number by counting lines that were consumed. Add a test with two bad rows (apart and next to each other).
2. [minor] services/discovery/src/discovery/adapters/partner.py:204 A valid quoted field longer than the 20-line join limit (CSV_MAX_RECORD_LINES) is refused, and then every line of it is read as a row of its own. Checked: a 25-line description gave 26 errors ("row 3 ... has 1 columns" and so on), and the row after it is numbered wrongly. The loss is reported, so it is a minor, but the message flood is confusing. Fix: after a failed join, skip the rest of that field's lines in one report, or raise the limit. Also, a single stray quote in an unquoted field (`Say"x`) loses its row, while two such rows in the file load: the rule depends on odd or even. Treat the parity rule as an assumption in the docstring.
3. [low] services/discovery/src/discovery/adapters/partner.py:290 A feed name with a NUL character gives "adapter failed (ValueError: lstat: embedded null character)" from the outer wrapper instead of the "must sit next to the settings file" message. It is reported and nothing is read, so only the wording is off. Fix: refuse a feed that contains `\x00` in the settings loader.

## Round 1 findings, one by one

- Major 1 (feed path escape): FIXED. Checked: absolute path, `../` out, `../in2/f` (a sibling folder with a shared name prefix), a symlinked file out, a symlinked folder out, and `file:///etc/passwd` are all refused with no items. An empty feed is refused by the settings loader; `.` gives "cannot be read (IsADirectoryError)", no items. `file:/x` is read as a plain relative file name and reports "not found". A symlinked data folder, a symlink to a folder inside the data folder, `./ok.json` and `ok.json/` all load, so no good case is refused.
- Major 2 (CSV unclosed quote): FIXED for one bad row, not for two (finding 1). Checked and correct: bad row first (row 1), last (row 3, also with no final newline), a bad header (nothing read, reported), a valid field over 2 and over 19 lines, doubled quotes `""`, CRLF line ends, bare CR line ends, blank lines, a bad row after a good quoted field.
- Minor 3 (duplicate iCal UID): holds. A second VEVENT with the same UID and no RECURRENCE-ID is refused with its number; a RECURRENCE-ID override is not refused (the shared parser already makes the id `uid#recurrence-date`).
- Minor 4 (all-day row today): holds. A date-only row dated today loaded at 09:00; yesterday's was left out.
- Minor 7 (folded BEGIN:VEVENT): holds. The text is unfolded before it is split.
- Minor 8 (byte-order mark on a fetched JSON feed): holds (`lstrip` before `json.loads`; test added).
- Low 9 (lat/lng nan, inf, range): holds. Both coordinates are dropped and the row reports it.
- Low 10 (boolean ids, 7 vs 7.0): holds.
- Minor 5 was left on purpose and the diff does not make it worse. It stays a gate on the go-live row. Minor 6 is a note and stays a follow-up.

## What was checked

- `cd services/discovery && timeout 900 uv run pytest tests/test_partner.py tests/test_adapters.py -q`: 74 passed, offline. No full suite, no GitHub Actions.
- A probe script kept outside the repo, with made-up sample files only, for the path and CSV attacks above.
- The fix changes only `partner.py` and `test_partner.py`; the fixtures are made up and no network call is made. No secrets, personal data or hard-coded paths. `main` is untouched.

Tests: pass
Verdict: fix needed
