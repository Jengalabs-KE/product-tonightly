Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/seedapply.py:194-195 (via `_text`, :161-163) A finder row whose `site_url` is not a string (a list, an object, a number, `true`) is read as an empty site address, so the site's host checks are skipped and the row is chosen: with a good feed address, `"site_url": ["https://facebook.com/x"]` and `"site_url": {"u": "https://facebook.com/x"}` both come out `IN`. Only finder rows can carry such a value (the seed list is CSV, so always text), and the finder itself writes text, so this needs a hand-edited or forged proposal file. Fix: in `_judge`, when the `site_url` key is present and its value is neither `None` nor a string, leave the row out as `bad-site-address`; add a test with a list and a number.
Tests: pass
Verdict: minors only

## Round 1's major: fixed

A non-empty `site_url` that `web_address` refuses now leaves the row out with its own reason, `bad-site-address`
(seedapply.py:196-198), before any host check runs, for seed-list rows and for approved finder rows alike. An empty
`site_url` and a good `https://` one are still chosen. The new reason is in `REASONS`, counted, and printed: a dry run on
a made-up two-row CSV printed `bad-site-address: 1` and `- 'Made Up Venue' (ical): the site address is not a web
address we can check`, and wrote nothing.

Reviewed: `git diff 6a969bc7..origin/oracle/pex11` at c88eae50 (only `seedapply.py`, 4 lines, and
`test_seedapply.py`, 36 new lines). Report only; nothing was fixed.

## Probes (scratch script, not committed)

Each value below was put in `site_url` of a row with a good feed address (`https://good-feed.example/events.ics`,
robots `allowed`), once as a seed-list row and once as an approved finder row, against the fixture opt-out list and
held hosts. Both origins gave the same result for every value.

- Left out as `bad-site-address` (right): `facebook.com`, `facebook.com/somevenue`, `good-site.example`,
  `good-site.example/path`, `https://good-site.example/a b`, `ftp://good-site.example/page`, `//facebook.com/x`,
  `https:facebook.com`, `http:///x`, `https://`, `https://user@facebook.com/`, `https://good-site.example\@facebook.com/`,
  `https://good.example:abc/`, `https://good.example:99999/`, `javascript:alert(1)`, `mailto:a@b.example`.
- Left out by the host checks (right): `https://facebook.com/x`, `HTTPS://WWW.FACEBOOK.COM/x`,
  `webcal://facebook.com/x`, `https://facebook.com:443/x` (social); `https://google.com/x`, `https://x.blogspot.com/`
  (Google); `https://optedout.example/`, `https://sub.optedout.example/` (opted out); `https://ticketsasa.com/e/1`
  (held); `https://www.meetup.com/g` (no parser).
- Chosen (right): empty, missing key, JSON `null`, whitespace only (`"   "`, a tab; read as empty),
  `https://good-site.example`, `http://good-site.example/x`, `webcal://good-site.example/x`,
  `HTTPS://GOOD-SITE.EXAMPLE/`, `" https://good-site.example "`, with `#frag` or `?q=1`.
- Chosen, and worth knowing but not a finding: `https://facebook.com\.good.example/` (Python's parser, which the
  fetcher uses, reads the host as `facebook.com\.good.example`, not Facebook; the site address is never fetched),
  `https://.`, `https://-/` and port `0` (junk hosts, none refused; harmless because only the feed address is written).
- Chosen, wrong: a non-string value in a finder row (finding 1).

## Other checks

- Good rows are not wrongly dropped: every `https://`, `http://` and `webcal://` site address that is not refused is
  still chosen. A hand-typed bare domain is now left out; that is the fail-closed choice round 1 offered, and the real
  seed list has none (every `site_url` starts with `https://`).
- New tests fail without the fix: with the new `if` switched off, all 12 bad-site cases fail (6 values x 2 origins);
  the 4 empty-or-good cases pass either way, as they should. File restored afterwards.
- No existing test changed: the test diff only adds lines.
- Dry run on this tip (`uv run python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city
  nairobi`, no `--write`): 66 chosen (ical 2, rss 55, markup 9), 3 left out (no-parser-site 1, robots-not-allowed 2),
  `nairobi.toml: no change`, `nairobi-jsonld-proposed.txt: no change`, written nothing, sources turned on 0.
- Main (09eab08) has not touched the seed list, the city file, the seed files, the opt-out list or `optout.py`,
  `sites.py`, `seedprobe.py`, `config.py` since oracle/pex11 branched; it changed only `budget.py`, `night_batch.py`
  and `schedule.py`, which do not pick sources. So the generated files still match.
- Both feed sources stay `enabled = false`; nothing is read over the network by seed apply.
- Round 1 minors and lows (2 to 8): the fix touched none of them and made none worse.

## Tests

Run from `services/discovery` after `uv sync`:

- `timeout 900 uv run pytest tests/test_seedapply.py`: 48 passed.
- `python3 -m py_compile src/discovery/seedapply.py`: ok.
- Not run: the whole suite (by the brief). This part has no database tests.
