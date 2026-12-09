# pdrdt chk2: hand-over

Status: finished
Model: Opus 5.5, effort high

## What I did

This was a targeted check of fix2 (`git diff dbd284ef e0c18ee1`) against the two majors of `.review/pdrdt-r2.md`. I read only the fix diff, its tests and the fix hand-over. I did not trust the fix's self-check: I checked each claim with my own throwaway script, kept outside the repo. The report is in `.review/pdrdt-c2.md`.

- Major 1 (punctuation gets person names and one-word names past the rules): **fixed**. 24 punctuation variants were all skipped, and the two named texts matched nothing.
- Major 2 (the generic-title rule is a closed word list): **still open**. All seventeen titles are now skipped, and "Sunset Jazz Picnic" still counts. But the new end-word list is closed again. About 22 common two-word titles still count, such as "Gospel Concert", "Christmas Market" and "Afternoon Tea". Three of them were checked end to end, and each wrote 1 count.

## Tests run

- `timeout 900 uv run pytest -p no:warnings -o addopts="" tests/test_reddit_counts.py` (in `services/discovery`): `75 passed, 1 skipped in 0.58s`
- My throwaway attack script: outputs are quoted in the report.

## Tests not run

- `test_postgres_rerun_and_purge` (Postgres-marked): no database was set up, by design.
- No call was made to Reddit.

## Known limits

- I only checked the fix diff, as the brief asked. The round 2 minors 3 to 6 were not checked again.
- The fix makes minor 7 slightly worse: real two-word events such as "Koroga Festival" are now skipped. That is the safe direction.

## Founder said

nothing
