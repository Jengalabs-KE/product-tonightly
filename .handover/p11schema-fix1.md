Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major in .review/p11schema-r1.md (finding 1) with a new migration that replaces `private.use_standing_approval`. A `booking_cancel_on_swap` approval now passes only while a booking that replaces the old one is `confirmed`.
Files changed:
- supabase/migrations/20261203140200_g2_03_swap_cancel_gate.sql (new)
- supabase/tests/g2_holds_approvals_test.sql (7 new checks, 81 to 88)
- supabase/README.md
- .handover/p11schema-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 (major) swap cancel true after replacement ended, or with none | gate returns false unless a booking with `replaces_booking_id = for_target` is `confirmed`; refused tries do not use up the approval | g2_holds_approvals checks 63 to 69: no replacement, waiting (`sent`), `declined`, `no_reply` all false; `confirmed` true. Each case uses a fresh approval. Before the fix, checks 63 to 66 failed (have true, want false); after, all pass |

Findings 2 to 17 are minors and lows. Per the brief they are not touched (the new function has no line I changed that one of them cites).

Tests run and result:
- All 43 migrations applied from scratch on local PostgreSQL 16 (PostGIS, pgTAP, pgvector): `applied-all`. Stand-ins for auth, storage, realtime and vault; in the B25 search migrations only, `sparsevec` was replaced by `text` and `hnsw.iterative_scan` removed in a scratch copy (pgvector here has no sparsevec). Nothing in the repo was changed for this.
- g2_holds_approvals_test.sql: 1..88, 88 ok (was 81)
- g2_group_loop_test.sql: 1..132, 132 ok
- Whole supabase/tests folder (22 files): all green except 015_b09_api_test.sql checks 14, 27, 29, 30. These are my stand-ins: the auth.users stand-in lacks `instance_id`, and the realtime stand-in does not record Realtime rows. The round 1 reviewer saw the same family of harness failures, and G2 does not touch that code. 001: 1432 ok.
- No lint or TypeScript run: no TypeScript changed. Docker/Supabase stack not available in this container; the API vitest suite was not run.

Self-check against the brief:
- Each blocker and major has a fix and a test: round 1 has 0 blockers and 1 major; fix and tests are in the table above (fail before, pass after).
- No file outside the list changed: only the four files above (check with `git diff --stat a4553ad..HEAD`).
- Hand-over says `Status: finished` and is pushed: yes.
Known limits: The harness is not Supabase's own (stand-ins above). The migration timestamp 20261203140200 sorts before main's newer migrations (finding 8, a minor, left for the Mac merge to rename).
What is left or risky: Minors 2 to 13 and lows 14 to 17 from round 1 are open. Decision 144 says review stops on a round with no blocker or major.

## Founder said
nothing
