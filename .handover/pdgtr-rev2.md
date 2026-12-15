# Hand-over: pdgtr rev2 (review round 2)

Status: finished
Model: Opus 5.5 (cloud session), effort: high
Branch: claude/pdgtr-rev2-a1-84dd7o, started from oracle/pdgtr at bd4a0d0.

## Result

Report: `.review/pdgtr-r2.md`. Verdict: minors only. Tests: pass. Findings: 2 (both minor), 0 blockers, 0 majors.

- Round 1 major 1 (circular import): fixed. 13 fresh-interpreter import orders, plus store-only purge and takedown, all OK.
- Round 1 major 2 (a person's name in another script stored): fixed for letters and digits. Cyrillic, Arabic, Chinese,
  Amharic, Greek, Hebrew, mixed-script words, look-alikes, non-ASCII digits and a name past the 120-character cut are
  all dropped and nothing of them is stored.
- New minor 1: a name spelled in letter-shaped symbols (🅹🅰🅽🅴, 🇯🇦🇳🇪) is still stored raw (forged input).
- New minor 2: a known venue with ø, ß, æ, ł or đ in its name can no longer be kept; the fix1 hand-over's reason is
  wrong and the README does not say so.

## Tests run

- `timeout 900 uv run pytest tests/test_search_trends.py tests/test_adapters.py tests/test_cli.py tests/test_schedule.py tests/test_store_freshness_takedown.py tests/test_writer.py`: `97 passed, 32 skipped`
- `timeout 900 uv run pytest tests/test_search_trends.py`: `59 passed, 1 skipped`
- Offline attack scripts (scratchpad only, not committed): import orders, name cases, venue recall.

Owed to the server gate: Postgres tests of `tests/test_search_trends.py` and `supabase test db`.

## Founder said

(nothing)
