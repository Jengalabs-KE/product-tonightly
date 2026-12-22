Status: finished
Model and effort I ran as: sonnet, medium
Result: check 2 passed. Fixed: 1, Still open: 0. Report: .review/pbp12-c2.md
Tests run:
- `python3 -m unittest ops/tools/tests/test_copylint.py` (pytest is not installed): "Ran 44 tests ... OK"
- `copylint.py words`: "107 words (en 59, sw 48), 0 problems"
- `copylint.py scan`: exit 1, "1309 files, 25 banned, 47 held, 0 waived" (same as base)
Push: not pushed; the brief's top line says never push, so I committed only.

## Founder said
nothing
