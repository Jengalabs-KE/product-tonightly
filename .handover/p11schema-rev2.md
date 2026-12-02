# Hand-over: p11schema rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), high
Branch: claude/p11schema-rev2-a1-4snlp9 (cloud). Reviewed `oracle/p11schema` at 08f917c against `main` at 1788b1b94. I read only the fix since round 1 (a4553ad..08f917c).

## Result

Verdict: minors only. There are 3 findings: 0 blockers, 0 majors and 3 minors. Tests: pass, with the harness notes in the report. Attacks: 25, and none reached a blocker or a major.

The round 1 major is fixed, with a test. The swap-cancel approval now passes only while a replacement table is confirmed. The new checks fail on the code before the fix and pass after it.

The three new minors are all in the new gate:
1. The approval is not tied to one replacement attempt. A later confirmed attempt, or one the organiser reported on the self route, still opens it.
2. A replacement booking from another plan opens the gate.
3. The gate does not lock the replacement row, so a venue cancel that is happening at the same moment can slip past it.

Round 1 minors 2 to 17 are unchanged and stay open, for OPEN-ITEMS.md.

Full report: `.review/p11schema-r2.md`.

## What I ran

- Local PostgreSQL 16 with PostGIS, pgTAP and pgvector 0.6. auth, realtime, storage and vault are stand-ins. In a scratch copy of the B25 migrations only, `sparsevec` became `text`.
- All 43 migrations applied from scratch. Then the full SQL folder: 22 files, 2593 checks. Everything passes except 015 #29, which fails the same way on `main` (my harness).
- The new swap checks run against the code before the fix (a4553ad): checks 63 to 67 and 69 fail, as they should.
- The branch merged with today's `main`: 46 migrations build, and the G2 files pass. 001 #11 and 015 #29 fail the same way on `main` alone.
- 25 attacks on the gate, including two concurrency runs with two sessions.
- Not run: the API vitest suite and lint. There is no Docker stack here, and no TypeScript changed.

## Next

Review ends: a round with no blocker and no major. The orchestrator copies the three minors here, plus round 1 minors 2 to 17, into OPEN-ITEMS.md. Before the Mac merge, rename the G2 migration timestamps (now three files, …140000 to …140200) so they come after `main`'s newest (round 1 finding 8).

## Founder said

Nothing in this session.
