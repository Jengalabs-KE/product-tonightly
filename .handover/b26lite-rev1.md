# Hand-over: b26lite rev1 (review round 1)

Status: finished
Model: Opus, effort: high
Branch: claude/b26lite-rev1-a1-077af2 (reviewed `oracle/b26lite` at e51f0a7 against main at 66a47eb25)

## Result

Round 1: 8 findings: 0 blockers, 2 majors, 4 minors, 2 lows. Verdict: fix needed. Full report: `.review/b26lite-r1.md`.

- Major 1: the ticket sites are off only as sources. The nightly re-check, the link check and the top-300 job still fetch Mookh, Ticketsasa and Quicket pages (ticket links on events from other sources, and the events already stored). A probe confirmed it.
- Major 2: the per-source nightly and monthly caps ignore batches in flight and tonight's spend (`SourceBudget.charge` is never called). The builder's change also removed the old in-flight check. A probe sent 3x the cap. This is latent while zero spend is on.
- Minors: no lint run by the builder (ruff shows nothing new), Mookh `/api/` blocked only by robots.txt, Ticketsasa price range can take other amounts on the page, top-300 partial runs starve the end of the list.

## Tests

- Offline suite: 166 passed, 76 skipped (main: 148 passed, 71 skipped).
- Postgres tests: not run. There is no Supabase stack in this container, and the packaged pgvector 0.6 lacks `sparsevec`, which B25 needs. Building pgvector from source was refused. A local Postgres I started on port 5185 was stopped again.
- Ruff (E4, E7, E9, F): no new findings against main.

## Notes

- The brief with "Done when" is in the orchestrator's repo and could not be read from here. The check used the builder's self-check.
- Report only; nothing in services/ was changed.

## Founder said

(nothing)
