# Hand-over: plmn14 rev1 (review round 1)

Status: finished
Model: Opus 5.5, effort high
Branch: claude/plmn14-rev1-a1-uo6wq0 (from oracle/plmn14 at fa42aab)

## What I did

- Reviewed `git diff origin/main...origin/oracle/plmn14` (base b93662a): `services/notify/src/policy.ts` (`planCapHold`), `tests/unit/notify-plmn14-fix1.test.ts`, `.handover/plmn14-fix1.md`.
- Report: `.review/plmn14-r1.md`. Round 1, 4 findings: 0 blockers, 0 majors, 2 minor, 2 low. Tests: pass. Verdict: minors only.
- Round 1 was earned: the fix brief had a "Done when" with a test, the builder pasted test and typecheck summaries, and the self-check and known limits are there. The missing lint line: I ran eslint on `policy.ts` and it is clean.

## The three fix findings

1. Co-organiser cap (`facts.ts:121`): rightly left; the plan owner settles the cap first. The hand-over's reason is slightly wrong: the co-organiser column is on `main` already, `facts.ts` just does not read it (report finding 4).
2. Second change (`policy.ts`): fixed and right. A second change now counts against the plain cap of 2. Full table in the report. The new test fails on `main` and passes on the branch. Open point for the plan owner: a quick re-pick and its resulting place change count as two changes (report finding 2).
3. In-app type and the master push switch (`policy.ts:207-208`): rightly left. The fix breaks two tests in `services/notify/test/`, which is outside `tests/**`. Checked both tests.

## Tests run

- notify `plan-cap.test.ts` + `policy.test.ts`: 119 passed. notify typecheck: clean. eslint `src/policy.ts`: clean.
- tests `unit/notify-plmn14-fix1.test.ts`: 3 passed; with `main`'s `policy.ts`, 1 failed (as it should).
- Not run: database tests (no database here).

## Next

- A later part that may touch `services/notify/test/` should move the new cases there (finding 1), and can take finding 3 with the two test updates.
- Plan owner: which wins when a re-pick's result and the reminder compete for the third slot (finding 2).

## Founder said

Nothing.
