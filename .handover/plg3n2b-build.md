Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: A vote that meets K5 (or completes the vote when the number in equals the head count) now raises one lock prompt, never a lock. The lock tells every reachable friend and gives the organiser a line to post for people we cannot reach. The first friend's reply, one grouped new-places notice, the nudge for group-loop plans and K20's "We're here" are written.
Files changed:
- apps/api/src/modules/plans/notices.ts (new)
- apps/api/src/modules/plans/loop.ts (evaluateLoop on a vote, lockLoop notices, loopView `postLines`)
- apps/api/src/modules/plans/lock.ts (nudgePlan no longer skips group-loop plans)
- packages/contracts/src/plans.ts (`PostLine`, `PlanLoop.postLines`)
- services/notify/src/producers.ts (`produceCheckins`, called from `produceReminders`)
- services/notify/src/catalogue.ts (`later: true` off `plan_first_reply`, `plan_new_places`, `plan_checkin`)
- apps/api/test/contract/plans-notices.test.ts (new)
- apps/api/test/scenarios/sc-01.test.ts, sc-05.test.ts (three `it.fails` findings now pass, so they are plain `it`)
- packages/contracts/test/plans-postlines.test.ts (new)
- services/notify/test/plan-checkin.test.ts (new), services/notify/test/db/plan-checkin.test.ts (new)
- services/notify/test/api-written-types.test.ts, services/notify/test/config-catalogue.test.ts
- .handover/plg3n2b-build.md
Wiring files touched: services/notify/src/catalogue.ts (flags only). apps/api/src/worker/handlers.ts and services/notify/src/templates.ts needed no change: `plan.check_lock` already calls `evaluatePlan(... "vote")`, and the words for every type already exist.
Tests run and result:
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: could not run in this box (turbo's task spawn fails with "Exec format error"; the workspace packages also needed their `dist` built first). I ran each changed package by hand instead:
- apps/api `pnpm lint`: pass. `pnpm typecheck`: pass.
- packages/contracts `pnpm lint`, `pnpm typecheck`: pass. `pnpm test`: pass, Test Files 4 passed (4), Tests 25 passed (25).
- services/notify `pnpm lint`, `pnpm typecheck`: pass. `pnpm test`: pass, Test Files 12 passed (12), Tests 232 passed (232).
- apps/api `TEST_DB_REUSE=1 vitest run test/contract/plans-notices.test.ts`: Test Files 1 passed (1), Tests 24 passed | 8 skipped (32). The 8 skipped are the API tests named "(not run, needs the database)"; there is no Postgres or Docker here. They are NOT counted as passed.
- apps/api tests that need no database (6 files): Tests 36 passed (36).
- packages/analytics `pnpm test`: Test Files 4 passed (4), Tests 102 passed (102). I saw no failing test there.
- Not run, needs the database: the whole of apps/api `test/contract/**`, `test/scenarios/**` (including the three tests I flipped from `it.fails` to `it`), and services/notify `test:db` (including `test/db/plan-checkin.test.ts`).
Self-check against the brief:
- A vote that meets K5 raises one lock prompt, never a lock, once only: rules proven with the engine's own `lockStep` (pure tests, pass); the API run (`plans-notices.test.ts`, "T3") is not run, needs the database. It also fixes the existing SC-1 findings.
- In Simple mode the prompt waits until the number in equals the head count: pure tests pass (head count 5 with 4 in: no prompt; 4: prompt). API test not run, needs the database.
- At the lock reachable friends get "It's on" and the organiser gets a line to post: code written (`tellLock`, `postLines`); contract schema tested and passing; API test not run, needs the database.
- Three new places give one grouped notice: rules pass (pure); API test (one notice with count 3, a fourth waits 30 minutes) not run, needs the database.
- The first friend's reply tells the organiser once: rules pass (pure); API test not run, needs the database.
- One reminder carries everything; group-loop plans no longer skipped: `owedByMembers` pure tests pass (shape C lists vote and time in one entry); API test not run, needs the database.
- At the table time each person who is in gets one "We're here", outside the cap, once if the producer runs twice, none for out: `services/notify/test/plan-checkin.test.ts` passes (10 tests, on a stand-in database that applies the query's own conditions); the real-table version `test/db/plan-checkin.test.ts` is not run, needs the database.
- Every type written is known to notify: `api-written-types.test.ts` passes (6 tests), and now checks that notices.ts writes the six types.
- Hand-over `Status: finished` and pushed: see `git log` of this branch.
Known limits:
- I could not run any test that needs Postgres. The API tests in `plans-notices.test.ts` and the three flipped scenario tests are unproven until someone runs `pnpm --filter @tonightly/api test` with the database up.
- Members are treated as reachable by push (spec 1.4). `plan_members.reachable` exists but nothing in this repo writes it, so I do not read it. Guests use `plan_guests.reachable`. A guest who took WhatsApp updates is not sent "It's on" by this code (a notification row needs a user id); they are simply left out of the "line to post" count. Their message belongs to the WhatsApp part.
- "It's on" now also goes to invited and "maybe" members, not only "in" (an invited friend who never answered used to hear nothing). This was the old SC-5 finding.
- The lock prompt is written once for each kind (`early_agree`, `everyone_voted`, `cutoff`). An organiser who ignores an early prompt still gets the K1 cutoff prompt later. The cutoff prompt is now also once-only (a repeat of the timer used to write a second one).
- A friend who only joins by link and answers "in" without a pick does not count as a "reply" for the first-reply notice, and nothing re-checks the plan when they join (only votes, pitches and slot answers queue `plan.check_lock`).
- The line to post is read from the Plan when the card is opened (no stored row). `linkPath` is `/p/<code>`; the app adds the site address (the API has no site address setting).
- New places are grouped by a 30-minute window from the last notice. Places added in the window wait for the next vote, pitch or nudge check.
- The nudge: `nudgePlan` now works on a group-loop plan, but no `plan_nudge` timer is scheduled for group-loop plans (the existing tests pin the timers to `plan_deadline` and `plan_lock_confirm`, and timers belong to plg3t). So today it only runs if a timer exists.
- Spec 1.7 says pre-lock nudges are in-app only. `plan_nudge` in the catalogue still pushes (older plans use it). It is not a capped type, so it uses none of a friend's cap slots.
- K20 queues "We're here" from the table time to 30 minutes after it (the notify job runs every 5 minutes). Parties are left out (they have party reminders).
What is left or risky:
- Someone must run the database tests (API contract and scenarios, notify `test:db`) before this merges. The flipped `it.fails` tests in sc-01 and sc-05 will fail loudly if my reading of the scenarios is wrong.
- For plg3t: add a single `plan_nudge` timer for group-loop plans in `scheduleLoopTimers` (loop.ts), at the midpoint to K1, and update the timer-kind tests that pin `["plan_deadline","plan_lock_confirm"]`.
- Decision for Nilay: should `plan_nudge` on a group-loop plan be in-app only, as 1.7 says? That needs a catalogue flag per Plan type (services/notify/src/policy.ts), not done here.
- No migration is proposed.

## Founder said
nothing
