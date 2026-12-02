# Hand-over: b26lite rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5, effort high (cloud session)
Branch: claude/b26lite-rev2-a1-fakd2n. I reviewed `oracle/b26lite` at b211292 against main at 66a47eb25. The fix diff since round 1 is 8f017fb..b211292.

## Result

Round 2: 8 findings: 0 blockers, 2 majors, 2 minors, 4 lows. Verdict: fix needed. Full report: `.review/b26lite-r2.md`.

- Round-1 major 1 (switched-off ticket sites fetched): fixed for fetching. The hold works on every path I tried. But it adds a new major. A held link still uses a re-check page from the tick's budget and is never rescheduled. With 60 or more held events due (Nairobi's budget per tick), the nightly re-check checks nothing else, so cancellations and sold-outs go unseen. A probe confirmed it.
- Round-1 major 2 (caps ignore batches in flight): fixed for S readings only. Second-pass L readings in flight are counted at the S estimate (300 instead of 6,000). A probe sent 3.4x the cap. This is latent while zero spend is on.
- Minor: the hold misses `quicket.com`, which the code's own ticket-host list names, and any other domain or short link of the three sites.
- Lows: round-1 items 6, 7 and 8 are still open. `lxml` is imported but not declared as a dependency. Merge commit subjects name the vendor branch prefix (orchestrator, decision 146).

This is a normal build at round 2 and it still finds no blocker, so Nilay does not need to be told. Per decision 144, the cap of 2 rounds is reached. Each major left (findings 1 and 2) gets one fix and one targeted check (`.review/b26lite-c2.md`).

## Tests

- Offline suite: 179 passed, 79 skipped. This matches the fix hand-over.
- Ruff (E4, E7, E9, F): 35 findings, the same as base. None are new.
- Postgres tests: not run. There is no Supabase stack here, and pgvector `sparsevec` is missing, as in round 1. The new SQL in `Extractor._room` has not been run on Postgres.
- Two probes ran offline and were not committed.

## Notes

- Report only; nothing in services/ was changed.
- Hard rule 1 and zero spend still hold.

## Founder said

(nothing)
