Status: finished
Model and effort I ran as: sonnet, medium
What I did: In `_judge`, a non-empty `site_url` that `web_address` refuses now leaves the row out with the new code `bad-site-address` (fail closed). An empty `site_url` is still allowed.
Added 16 test cases (6 bad addresses and 2 good or empty addresses, each for seed-list rows and approved finder rows).
Files changed: services/discovery/src/discovery/seedapply.py, services/discovery/tests/test_seedapply.py, .handover/pex11-fix1.md
Wiring files touched: none
Tests run and result:
- `uv run pytest tests/test_seedapply.py -q`: pass, 48 passed (32 before plus 16 new). The new bad-address cases failed before the fix.
- `python3 -m py_compile src/discovery/seedapply.py`: pass.
- Dry run on the real seed list, output lines:
  - `chosen: 66 (ical:venues 2, rss:organisers 55, markup 9)`
  - `left out: 3` (no-parser-site 1, robots-not-allowed 2)
  - `.../nairobi.toml: no change`
  - `.../nairobi-jsonld-proposed.txt: no change`
  - `written: nothing`
Self-check against the brief:
- Six bad site values leave the row out with a named reason (`bad-site-address`), for the good feed address: the parametrised test passes. I used `optedout.example` as the opted-out domain because that is what the fixture opt-out list holds (`blocked.example` is not on it). Held host: `ticketsasa.com/e/1`.
- Empty `site_url` and a good `https://` site are still chosen: the new test passes.
- The same holds for approved finder rows: each case runs with origin finder too.
- The dry run reports no change on both generated files: output above.
- Test count: 48 passed.
Known limits: A hand-typed site address with no scheme is now left out, even if its host is harmless. That is the fail-closed choice in the brief. The real seed list has none (all `https://`).
What is left or risky: nothing

## Founder said
nothing
