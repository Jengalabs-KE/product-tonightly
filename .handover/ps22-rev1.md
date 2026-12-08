# Hand-over: ps22 rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/ps22-rev1-a1-0je2l2 (started from origin/oracle/ps22, c6868bbd)
Report: `.review/ps22-r1.md`

## Result

Round 1: 11 findings: 0 blockers, 1 major, 8 minors, 2 lows (full list in the report). Tests: pass. Verdict: fix needed.

- Major (finding 1): the lift is built from share-capped levels. If a place's main signal doubles (usually saves), it still reads as "as usual" (lift 1.00). If its history has only one kind of signal, it can score below a flat place (0.80 vs 1.00) and land in Reliable. I checked this by calling the real `scoreTrending`. Fix: build recent and normal from uncapped weighted counts. Keep the cap only in the floors and the heat tie-break.
- The minors cover:
  - T22 is only half met: the category normal is used only for items with no history (2).
  - New and risen items are sorted on one scale, and the 20-item limit applies before the rows are split (3).
  - RSVPs still count for cancelled and superseded results (4).
  - The "never under 3" privacy floor counts per person per day, not per different Plan (5).
  - One group plus its menu taps can put an item on the list (6).
  - The score unit changed, which affects `auto_publish_score` and floods the admin queue on the first run (7).
  - The jump hold now compares lifts (8).
  - Some test cases are missing (9).
- Lows: the latest-result scan is unbounded (10), and the orchestrator's merge message names the vendor branch (11).

## Round 1 earned

Yes. The build brief had a "Done when" with a test per edge case. The builder pasted their test, typecheck and lint output. The self-check and known limits are in `.handover/ps22-build.md`.

## "Done when" (build) and "Look for" 5

The report checks each line of the build's "Done when" and answers each point of "Look for" 5: the formula change, privacy, the migration line by line, lift as the score, and RSVPs for every result.

## Tests run

- `pnpm install --frozen-lockfile`: installed. Exit 1 on ignored build scripts, as expected.
- `timeout 900 pnpm --filter @tonightly/ranking exec vitest run test/trending.test.ts test/trendingJob.test.ts`
  ```
  Test Files  2 passed (2)
       Tests  74 passed (74)
  ```
- `timeout 900 pnpm --filter ./apps/mobile exec vitest run src/features/explore/__tests__/trending.test.ts`
  ```
  Test Files  1 passed (1)
       Tests  5 passed (5)
  ```
- Typecheck of ranking and contracts: it fails only on unbuilt workspace packages (`@tonightly/fixtures`, `@tonightly/geo`), and in no file this part changed. I did not build those packages here.
- pgTAP and the migration: not run. This container has Postgres 16 but no PostGIS, pgvector or pgTAP, and no Docker daemon. They are still owed at the server gate (list in `.handover/ps22-build.md`).
- I checked findings 1, 3 and 6 with a throwaway script in the scratchpad. It is not committed.

## Founder said

(nothing said in this session)
