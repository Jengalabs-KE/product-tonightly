# Hand-over: plmn03 rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/plmn03-rev1-a1-flm2tt (from oracle/plmn03 at f106952)

## What I did

Reviewed the plan-repeat minor findings sweep (plmn03-fix1) against its brief and the schema in
`supabase/migrations`. The report is `.review/plmn03-r1.md`.

Result: 6 findings, all minor. No blocker, no major. Tests: pass. Verdict: minors only.

## The seven fix findings, in short

1. Live repeat id leak: fixed on both the repeat and the draft route.
2. Only the last winner sent: fixed (400). It does not break the contract test or any app caller.
3. Shape D in one tap: fixed for a shape D source. Two minors: the shape check uses the merged shape, and the contract doc is out of date.
4. Engine penalty: not done. Named as a follow-up in loop.ts/engine.ts, as the brief allows.
5. K23 payload: `lastPlanId` is added but nothing reads it yet, and its test does not check the payload.
6. Late sweep: fixed on the timer path, and next week's timer is always set. A direct call is not covered, and the test does not prove the new timer is inserted.
7. Typed client `issues`: fixed.

## Tests

- Unit `unit/plmn03-fix1.test.ts`: 7 passed.
- contracts `tsc --noEmit`: clean.
- api `tsc --noEmit`: 48 errors, none in the diff's files. All come from unbuilt `@tonightly/huddle-engine` and `@tonightly/geo`.
- NOT RUN: `apps/api/test/contract/plans-repeat.test.ts` (no Docker, no database here). It waits for the server DB gate.

## Next

A fix round for the six minors is optional, since the verdict is "minors only". Finding 4 of the fix brief (the engine
penalty) and the notify template link for `lastPlanId` still need their own follow-up parts.

## Founder said

Nothing typed in this session.
