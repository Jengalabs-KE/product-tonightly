# Hand-over: g2loop2 rev1 (review round 1)

Status: finished

Model and effort: opus, high.

What I did: reviewed `git diff 801de84...origin/oracle/g2loop2` (migration g2_06, its test, the one changed section of `g2_group_loop_test.sql`, the README) against the goal and the build hand-over, attacked the vote-total privacy, and ran the diff's database tests. I fixed nothing (report only).

Report: `.review/g2loop2-r1.md`. Findings 7: blockers 0, majors 1, minors 3, low 3. Tests: pass. Verdict: fix needed.

The major: on a group-loop plan with open voting on, any member who has not voted reads every vote (and who passed) straight from `public.votes`. The policy `votes_read` lets them, and the API lets a loop plan have open voting. The new gate on `plan_vote_totals` does not cover this. I confirmed it on the local database with a throw-away probe (deleted, not committed).

Round 1 was earned: "Done when" has a test per line, the builder pasted the test output, and the self-check with known limits is in the build hand-over.

Tests run:
- `dockerd` started by hand; network `supabase_network_tonightly` created with the 127.0.0.1 bind.
- `pnpm db:start`, `pnpm db:reset`: pass.
- `pnpm exec supabase test db supabase/tests/g2_loop_followups_test.sql supabase/tests/g2_review_fixes_test.sql supabase/tests/g2_group_loop_test.sql`: `Files=3, Tests=207, Result: PASS`.
- No GitHub Actions run. The Docker daemon I started for the tests was later stopped at its time limit, so the local Supabase stack is no longer running (nothing else touched).

Next: a fix round for finding 1 (and the minors, if the orchestrator wants them), then review round 2.

Blocked on: not blocked.

## Founder said

Nothing.
