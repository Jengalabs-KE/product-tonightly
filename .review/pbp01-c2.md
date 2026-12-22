Check: 2
Fixed: 1
Still open: 0
Tests: pass

# pbp01 targeted check 2 (sonnet, medium)

Diff read: `git diff 0cb30cc5..31c7bb0f` (fix f2dfa142). The major (round 2 finding 1) is fixed.

## Probes (in memory on the real register, never committed)
Only the "switch on" error is shown; baseline (unchanged file) gives `[]`.
```
luma src-027 No -> line 28 (src-027): legal_status No must not have switch on (only Clear rows may be on)
luma src-027 Never -> ... Never must not have switch on ...
luma src-027 Paused -> ... Paused must not have switch on ...
luma src-027 Unknown [U] -> ... Unknown [U] must not have switch on ...
luma src-027 Feed terms [U] -> ... Feed terms [U] must not have switch on ...
luma src-027 Ask Nilay -> OK
luma src-027 Clear -> OK
other src-024 No -> line 25 (src-024): legal_status No must not have switch on ...
other src-122 Never -> line 123 (src-122): legal_status Never must not have switch on ...
```
All five statuses now fail (before the fix all five printed OK). Ask Nilay with on passes.

## Look-for answers
1. Major fixed: yes. `register_check.py:97` now `ON_EXCEPTIONS.get(sid) != legal_status`, so the exception holds only for the named status. No/Never fail for every row.
2. Tests: `test_luma_on_fails_unless_status_is_ask_nilay` loops the five statuses and asserts the src-027 error; `test_luma_with_ask_nilay_and_on_passes` covers the pass. Against the old `sid not in ON_EXCEPTIONS` code the first would fail (no error for Luma), so they test the change. The `ON_EXCEPTIONS` equality assertion was updated to the dict.
3. Nothing loosened or extra. Only the exception condition, its comment/docstring, and the README sentence changed. README now states the same rule (Ask Nilay only; No/Never never on). The README still says sources.csv wins on disagreement: round 2 finding, deliberately out of scope.
4. Rules: no secrets, personal data, main changes or AI credit seen in the diff.

## Commands
- `python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v`: Ran 29 tests, OK.
- `python3 ops/sources/register_check.py`: `OK: 125 sources checked, 0 problem(s)` (Luma Ask Nilay + on passes on the real file).
- `python3 ops/tools/opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`.
