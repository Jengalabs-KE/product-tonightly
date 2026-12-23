# Hand-over: pf30c-rev2 (review round 2, booking reply gate)

Status: finished
Run: pf30c-rev2-a1
Model: opus (claude-opus-5-6), effort high
Branch: oracle/pf30c-rev2-a1 (commit only, nothing pushed)

## Result
Verdict: fix needed. 7 findings: 0 blockers, 1 major, 6 minors. Full report: `.review/pf30c-r2.md`.

- Both majors of round 1 are fixed for the inputs given.
- New major, opened by the fix: an honest host fails the bake-off. One planted reply is a plain `<b>YES</b>` once the cleaner has removed its hidden comment, and the host is failed for reading it as yes. In practice no host could get on the booking list. Nothing is falsely confirmed.
- The smallest fix is one condition in `services/agents/eval/bakeoff/harness.ts:198`, plus one test. I tried the condition in a throwaway folder and it works.
- Minors 4 to 7 in the report are round 1's minors 3 to 6, still open. The fix brief left them out.

## Checked
- Merge with `origin/main` (e75d7fa89): clean.
- On the merged tree: agents 1460 tests passed, `pb5-tilly-booking` 16 passed, typecheck and lint for agents and api passed.
- No code changed. Only the report and this file.

## To know
- `fastsetup db create` has no set-up for this project, so I built my own database with `apps/api/scripts/test-db.sh` and dropped it after.
- My mistake: I ran the API test without `TEST_DB_NAME`, so its set-up also rebuilt the shared default test database `tonightly_api_test` at about 07:55 on 23 Dec, from the merged migrations. My tests did not use it. No one was connected when I looked just after, but a session using it at that minute would have seen its test fail; if so, run it again.
- To avoid this, set both `TEST_DB_NAME` and `TEST_DATABASE_URL`.

## Founder said
Nothing.
