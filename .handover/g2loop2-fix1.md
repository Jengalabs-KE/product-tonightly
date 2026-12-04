Status: finished
Model and effort I ran as: sonnet, medium
What I did: Replaced policy `votes_read` (edited g2_06 in place; it is not on main) so that on a loop plan the open-voting branch also needs the reader's own vote (new `security definer` helper `private.plan_votes_open_to_me`). The re-pick ask guard now refuses cancelled, expired and happened plans ("this plan is over"). Added the tests for both and for minor 7.
Files changed: supabase/migrations/20261207151000_g2_06_loop_followups.sql, supabase/tests/g2_loop_followups_test.sql, supabase/tests/001_coverage_test.sql, supabase/README.md, .handover/g2loop2-fix1.md
Wiring files touched: supabase/tests/001_coverage_test.sql (added `plan_votes_open_to_me` to the list of functions the app roles may call)
Tests run and result: `pnpm db:reset` then `pnpm exec supabase test db` on g2_loop_followups, g2_review_fixes, g2_group_loop, 001_coverage, 009_plan_privacy: pass. "All tests successful. Files=5, Tests=1766 ... Result: PASS". Before the fix the new file failed 5 of 72 (the three over-plan asks, the "none stored" check, and the loop-plan votes read).
Self-check against the brief:
- Loop plan, open voting, member with no vote reads no other row: new check, was failing before the fix, passes.
- After their own vote they read the others' rows, own row always readable: two checks, pass.
- Loop plan without open voting, plain plan with and without open voting, stranger reads nothing: checks, pass.
- Re-pick ask on cancelled, expired, happened refused: one check each (plus "none stored"), pass.
- Draft plan, out guest, unapproved guest refused: three checks, pass.
- Earlier G2, coverage and privacy tests pass: pasted above.
- Finding 1 (major): fixed. Minors 2 and 7: fixed. Minors 3, 4, 5, 6: left on purpose.
Known limits: "own vote" on a loop plan means any vote row of the reader on that plan (same as the totals view); a guest's votes are not read through this table by app roles at all.
What is left or risky: minor 3 (what counts as "your own vote", needs a product decision with plg3v1); minor 4 (old `plan_results` readable after a re-open); minors 5 and 6. Because g2_06 was edited in place, any database that already applied it needs a reset (it is not on main).

## Founder said
nothing
