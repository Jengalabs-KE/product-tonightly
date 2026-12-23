# pwalk3: walk 3 of 16, web, plan to decision, organiser and friend

Status: finished
Ran as: opus, effort high (as the brief sets it; I cannot read the setting from inside the session).
Walked: `7debf0ce3f0a9b51eb15a460d718582e29dbda85` (`oracle/stack-1224d`), in its own folder. This branch starts from `main` and holds only the report.

## Result

Blockers 0, majors 4, minors 21. 9 of 9 rows walked, 7 to walk again. The report is `.review/pwalk3-r1.md`.

1. A chat message goes out twice when the answer is lost on the way back.
2. A plan is made twice in the same way. One repair can fix both.
3. `/plans` says "our side" when the person is offline.
4. When time is up and nothing can win, the page promises a lock that never comes. pxvoterules may already cover this: please compare it with that brief.

## Founder said

Nothing typed in this session beyond the brief and its change of 24 Dec.

## Done when

- Every row has a result: **done**, 9 of 9.
- Each row not walked has its reason: **done**, there are none.
- The counts at the top agree with the table: **done**.
- Every process and database I started is stopped: **done**. The web server, the API, the browser, the local database and Docker are stopped, and ports 5186, 5188, 5189 and 54422 are free.

## Set-up lines that were wrong

- `pnpm db:start` failed with "network supabase_network_tonightly not found". Making the network by hand, as the brief says, fixed it.
- The API and the web also got `GUEST_GATEWAY_SECRET` with the journey's made-up value, from `tests/journey/support/env.ts`.
- `PW_CHROMIUM` was not needed: the walk used its own script, not the journey's tests.
- To let a plan lock by its timer with SQL, move `plans.deadline`, set `custom_deadline` to true in `plans.settings`, and add a row to `job_timers`. Moving `deadline` alone does nothing.
- An account can make 10 plans an hour. A walk needs more than one organiser.

## Known limits

- Table B's seven tasks are not in this commit. pxvoterules and pxneworg had no branch I could read, so I could not check what they fix. I read the hand-overs of pxcalledoff, pxclosevote, pxrules and pxanyage.
- The lost answers in majors 1 and 2 were made by cutting the server's answer in the browser, not by a real poor network.
- One browser only (Chromium). No real phone.
- The two "slow connection" pages were `/plans` and `/plans/[planId]`.
- `/plans` "each plan once" was not tried with more than 16 plans.

## What is left

- The closing walk of the 7 AGAIN rows, once their tasks are on main.
- Rows for `docs/OPEN-ITEMS.md`: left to the orchestrator, as this part is report only.
- `STATUS.md` was not changed, for the same reason.
- This branch's name breaks the repository's naming rule. It is the one the session was given. Rename it when landing.
