# Hand-over: g2loop2 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/g2loop2-rev2-a1-5r0hj7, started from oracle/g2loop2 at 0d61f58.

What I did: Reviewed only the fix diff since round 1 (`git diff de546ca9..origin/oracle/g2loop2 -- supabase`, commit 8c039f85). I ran the diff's tests and 34 attacks on a throw-away probe (rolled back, not committed). The report is `.review/g2loop2-r2.md`.

Result:
- Round 1 major (finding 1, `votes_read` on a loop plan with open voting): fixed. A member who has not voted reads 0 rows of `votes` and 0 of `plan_vote_totals`; after voting they read all; after their vote is deleted they read 0 again.
- Minors 2 and 7: fixed (minor 2 for inserts).
- Minors 3, 4, 5 and 6 were left on purpose and are unchanged.
- One new low: the re-pick ask guard runs on insert only, so a service-role UPDATE can move an ask onto a cancelled plan. No app role and no API route can do this today.
- Findings: 1. Blockers: 0. Majors: 0. Tests: pass. Verdict: minors only. Attacks: 31. Attacks that worked: 0.
- Outside the diff (already given to plg3v1 by the build hand-over): the API route `planTotals` still gives counts to any loop-plan member.

Files changed: .review/g2loop2-r2.md (new), .handover/g2loop2-rev2.md (new).

Tests run and result:
- `timeout 900 pnpm db:start` (dockerd started by hand, network `supabase_network_tonightly` made with the localhost bind): up.
- `timeout 900 pnpm db:reset`: pass.
- `timeout 900 pnpm exec supabase test db supabase/tests/g2_loop_followups_test.sql supabase/tests/g2_review_fixes_test.sql supabase/tests/g2_group_loop_test.sql supabase/tests/001_coverage_test.sql supabase/tests/009_plan_privacy_test.sql`: "All tests successful. Files=5, Tests=1766, Result: PASS".
- No GitHub Actions run.

Blocked on: not blocked.

## Founder said

Nothing.
