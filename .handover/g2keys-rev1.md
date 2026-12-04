# Hand-over: g2keys rev1 (review round 1)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g2keys-rev1-a1-hxfa81
Base: oracle/g2keys at 8a396b57 (reviewed `git diff 77790df9..8a396b57`)

## Result

Report: `.review/g2keys-r1.md`.
- Findings 6: blockers 0, majors 0, minors 4, low 2.
- Tests: pass. Verdict: minors only. By the brief's rule (no blocker, no major, tests pass), review of g2keys ends here.
- The round was earned: the builder's hand-over has a definition of done mapped to tests, pasted test counts, and
  known limits.
- Every line of "What must be true" is met; the table in the report gives the proof for each line.

## Findings in short (all for plg3s3 or collect, none blocks this branch)

1. minor: totals and reads (`plan_totals_payload`, `plan_vote_totals`, `openVotes`, `myVotes`, a search count) do not
   filter by `kind`, so a re-pick row would count twice. Nothing writes a `repick` row today (no API path, and
   clients have select only), so no wrong count can happen yet.
2. minor: `clearVote` (`votes/routes.ts:94`) would also delete a re-pick row. Not reachable today.
3. minor: the warehouse keys votes on `(pitch_id, user_pid)` (`services/warehouse/tonightly_warehouse/specs.py:61`),
   and `wh_export.votes` has no `id` or `kind`. That is code still on the old key, and the builder did not name it.
   It must change before re-pick rows exist.
4. minor: a guest who voted on a place cannot re-pick vote it (guest key unchanged, as the brief asked); the spec
   takes re-pick votes by link, so plg3s3 must decide.
5. low: migration version 20261206100000 is unique, but it is older than main's head (20261207130000). Renumber at
   collect, or use `--include-all` on any shared database.
6. low: `supabase/README.md` has no row for g2_05.

## Tests I ran

On my own local Postgres 16 database `g2k_rev1_test`, port 54433, with stand-in Supabase schemas. All 49 migrations
applied.
- pgTAP `g2_vote_keys_test.sql` 17/17
- pgTAP `g2_group_loop_test.sql` 132/132
- vitest `votes-keys`, `plan-rules`, `plans`: 3 files, 37 tests passed
- api typecheck: clean

I stopped the server I started.
Not run: anything outside the brief's list.

## Files changed

- `.review/g2keys-r1.md` (new)
- `.handover/g2keys-rev1.md` (new)

No code changed: this is a review only.

## Founder said

(nothing in this session)
