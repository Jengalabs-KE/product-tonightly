# Hand-over: p11schema rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), high
Branch: claude/p11schema-rev1-a1-e8nfmv (cloud). Reviewed `oracle/p11schema` (c5968d3) against `main` at 1788b1b94.

## Result

Verdict: fix needed. 17 findings: 0 blockers, 1 major, 12 minors, 4 lows. Tests: pass, with the harness notes in the report. Attacks: 40; 2 worked (both are the major).

The major: `private.use_standing_approval` lets `booking_cancel_on_swap` through after the replacement attempt has ended, and even with no replacement at all. The agent could then cancel the group's confirmed table with nothing in its place. plan/12 2.4 says that approval expires when the replacement attempt ends.

The Done-when items hold, with two exceptions. `love` is still accepted on a member's open vote (the spec keeps it; the brief says refuse it; Nilay or the orchestrator decides). And the organiser-only approval can be got round by insert.

Full report: `.review/p11schema-r1.md`.

## What I ran

- A local PostgreSQL 16 with PostGIS and pgTAP in this container. auth, realtime, storage and vault are small stand-ins. pgvector 0.6 lacks `sparsevec`, so in a scratch copy of the two B25 search migrations only, `sparsevec` became `text`.
- All 42 migrations applied from scratch.
- All 22 SQL test files: 2586 checks pass. The exception is 015 #29, which fails the same way on `main` in this harness (Realtime stand-in ordering).
- G2 applied onto a `main` database that already held data.
- The branch merged with today's `main` (3b27c12): it builds and the G2 tests pass.
- 40 attacks, including three concurrency runs with two sessions.
- Not run: the API vitest suite. It needs the Supabase Docker stack, which this container does not have.

## Next

The builder fixes finding 1 (and any minors the orchestrator picks up) in round 2. Minors go to OPEN-ITEMS.md if round 2 is clean. Finding 8: rename the G2 migration timestamps after `main`'s newest before merging.

## Founder said

Nothing in this session.
