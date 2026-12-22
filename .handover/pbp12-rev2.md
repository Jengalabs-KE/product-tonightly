# Hand-over: pbp12 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/pbp12-rev2-a1-4rxioh (from oracle/pbp12 at 240c71b6)

## Result

Report: `.review/pbp12-r2.md`. Round 2 has 5 findings: 0 blockers, 1 major, 3 minors and 1 low. Tests: pass. Verdict: fix needed.

Round 1 majors:
1. JSX text with an entity or `;`: fixed. All six round 1 strings (and a hex entity) are banned now. Some `;` shapes still drop text (minor 2).
2. Formatter-filled countdowns: fixed. Every line round 1 named is held, and `--strict` fails on them.
3. Drop streak "N days in a row": fixed. All four playParts lines are held.
4. Swahili word order: part fixed, still open. The seven round 1 strings are banned. But "Zimesalia dakika 10", "Imebaki saa 1", "Imesalia sekunde 30" and "Zimebaki tiketi chache" pass (major 1). The fix is two regex rows.

The hand-over's counts are right: an old-against-new scan of every finding gives banned 25 (same lines) and held 24 to 47 (the 23 named lines). The new "one phrase, one report" rule cannot hide a banned hit under a held one.

## Checks run

Only the four the brief named: `pytest ops/tools/tests/test_copylint.py` (44 passed), `copylint.py words` (106 words, 0 problems), `opscheck.py validate` (OK), `copylint.py scan` (exit 1 as expected: 1309 files, 25 banned, 47 held, 0 waived). Probes used the tool's own `scan` and `text` commands and three short scripts in a scratch folder outside the repo. No database test, no GitHub Actions.

## Founder said

Nothing.
