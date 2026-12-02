# pllo chk2: targeted check of the round 2 fix

Status: finished
Model and effort I ran as: opus, high (attempt 2)

Attempt 2: attempt 1 finished this check, but the kit refused its report file name. I copied its .review/pllo-c2.md and this hand-over from claude/pllo-chk2-a1 (files only, none of its commits), checked both findings against visitor.ts at f382a1e, and confirmed them: `v` and `lo_v` share mint/parse/sign (lines 31-45), and the cookie is read first with `verified` false (line 76). One change: finding 1 now points at line 76 (the cookie-first line), not 78. I re-ran apps/api linkouts.test.ts in memory (22 passed) and apps/api tsc (pass). The text below is attempt 1's, and it holds.

What I did: one targeted check (not a round) of the round 2 fix only: .handover/pllo-fix2.md, commit a4cf3bf and its tests. The report is in .review/pllo-c2.md: Check 2, Fixed 0, Still open 2, Tests pass.

Result:
- Round 2 major (finding 1, crowds on one network undercounted) is still open. It is fixed only for a person's first tap of the day. After that the `lo_v` cookie that the `v` tap set wins, and the cap applies again: 25 real `v` people on one IP count 21 on their second listing.
- New major, made by the fix: `v` tokens and `lo_v` cookies share one format and one signature. So any cookie value from a cookie-less tap works as `?v=`, and `v` is now uncapped. One IP counted 50 (it was 21 before the fix), with no limit. The H9 link-out number can be inflated by a short script.
- Minors 2, 3 and 6 that the fixer changed hold, each with a passing test.
- Under decision 144 a targeted check that leaves one open means Nilay is told.

Tests: apps/api linkouts.test.ts (in memory) 22/22 pass; apps/api tsc and eslint pass. linkouts-db.test.ts was not run: there is no Docker in this container, and the stack would not fit the time box. My attack tests were temporary and are deleted. Nothing is committed but the report and this hand-over.

Self-check against the brief: I read only the fix2 diff and its tests. I touched no code and committed only .review/pllo-c2.md and this file (the brief's rule says to write pllo-c2.md instead of the round report pllo-r3.md). No main changes, no personal data, no spend.

## Founder said

(nothing in this session)
