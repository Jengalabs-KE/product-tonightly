# Hand-over: plg3m3 rev2 (review round 1)

Status: finished
Model: opus, effort: high (a fresh review session; it did not write this code)
Branch: claude/plg3m3-rev2-a1-e6pzt3, from origin/oracle/plg3m3 at e35c3567

## Result

Report: `.review/plg3m3-r1.md` (Round: 1). Verdict: **minors only**. 14 findings: 0 blockers, 0 majors, 9 minors, 5 lows. Tests: pass.

- All three old majors are fixed.
  - The contract tests now run and pass: 16 of 16, run here on a local Supabase stack.
  - The draft route exists and works.
  - The source-row lock stops two live repeats at once. The same-time test passes, and the SQL is right against the real schema and driver.
- Old minor 10 no longer holds: plg3n1 now lists `crew_weekly_prompt` and reads `payload.crewId`. Old minors 4 to 9 and lows 11 to 13 still hold.
- New:
  - The typed client drops `issues`, so the app cannot read `livePlanId` (minor).
  - The 409 gives the live repeat's id to old members who are not in it (minor).
  - A merge conflict with main in `plans/routes.ts`, from plg3d's `createLoopPlan`. The two parts fit once it is resolved (minor).
  - No index on `repeat_of_plan_id` (low).
  - A dropped space in `routes.ts` (low).
- Round 1 earned: the builders never ran the contract file. This review ran it and it passes, so I did not count that as an open major. The report says so, so the orchestrator can count it strictly if it wants.

## How the database tests ran here

1. Started `dockerd`, then `bash scripts/db-start.sh -x studio,imgproxy,mailpit,postgres-meta,edge-runtime,logflare,vector,supavisor,kong,postgrest`. The script's own network step failed the first time, so I created the network `supabase_network_tonightly` with the 127.0.0.1 bind by hand first.
2. `test-db.sh` failed on its normal path when it copied the managed schemas ("schema private does not exist"). So I stopped this stack's auth, realtime and storage containers and used `TEST_DB_FROM_TEMPLATE=1`.
3. The session environment sets `TEST_DATABASE_URL` to a port with no server, so I set it to the local stack (127.0.0.1:54422) for each run.

The `test-db.sh` failure may be worth a look for other cloud sessions. It is not part of this review.

## Next

- An optional fix round for the minors. Findings 4 to 6 and 9 are in this part's files. Findings 1, 7, 8 and 10 need files outside the list.
- Resolve the conflict with main (finding 3) when this branch merges.
- Nilay: confirm the preset ids `dinner`, `drinks`, `picked` (finding 12).

No code was changed (report only). No CI was run and no workflow was touched.

## Founder said

(nothing typed by the founder in this session)
