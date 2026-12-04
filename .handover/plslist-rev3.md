# Hand-over: plslist rev3 (review round 1, attempt 1)

Status: finished
Model and effort I ran as: opus (Opus 5.5), effort high
Branch: claude/plslist-rev3-a1-ncsuyr, based on origin/oracle/plslist (b7dcb192)

What I did: Reviewed `oracle/plslist` at b7dcb192 against `main` at 78d1ac25 and wrote `.review/plslist-r1.md` (Round 1).
Result: 15 findings, 0 blockers, 0 majors (12 minors, 3 lows). Tests: pass. Verdict: minors only.

- The old major (claim check could be got round) is fixed. I put the old weaknesses back on a scratch copy of the test and tests (a), (b) and (c) failed, so the new tests do test the fix. Restored.
- rev1's majors 1, 2 and 4 stay fixed.
- New minors: name, title and keywords are checked only against the banned list; the skip list of headings and labels applies anywhere (an "Account deletion." line passed); row 13 does not mention the staging seeded sign-in.
- rev2's minors and lows 2 to 12 all still hold on current main.

Files changed: .review/plslist-r1.md, .handover/plslist-rev3.md
Tests run:
- `pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: `Tests 73 passed (73)`
- `pnpm --filter @tonightly/tests lint`: clean
- `pnpm --filter @tonightly/tests typecheck`: clean
No full suite, no GitHub Actions. Nothing submitted, uploaded or signed up for. Scratch edits restored; nothing of them committed.

## Founder said

nothing
