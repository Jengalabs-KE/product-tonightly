Status: finished
Model and effort I ran as: sonnet, medium
What I did: ON_EXCEPTIONS is now {"src-027": "Ask Nilay"}; a row passes "on" only if Clear or its status equals the exception's status. No and Never can never be on.
Docstring, comment and README now state the same rule. Added planted tests for Luma with No, Never, Paused, Unknown [U], Feed terms [U], and one for Ask Nilay (passes).
Files changed: ops/sources/register_check.py, ops/sources/README.md, ops/tools/tests/test_register_check.py, .handover/pbp01-fix2.md
Wiring files touched: none
Tests run and result:
- python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v: pass ("Ran 29 tests in 0.146s", "OK")
- python3 ops/sources/register_check.py: pass ("OK: 125 sources checked, 0 problem(s)")
- python3 ops/tools/opscheck.py validate: pass ("OK: 10 data files checked, 0 problem(s)")
Self-check against the brief:
- Luma No + on fails: test_luma_on_fails_unless_status_is_ask_nilay (No).
- Luma Never + on fails: same test (Never).
- Luma Paused / Unknown [U] / Feed terms [U] + on fails: same test, loops all three.
- Luma Ask Nilay + on passes: test_luma_with_ask_nilay_and_on_passes, test_real_file_passes, test_luma_is_the_only_named_exception.
- No other non-Clear row can be on: existing Paused, Ask Nilay, Feed terms, Unknown, No, Never planted tests pass.
- README rule, quoted: "plus one named exception: Luma Nairobi (src-027), which may be on only while its row still says **Ask Nilay** (decision 2 open). If Luma's status changes to anything else, the check fails until the switch is off. A row marked No or Never can never be on."
Known limits: the exception is still keyed on the id src-027, not the name (round 2 minor, left alone as the brief says).
What is left or risky: round 2's minors and lows are not done, including keying the exception on the name and the sentence on which file wins. The register CSV is unchanged.
Blocked on (only if blocked): n/a

## Founder said
nothing
