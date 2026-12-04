# Review: plmn13, round 1

Diff: `git diff origin/main...origin/oracle/plmn13` (base b93662a, tip 958b587). Files: `services/ingest/tonightly_ingest/city.py`,
`match.py`, `tests/test_city.py`, `tests/test_match.py`, `.handover/plmn13-fix1.md`. Read with `osm.py` (the loader).

Round earned: yes. The fix brief has a "Done when" with a test for each fixed case; the builder pasted test and ruff
output; the hand-over has a self-check and known limits. Only the listed files changed.

Round: 1
Findings: 11
Blockers: 0
Majors: 1
1. [major] services/ingest/tonightly_ingest/match.py:203-209 The website key is now the host alone, but only four shared hosts are refused (facebook, instagram, linktr.ee, google). Every other shared platform collapses to one key: `wa.me`, `x.com`, `tiktok.com`, `tripadvisor.com`, `booking.com`, `bit.ly`, `maps.app.goo.gl` and the like. When one OSM venue and one place in the run use the same platform, that host counts as a unique contact and so as proof. Probe: OSM "Pizza Inn" (no brand tag) with `wa.me/254711000001`; Overture "Pizza Inn" 80 m away with `wa.me/254722000002` and another "Pizza Inn" 100 m away with no site. On `main` this goes to review as `two_candidates`. On this branch it merges into the first place, because the false contact skips the two-branch check (`and not best.contact`). The two different WhatsApp numbers actually show these are two venues. The run-wide counter stops it only when a third venue uses the same platform, which is least likely in a small new city box. Fix: add the common social, messaging, booking, review and short-link hosts to the shared list (or keep the first path part for those hosts), treat `wa.me/<number>` as a phone, and add a test where two venues on one platform host do not count as a shared contact.
2. [minor] services/ingest/tonightly_ingest/match.py:204 A value with an `@` and no scheme or path (an email in the website field, or `mailto:`) is keyed on its mail provider: `info@gmail.com` gives `gmail.com`. Two unrelated venues with Gmail addresses in that field share a "site". Fix: refuse values that hold an `@` before the host (no `://`), or add free-mail hosts to the shared list. Add a test.
3. [minor] services/ingest/tonightly_ingest/match.py:343-348 (with osm.py:545-556) When a removed or held place outranks a live one, the review entry now points at the live place. The reason is plain `weak_match`, `possible_place.removed_or_held` is false and the queue reason codes are unchanged. The takedown appears only as a bare id under `evidence.match.also_removed_or_held`, with no name. A reviewer who approves merges the OSM twin of a taken-down venue into its neighbour, and its phone or site can then win on that neighbour. No database test covers the loader with both targets; `test_osm_load.py` only has single-target cases. Fix: use a distinct reason (for example `weak_match_removed_twin`) or a reason code, name the removed place (id and name) beside `possible_place`, and add a loader test with one removed and one live target.
4. [minor] services/ingest/tonightly_ingest/city.py:87 The new check refuses every Unicode "C" category. That includes format characters that real names need: the zero-width non-joiner U+200C in Persian and Indic names, the zero-width joiner, and the soft hyphen. Probe: "می‌دان" is refused. Only Cc characters (and perhaps U+2028/2029 and the bidi controls) can break the comment line. Fix: refuse Cc and the chosen bidi controls only, and test that a name with U+200C is accepted.
5. [minor] services/ingest/tonightly_ingest/city.py:146 (`_s`) Still unsafe for other values in the same TOML. `json.dumps(..., ensure_ascii=True)` writes a character outside the Basic Multilingual Plane as a surrogate pair (`🌃`), which TOML refuses. Probe: the names "Bahir Dar 🌃" and "𠜎城" pass `parse_pack`, but the written discovery config fails `tomllib.loads` ("Escaped character is not a Unicode scalar value"). Because `_write_config` never overwrites, the broken file then stays in place. This was already on `main`. Fix: write the value with `ensure_ascii=False`, escaping only control characters (or use `\UXXXXXXXX` for such characters), and add a round-trip test through `tomllib`.
6. [minor] services/ingest/tonightly_ingest/city.py:379-384 Database errors now print one line, but libpq quotes the bad part of a malformed URL, and that part can be the password. Probe: `postgres://user:s3cret%zz@...` prints `error: invalid percent-encoded token: "s3cret%zz". Nothing was written.` The `main` traceback printed the same text, so this is not new, but this line is the place to stop it. The transaction is still rolled back (`with psycopg.connect(...)` rolls back on any error before `commit`). Client-side programming errors, such as a wrong placeholder count, lose their traceback but keep their message; acceptable. Fix: for errors raised before a connection exists, print a fixed "the database URL is not valid" message, or mask the user-info part before printing.
7. [minor] services/ingest/tonightly_ingest/match.py:262-286 The grid does not wrap at the date line. Probe: two "Same" venues at 179.9995 and -179.9995 (106 m apart, Fiji) are not found, so the OSM venue is added as a new duplicate place. This was already on `main` and was not in the nine findings. The latitude change itself is sound: a brute-force check at 0, -1.28, 45, 66.5, 78, 85, 88 and -78 degrees missed nothing, and the cost stays 2 to 3 cells per row. Past 88.85 degrees the clamp shrinks the search, which does not matter for venues. Fix: when the span crosses ±180, also search the wrapped cells.
8. [low] services/ingest/tests/test_city.py:291 The test name holds a raw U+202E (right-to-left override). It is invisible in editors and diffs and reorders the text around it. Fix: write it as `"Bidi‮Name"`.
9. [low] services/ingest/tonightly_ingest/city.py:92-96 Finding 1 is right that nothing escapes the clean error. But `localtime`, `posixrules` and `Factory` are accepted as a city's time zone, and `localtime` means whatever zone the machine is set to. Fix: refuse names that are not in `zoneinfo.available_timezones()`, or that have no `/` (other than `UTC`).
10. [low] merge commit 958b587 The message names a branch with the AI vendor's name (`Merge claude/plmn13-fix1-...`), against repo CLAUDE.md rule 8 and decision 146. This comes from the orchestrator's branch naming, not from the builder. Fix: rename the branch when it is merged, as decision 146 says.
11. [minor] services/ingest/tests/test_match.py:322 Lint fails. The pinned `ruff==0.17.6` reports `S311 Standard pseudo-random generators are not suitable for cryptographic purposes` on `rng = random.Random(7)` in the new grid test. The hand-over says "ruff clean", but that run seems to have been before the grid test was added. Fix: add `# noqa: S311` on that line (a seeded generator for a test), then run ruff again and paste the output.
Tests: fail
Verdict: fix needed

## The nine fix findings

| # | Fix finding | Answer |
|---|-------------|--------|
| 1 | city.py time zone check | Agreed: not reproduced as a crash. I tried paths, `..`, newline and NUL; all are refused cleanly. Odd names are still accepted (finding 9 above, low). |
| 2 | city.py register errors | Fixed: any database error prints one line and exits 2, an empty message no longer raises, and the transaction is rolled back. A malformed URL can still echo the password (finding 6, minor, also on `main`). |
| 3 | name in a TOML comment | Fixed for line breaks. Too broad: it also refuses U+200C and similar characters (finding 4). Other values in the same file are still unsafe for characters outside the Basic Multilingual Plane (finding 5). |
| 4 | website keyed with path | Fixed as asked, but the host-only key makes shared platform hosts look like proof (finding 1, major; finding 2, minor). |
| 5 | numbered branch as spelling variant | Fixed: different numbers cap at 0.84, so a shared contact no longer merges them. Same numbers still score high ("Club 1824" / "1824 Club" 0.97, "254 Bar" / "Bar 254" 0.97). A number on one side only also caps, which sends a true twin at 60-150 m to review: the safe side. Ordinals ("1st", "2nd") and "No. 2" are not digits and are not capped; they score 0.80 or less anyway. Known limit, rightly named: "Java House" / "Java House 2" within 60 m still merges on the near-name rule (finding 6). |
| 6 | near name within 60 m merges with no contact | Rightly left: the brief marks it as the founder's call, and the hand-over names the option and its cost. |
| 7 | removed unsure target outranks a live one | Fixed in the matcher (the live place gets `match_id`), but the takedown signal is weaker for the reviewer, and the loader has no test for it (finding 3). |
| 8 | shared contact overrides a type clash | Agreed: not true on `main`. `verdict` already refuses a match when `type_clash` is set. Probe: "Sky Bar" / "Sky Restaurant" 30 m apart with a unique shared site goes to review. |
| 9 | fixed grid at high latitude | Fixed and checked by brute force (finding 7 has the probes). The date-line gap was already on `main`. |

## Tests

Run in `services/ingest` with a fresh virtual environment from `requirements-dev.txt` (pytest 9.2.0, ruff 0.17.6), each
wrapped in `timeout 900`:

- `python3 -m pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`:
  `74 passed, 1 skipped in 3.54s`. The skip needs a database, and there is none here; it waits for the batched server
  database gate.
- `ruff check tonightly_ingest tests`: **fails**, `Found 1 error.` (S311 at `tests/test_match.py:322:11`, finding 11).
- Not run: `tests/test_osm_load.py` (database). The loader path in finding 3 has no database test yet.

Probe scripts were throw-away and are not committed. They covered website keys, platform hosts, number caps, a removed
twin beside a live one, a type clash with a shared site, a brute-force grid check at eight latitudes, the date line and
the pole, city names and time zones, and database error lines.
