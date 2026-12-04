Round: 1
Findings: 8
Blockers: 0
Majors: 1

Reviewed: `git diff origin/main...origin/oracle/pex11` at 11cba00 (oracle/pex11), against the pex11 build brief and
its override. Report only; nothing was fixed.

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes, in the build brief (pasted into this review's brief).
- Tests the diff touches run, output pasted in `.handover/pex11-build.md`: yes (`32 passed`, whole offline suite
  `486 passed, 82 skipped`, `py_compile` ok).
- Self-check with known limits: yes, one line per rule, and a "Known limits" list.

Round 1 was earned.

## Findings

1. [major] services/discovery/src/discovery/seedapply.py:193-195 A site address with no `https://` in front is
   silently not checked at all. `site = web_address(site_raw) if site_raw else None` turns a bare
   `facebook.com/somevenue`, `blocked.example`, `ticketsasa.com/e/1` or `meetup.com/group` into `None`, and then only
   the feed address is checked. Tried with a good feed address and each of those as `site_url`: every row was chosen
   (`IN`), though the brief says any row is left out when the opt-out list blocks the site address, its host is held,
   social, Google or a no-parser site. The same happens for a site address with a space in it or with an `ftp://`
   scheme. Hand-typed domains with no scheme are normal in a hand-kept CSV, so this is normal use, not a forged input.
   The real seed list is not hit today (every `site_url` starts with `https://`). Fix: when `site_url` is not empty
   and `web_address` refuses it, either leave the row out with its own reason (`bad-site-address`), or run the host
   checks on `host_of(site_raw)` (which already accepts a bare domain); add a test for each bare-domain case above.
2. [minor] services/discovery/src/discovery/seedapply.py:165 and :200-202 A trailing dot on the host gets round the
   opt-out list and the held ticket hosts: `https://blocked.example./feed`, `https://sub.blocked.example./feed` and
   `https://held.example./feed` are chosen, while `refused_host` and `no_parser_site` do strip the dot. `_host_in`
   does not strip it, though `PoliteFetcher` (fetch.py:241) does for the same held check; the opt-out hole is in
   `optout.host_of`, which the fetcher shares, so at fetch time the opt-out list would not catch it either. Fix: in
   `_judge`, take the host once as `host.rstrip(".")` (and refuse a host that still ends in a dot), and use that for
   the opt-out, held and no-parser checks; add the three addresses above to the tests.
3. [minor] services/discovery/src/discovery/seedapply.py:143-157 and :196-205 A host in full-width letters or with a
   zero-width space gets round every host check: `https://ｆａｃｅｂｏｏｋ.com/feed` and `https://face​book.com/feed`
   are chosen (not `social-host`), and `https://ｂｌｏｃｋｅｄ.example/feed` passes the opt-out list. The fetcher uses
   `urllib.request`, whose `idna` codec maps both spellings to `facebook.com`, so the address written to the list
   reaches the refused host. Forged input. Fix: in `web_address`, refuse a host that is not plain ASCII after
   `host.encode("idna")`, or replace the host by its IDNA form before any check and write that form to the list.
4. [minor] services/discovery/src/discovery/seedapply.py:200 (via `optout.norm_url`) A `urls` opt-out entry can be got
   round by spelling the same path differently: with `https://good.example/private` opted out,
   `/%70rivate/feed`, `//private/feed`, `/./private/feed` and `/x/../private/feed` are all chosen. `norm_url` does
   not decode percent signs or remove dot segments. The weakness is in the shared `optout.py` (not in this diff), but
   seed apply relies on it for a rule this part promises. Forged input. Fix: before `url_blocked`, normalise the path
   (decode unreserved percent signs, collapse `//`, remove `.` and `..`), or leave out any address whose path holds
   `%`, `//`, `/./` or `/../`; a test per spelling.
5. [low] services/discovery/src/discovery/seedapply.py:273-274 One address with a character outside the basic plane
   (an emoji in the path, for example) stops the whole run: `json.dumps` writes it as a surrogate pair, `\ud83d...`,
   which TOML refuses, and `_verify_city_text` raises `TOMLDecodeError`. No file changes (it fails safe), but the
   message does not say which row did it. Quotes and backslashes in an address are escaped correctly (tried). Fix:
   `json.dumps(s, ensure_ascii=False)`, or leave such a row out with a reason.
6. [low] services/discovery/src/discovery/seedapply.py:143-157 Loopback, private and link-local addresses are chosen
   (`https://127.0.0.1/feed`, `https://[::1]/feed`, `https://localhost/feed`, `http://169.254.169.254/latest/`). The
   fetcher refuses them at fetch time (fetch.py:148-172), so nothing is read, but they would sit in the city file.
   Fix: leave them out with `fetch.is_private_host` on the literal host (no DNS lookup, to stay offline).
7. [low] merge commit 9dfe1cd on oracle/pex11 Its message names the build branch, whose prefix is the AI vendor's name;
   CLAUDE.md rule 8 and decision 146 forbid that in commits. This is the merge step's message, not the builder's
   code. Fix: the merge step should name the part (`pex11 build a2`) instead of the branch.
8. [low] .handover/pex11-build.md:2 The build ran on the mid-tier model; CLAUDE.md rule 4 says feature builds run on
   the top-tier model. Only a process note: the result is sound apart from the findings above. Fix: launch build
   parts on the model rule 4 names.

## Checks that came out clean

- Goal and scope: only the files in the brief changed. `cli.py`, `config.py`, `seedprobe.py`, `optout.py`,
  `ops/sources/event-feeds.csv`, `config/optout.json` and `config/seeds/nairobi-jsonld.txt` are unchanged; in
  `nairobi.toml` only `urls` and `enabled` of `ical:venues` and `rss:organisers` changed; `jsonld:seeds` is untouched.
- Nothing new is read: both feed sources are `enabled = false`, and every reader goes through `CityConfig.select`,
  which skips sources that are off (pipeline.py:177). No code reads `nairobi-jsonld-proposed.txt`. The new
  `night_batch.py` on main does not pick sources. No flag turns a source on.
- Finder rules: `approved` must be the boolean `true` and `switch` exactly `on`; `"true"`, `1`, a missing key,
  `"ON"` and `true` as the switch are all left out (tested).
- Robots, social, Google, opt-out, held and no-parser checks work on normal addresses, on host case, ports, `www.`,
  subdomains and `webcal://`; userinfo (`user@`, `\@`, `%2F@`) is refused as not a web address; `#` and control
  characters cannot reach the TOML or the seed file (fragment dropped, `\s` and control characters refused).
- TOML editing: quotes and backslashes in an address are escaped and the file re-loads (tried).
- Writing: both texts are built and the city text is re-loaded with `load_city` before any file is replaced; a
  failed second replace puts the first file back (tested with a forced `OSError`); a missing table fails before any
  write; a second run changes no byte; `main()` is a dry run without `--write`.
- Generated files match a dry run on this tip: `python -m discovery.seedapply --seed-list
  ../../ops/sources/event-feeds.csv --city nairobi` gives 66 chosen (ical 2, rss 55, markup 9), 3 left out (the two
  `disallowed` rows and Meetup), and "no change" for both files. Main has moved on since 11cba00 (to db796e5) but has
  not changed the seed list, the opt-out list or the city file, so the files still match.
- No email address, phone number, secret or real person's data in the fixtures or the generated lines; fixtures use
  `.example` hosts. No GitHub Action was run or changed. No change to `main`.
- No existing test file changed (the diff adds only new files under `tests/`).

## The builder's known limits, judged

- Finder rows sorted by address so file order does not matter: sound, and the order of the seed list is kept.
- Proposed markup list starts from a copy of the live list's text, which is only read: sound; it follows the
  override.
- `jsonld:seeds` not touched: correct by the override.
- Duplicates ignore the scheme: sound; it can only remove a source.
- Both feed and site address checked: right in intent, but see finding 1: a site address it cannot parse is skipped
  rather than checked.
- `robots_status` exactly `allowed`; bad characters, logins and bad ports refused; fragment dropped: sound.
- `webcals://` also becomes `https://`: sound.
- Tests that read the live seed list and city file go red when someone edits the seed list without re-running the
  apply: acceptable as a guard, but whoever edits `ops/sources/event-feeds.csv` must know to re-run seed apply. Worth
  one line in the ops notes.
- Luma in the proposed markup list with its terms unread: acceptable only because nothing reads that list; it must
  be checked under decision 3 before the server part.
- 32 of the 55 rss rows are `media` sites (national news feeds, not event organisers). The brief's rule sends every
  rss row to `rss:organisers`, so this is not a defect here; whether news feeds belong in that source is for Nilay
  before the server part turns it on.

## Tests

Run from `services/discovery` after `uv sync`:

- `timeout 900 uv run pytest tests/test_seedapply.py`: `32 passed in 0.60s`
- `python3 -m py_compile src/discovery/seedapply.py`: ok
- Not run: the whole suite (by the brief; the builder's pasted run is `486 passed, 82 skipped`). Database tests: not
  run, needs the database (this part has none of its own).
- Probes (scratch scripts, not committed) fed hand-made rows to `_judge`, `web_address`, `render_city_file` and
  `_verify_city_text` for the cases in findings 1 to 6.

Tests: pass
Verdict: fix needed
