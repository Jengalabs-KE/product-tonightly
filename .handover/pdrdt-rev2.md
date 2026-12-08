# Hand-over: pdrdt rev2 (review round 2)

Status: finished
Model and effort: opus, high

## What I did

I reviewed the fix diff only: `git diff 6cebbda5..origin/oracle/pdrdt` (head `6fa9d7d6`). I checked it against round 1 (`.review/pdrdt-r1.md`) and the fix hand-over (`.handover/pdrdt-fix1.md`), and wrote the report in `.review/pdrdt-r2.md`.

**Verdict: fix needed.** 7 findings: 0 blockers, 2 majors, 5 minors.

- **Major 1 (failure alert never resolved): fixed.** Fail, recover, fail now resolves the alert and alerts again. I checked this with my own script.
- **Major 2 (generic titles counted as names): partly fixed.** The seven named titles are skipped. Many other common titles still count, such as "Salsa Night", "Ladies Night", "Open Mic Night", "Pool Party" and "Gospel Brunch". This is new major finding 2.
- **Major 3 (person names get round the rule): partly fixed.** Names in any letter case and plain one-word names are skipped. Punctuation still gets round both rules. A possessive like "Wanjiru's" is read as two words and matched in any case, so "My friend Wanjiru's birthday" counts. The same goes for "J. Kamau", "John-Kamau" and "Kamau, John". This is new major finding 1.
- **Minors:**
  - The alert needs the failure count to equal the threshold exactly, so a count already past it goes silent.
  - Resolve closes alerts by prefix, so it can close another source's alert.
  - A wrong type for `one_word_names` crashes the run or is silently ignored.
  - A leading "The" defeats the shared-name rule.
  - Real names are now lost, such as "Blankets and Wine" and every one-word venue.
- **Unchanged:** privacy, the terms gate and the no-double-count rule. The ruff claim (12 errors before, none added) is true. The changed test expectations are right.

Each finding has its file:line and a suggested fix in the report. I made no code changes, because this is a report only.

## Tests run

- `timeout 900 uv run pytest -p no:warnings -o addopts="" tests/test_reddit_counts.py tests/test_schedule.py tests/test_cli.py` (in `services/discovery`): `54 passed, 10 skipped in 0.79s`.
- `uv run ruff check` on the three changed Python files at base `6cebbda5` and at head: 12 errors at both, with the same codes.
- My attack checks were throwaway scripts in the session scratchpad and are not committed. They used the test file's fake Reddit transport, so no network was used and no Reddit call was made.

**Database tests not run** (no database, by design):
- the `-m postgres` tests in `tests/test_reddit_counts.py` and `tests/test_schedule.py`
- the resolve call against a real Postgres `discovery_alerts` table

I checked `AlertBook.resolve` on an in-memory SQLite copy of that table instead.

## Known limits

- I did not review the whole build again, only the fix diff, as the brief says.
- The Postgres alert path was checked by reading the code and on SQLite, not on Postgres.

## What is left or risky

- This was the last review round, and 2 majors are left (report findings 1 and 2). Both are in `make_matcher` and `_person_like` in `reddit_counts.py`. Both would be fixed by working on `norm_name` words with articles and one-letter tokens dropped, plus an event-title rule ("<word> Night", "<word> Party" and so on).
- The source still ships switched off, and the terms gate is closed. Neither major can cause a wrong count until someone opens the gate.

## Founder said

nothing
