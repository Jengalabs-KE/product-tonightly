# Hand-over: plmn01 rev1 (review round 1)

Status: finished
Model: Opus 5.5, effort high
Branch: claude/plmn01-rev1-a1-2jo8wq, started from oracle/plmn01 at 67ce2fa (base 31781ed).
Report: `.review/plmn01-r1.md`

## Founder said

Nothing typed in this session.

## Result

- Round 1, 4 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.
- Round 1 was earned: the fix brief had a Done when, and the builder's hand-over has its runs, self-check and known limits.

## The five fix findings

1. Preview does not know opt-outs: partly fixed. The flag and the sentence are right and in the SQL's order, and the parity test covers them. The reader (data.ts) still does not fill the flag, so the screen still says "Ready to publish" for an opted-out member. Reason holds (data.ts was outside the list). Minor.
2. Approve with no reason via a forged `claim.decide`: not done. Reason half holds: the SQL side needs a migration, but a refine in contract/admin.ts would not have broken the db tests (they skip the contract) and was inside the list.
3. Same as 2: not done, same answer.
4. Fixture phone: fixed with `fakePhone("venue", …)`.
5. Harness not self-contained: not done. Reason holds: the finding text was cut off and is not in git.

## Tests

- apps/admin `npx tsc --noEmit`: clean.
- apps/admin collections unit project: 33 passed.
- collections db project: NOT RUN (no database here). The two changed db tests are named in the report; the server DB gate must run them.

## Next

- A fix round for findings 1 to 4 needs data.ts and the collections SQL file on its list (findings 1 and 4) and contract/admin.ts plus a unit test (finding 2). The SQL reason check for `verify` needs a migration, which is a database change to name for Nilay.
- Get the full text of fix finding 5 before it is briefed again.
