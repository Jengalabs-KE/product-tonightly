# plmn13-fix1 hand-over

Status: finished

Model and effort: sonnet, medium. Attempt 1.

## What I did
The review notes (`pex25-r1.md`, `plb43-*.md`) are not in the repo, so I read findings 1 to 3 from their line numbers and probed each finding against current code.

| # | Finding | Result |
|---|---------|--------|
| 1 | city.py:90-94 time zone check | Not reproduced. I tried empty, `.`, `..`, paths, `zone.tab`, NUL and newline values. All are refused with the clean error, because `ValueError`, `OSError` and `KeyError` are caught. Left as it is. |
| 2 | city.py:374-386 register errors | Fixed. Any database error (not only an overlap) now prints one clean line and exits 2, and an empty message no longer raises `IndexError`. 2 tests. |
| 3 | city.py:84, :156 name in a comment | Confirmed. A newline in `name` broke out of the `# {name}` comment and made the written discovery config invalid TOML. A name with control characters is now refused. 4 tests. |
| 4 | match.py website key | Fixed. A website is keyed on its host only (scheme, `www.`, path, query, port and user are dropped). 1 test. |
| 5 | match.py numbered branch | Fixed. Names whose numbers differ ("Java House" / "Java House 2") are capped at 0.84, below `NAME_CONTACT`, so a shared phone no longer merges them. They go to review. Same numbers still count as a spelling variant. 1 test. I did the number case only, not "a single short word". |
| 6 | match.py:229 near name within 60 m merges with no contact | Not done. This is Nilay's call (the finding says so). See what is left. |
| 7 | match.py best unsure target blocked | Fixed. When the best unsure target is removed or held, the best live unsure target becomes `other` (so `match_id` is set by the loader) and the removed one is named in the evidence as `also_removed_or_held`. 1 test. |
| 8 | match.py:213 type clash plus shared contact | Not true on current main. `verdict` already refuses a match when `type_clash` is set. A probe of "Sky Bar" / "Sky Restaurant" with a shared site gives unsure, and `test_type_clash_with_shared_site_goes_to_review` covers it. Left. |
| 9 | match.py grid at high latitude | Fixed. Cell width in longitude now grows with 1/cos(latitude), and the search covers every cell in the radius. A brute-force test at five latitudes (-64 to 78) finds every venue within 500 m. 2 tests. |

## Files changed
- services/ingest/tonightly_ingest/city.py
- services/ingest/tonightly_ingest/match.py
- services/ingest/tests/test_city.py
- services/ingest/tests/test_match.py
- .handover/plmn13-fix1.md

## Tests run
- `pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`: `73 passed, 1 skipped in 0.70s` (the skip needs a database and was already skipped).
- After the last test was added: `pytest tests/test_match.py -q`: `29 passed in 0.42s`; `tests/test_city.py`: `38 passed`.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: database tests (no Docker here). No typecheck step exists for this Python package; ruff is its lint. No GitHub Actions run.

## Self-check against "Done when"
- Every finding is fixed with its test, or named here with why not: yes (6 needs a decision, 1 and 8 are not true on main).
- No file outside the list changed; tests and lint pass: yes.
- Hand-over pushed: yes.

## Known limits
- Number rule (5) only looks at digit tokens. "Java House" / "Java House Annex" is still a 0.8 branch suffix, as before.
- A numbered pair within 60 m with a near name still merges without a contact (this is finding 6).
- Finding 7: osm.py was not touched. It reads `pair.other` as before, so the live place is now the `match_id` and the removed twin appears only in the match evidence.

## What is left or risky
- Finding 6 (needs Nilay): "Probe Caffe" / "Probe Caffe Market" 40 m apart merge on a near name alone. Option: require `NAME_CONTACT` in the `NAME_NEAR`/`MATCH_NEAR_M` branch of `verdict`. It would also send "KFC" / "KFC Sarit Centre" to review. Not changed.
- Finding 1: if the reviewer meant something other than an uncaught error (for example accepting odd names like `posixrules`), the note is not in the repo. Please say what it was.

## Blocked on
Nothing.

## Founder said
(nothing typed in this session)
