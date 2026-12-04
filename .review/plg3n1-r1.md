Round: 1
Findings: 10
Blockers: 0
Majors: 3

Reviewed: `git diff origin/main...origin/oracle/plg3n1` (merge base `ad6fffae`, branch tip `dabbf950`, main `5f50a40d`), judged against plg3n1 in `plan/G3-PARTS.md` on `oracle/g3split`, `plan/12` 1.7, the brief's fixed type table, and the three hand-overs (`plg3n1-build`, `plg3n1-fix1`, `plg3n1-rev1`). This report replaces the rev1 report of the same name, which I read first (11 findings, 6 majors).

New in this round: the database tests ran for the first time. I built a scratch Postgres 16 on port 54422 with stand-ins for the hosted auth, realtime and vault schemas, and applied all 48 migrations. On the merge base `ad6fffae`, `test:db` passes: "Test Files  5 passed (5)", "Tests  70 passed (70)". On this branch it fails: "Test Files  2 failed | 4 passed (6)", "Tests  5 failed | 73 passed (78)". One failure is an older test that passed on the base (finding 2). Findings 1 to 3 come from that run.

Earned check (decision 144 (6)): earned. The build hand-over has a self-check per rule, known limits, and the unit, typecheck and lint output with count lines. fix1's hand-over answers each old major, pastes count lines for every test it ran, names each test it could not run with the reason, and lists known limits. The spec has no separate "Done when"; its four named tests are the bar. The one not met is counted under old major 4.

## Old majors

1. Ids differ from the table: **fixed**. `services/notify/src/catalogue.ts:123` `plan_walkin_offer`, `:139` `crew_weekly_prompt`, `:141` `plan_checkin`. No old id is left (test "no old id is left in the catalogue", `services/notify/test/config-catalogue.test.ts`).
2. Five ids without a row: **fixed**. Rows at `catalogue.ts:117` (`plan_first_reply`, counted for the organiser), `:119`, `:125`, `:127` and `:131`, each with words in `templates.ts`.
3. No shared list: **fixed**. `packages/contracts/src/notify.ts:16-38` (`PLAN_NOTIFICATION_TYPES`, 19 ids, and `PlanNotificationType`). `config-catalogue.test.ts` walks it against a copy of the table: cap flag, in-app flag, live states, plan-bound and WhatsApp. I checked that copy against the brief's table row by row, and it matches.
4. Lifecycle test missing, database test never run: **still open** (finding 1). Both have now run. `plans-lifecycle.test.ts` passes ("Tests  17 passed (17)"), but its new "not failed" check cannot fail. After the run, every notification row in the test database was still `queued`: 24 `plan_locked`, 6 `plan_place_changed` and 3 `plan_lock_prompt`. The comment says "the worker's drain ran in the ticks above", but `Worker.tick()` (`apps/api/src/worker/worker.ts:132`) runs schedules, timers and jobs. Nothing in `apps/api/src` calls notify's `Notifier.drain`. The `isKnownType` check is the real guard against U2, and it holds. `test:db` fails, with 4 of its 8 new cases red (finding 1).
5. In-app types still pushed and used cap slots: **fixed**, and proven in the database. `policy.ts:198` returns `suppress("no_channel")` for an `inApp` type before any channel or limit. `service.ts:229-233` stores the row as `suppressed`, channel `in_app`, with its rendered content. `api.ts:136` lists `state = 'suppressed' and channel = 'in_app'` in Activity. A suppressed row is never claimed again (`service.ts:205-207` claims only `queued` rows or a stale `sending` row), and it is never `failed`. Both counters filter on `channel in ('push','whatsapp')` (`facts.ts:224` and `:244`), so in-app rows use no cap slot and no daily slot. In the database run the walk-in offer came out `suppressed / no_channel / in_app`, as intended. One new gap: finding 6.
6. Types routed to WhatsApp with no template: **fixed**, and nobody lost a channel they relied on. `noticeFor` (`apps/api/src/modules/whatsapp/jobs.ts:62-87`) has templates only for `thursday_plan`, `plan_nudge`, `plan_locked` and `plan_reminder`. Every other type returns `refused: no WhatsApp template` (line 82). So before fix1, none of `plan_join_approved`, `plan_extended`, `plan_cancelled`, `plan_reopened`, `party_reminder`, `booking_*`, `squareup_*` or `home_safe` could be delivered on WhatsApp: each one ended `failed`. Now each ends `suppressed / no_channel` and stays in Activity. Home safety: nothing writes `home_safe` (`later: true`). Main's new `night_home_safe` is a different type, and this branch does not touch it (finding 4). The new test `notify-templates.test.ts` passes.

## Findings

1. [major] services/notify/test/db/plan-cap.test.ts:69, :77, :94, :102; apps/api/test/contract/plans-lifecycle.test.ts:333-346 (old major 4, still open). This part promises a cap per person and per plan, and its proof does not hold:
   - "failed and suppressed rows do not use up the cap" (`:69`) inserts a `suppressed` row with no reason. The table's check `notifications_suppressed_has_reason` (`20261202120000_b24_01_notify.sql:48`) refuses it.
   - The organiser cases put 4 or 5 messages sent today into the table. The 3-a-day plan limit holds the next one before the cap is ever read. The rows say "already 4 plan messages today" and "already 5 plan messages today", not the cap's reason. So `:94` and `:102` fail. `:77` ("held on the sixth") and `:51` (the friend's message after a change) pass for the wrong reason.
   - Nothing proves the organiser's count of 5, or that the first reply counts toward it. The friend's count per person and per plan is proven: `:44` is held with "already 2 messages about this plan", and `:59` passes.
   - The lifecycle check's "not failed" half is empty (Old majors, 4).

   Fix: give each earlier row a reason or a state the table allows. Spread the organiser's earlier rows over earlier days so the cap, not the daily limit, decides. Assert the suppression reason text, not only `limit`. Then either drain the rows through `Notifier` in the lifecycle test or drop the comment's claim.

2. [major] services/notify/src/catalogue.ts:104 with services/notify/src/producers.ts:78-88 (`test/db/dry-run-api.test.ts:37` fails; it passes on the base). notify's own producer still queues three `plan_reminder` rows per plan: the day before, 2 hours before ("See you soon") and leave now ("Time to go"). The cap now lets through whichever two come first.
   - In the dry-run week, the friend's "Time to go" at 19:15 is held. Expected 5 sent, received 4.
   - On a plan made ahead, the friend gets "It's on" and the day-before reminder. 1.7 wants exactly that.
   - On a same-day plan, the friend gets "It's on" and the 2-hours-before reminder. The leave-now one, which 1.7 names for same-day plans, is held as `limit`.
   - The same cap also applies to the older non-loop plans, whose reminders change with no spec saying so.

   An existing test that passes on main now fails on this branch. Fix: until plg3n2 sends "one reminder with everything", make the producer queue only the reminder 1.7 names for each plan: the day-before one for plans made ahead, else leave now. Or count only that one. Update the dry-run test to the chosen behaviour.

3. [major] services/notify/src/policy.ts:244-246 (old minor 9, raised). The spec's test says "table lost, the helper request and 'We're here' are never held". In the database, `plan_table_lost` is held: "a lost table is never held by the cap" (`plan-cap.test.ts:85`) fails, and the row reads `suppressed / limit / already 3 plan messages today`.
   - When the plan is not today, the 3-a-day plan limit applies to it. An organiser who had the lock prompt, the first reply and a change today never gets the push when the venue drops the table for Saturday.
   - Because the row is suppressed, not deferred, it never pushes later either. 1.7 says "Push at once" and "outside the cap, because the person needs them".

   Fix: skip the daily limit for `planCap: "outside"` types that must reach the person (at least `plan_table_lost`, `plan_helper_request` and `plan_repick_answer`), or let the plan owner rule otherwise and change the spec's test. The unit test checks only the cap, so add a policy test with `todayCapped >= 3`.

4. [minor] services/notify/src/catalogue.ts, services/notify/test/config-catalogue.test.ts, apps/api/test/contract/plans-lifecycle.test.ts. Main has moved under this branch.
   - `git merge-tree origin/main origin/oracle/plg3n1` reports content conflicts in these three files.
   - Main's `86ccbc8f` (plnight2) added `night_home_safe` with `whatsapp: "day_of"`. `noticeFor` has no template for it, so after the merge fix1's `notify-templates.test.ts` fails until the type is set to `"never"`.
   - `night_home_safe` is also a group-loop push to every other member. It is not in the table and has no cap flag, while 1.7 says "everything else is in-app only".
   - No other new type: main's other new commits (plg3d, plg3v2, pllomount, g2schema) write no notification.

   Fix: at merge, keep main's row with `whatsapp: "never"`. Ask the plan owner whether `night_home_safe` goes in the table, outside the cap or in-app.

5. [minor] services/notify/src/policy.ts:151. A second change uses up the friend's reminder. After "It's on", a place change opens the third slot. A second change is let through because it is a change itself, and then the reminder is held as `limit`. 1.7 allows one extra message for a change, not one per change. Fix: hold a second change instead (`cap.change && had.changes >= 1` counts against the plain cap), or let the plan owner say which one wins. Add a test.

6. [minor] services/notify/src/policy.ts:198-199 with services/notify/src/service.ts:229. An in-app type sent to a person whose master push switch is off is suppressed as `type_off`. `service.ts` does not keep `type_off` rows, so it never reaches Activity. An organiser with push off never sees "Someone wants another place" or "Keep or cancel?" in Activity, although these messages never push anyway. The comment says "turned the type off", but the check reads the master push switch. Fix: for `inApp` types, check only the type's own switch and the muted crew, not `all.push`.

7. [minor] services/notify/src/facts.ts:121, services/notify/test/plan-cap.test.ts:109 (old minor 10, still open). The co-organiser gets a friend's cap, and the test "the co-organiser counts as a friend" never builds a co-organiser. 1.7's "who hears what" groups the co-organiser with the organiser. Nothing writes to a co-organiser yet (plg3h). Fix: settle the co-organiser's cap with the plan owner before plg3h, and test it with a real co-organiser.

8. [minor] services/notify/src/catalogue.ts:144-145 (old minor 8, half open). `booking_confirmed` and `booking_declined` count for the organiser. The table does not list them; 1.7 does ("the booking result"). The reminder half is settled. Fix: the plan owner says which document wins, and either the table gains the two rows or the flags go.

9. [low] services/notify/src/templates.ts:182, :185, :191, :199 (old low 11, still open). The deep links `/walk-in`, `/help-book` and `/here` point at screens no app has. Fix: link to the plan card until the screens exist, or list the routes for the app parts.

10. [low] .handover/plg3n1-fix1.md. D7 asks for every change in `services/notify` to be listed for its owner. fix1 lists the files, but not the changes in behaviour as one list: the new `inApp` flag and its early return in `decide`, WhatsApp turned off for ten older types, `plan_reopened` no longer pushing, and the cap now holding the old reminders (finding 2). They are spread over "What I did" and "What is left". Fix: one D7 list in the hand-over.

Checked and fine:
- The cap SQL matches the schema. `user_id`, `type`, `payload` (jsonb), `channel` (allows `in_app`) and `state` come from `20261130100600_b08_07_takes_social_messaging.sql:226`; `claimed_at` and the wider state list come from `20261202120000_b24_01_notify.sql`. It ran without error against the real table.
- The count is per person and per plan (proven by the friend cases above). The row's own id is left out, and only sent or in-flight rows count.
- The per-user advisory lock (`service.ts:212`) serialises the count.
- The organiser's cap stops at the table time. Held rows are kept in Activity as `limit`.
- Old minor 7 (live states) is fixed.
- Names in fixtures are made up. No secrets, hard-coded paths, workflow changes or tool names, and no `main` changes.

## What ran

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `tsc -p tsconfig.build.json` in `packages/huddle-engine` and `packages/geo`. Each test ran in `timeout 900`.
- notify unit tests (`api-written-types`, `config-catalogue`, `plan-cap`, `policy`, `templates`, `jobs-wiring`): pass. "Test Files  6 passed (6)", "Tests  159 passed (159)".
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. "Test Files  2 passed (2)", "Tests  12 passed (12)".
- WhatsApp offline tests (`--config src/modules/whatsapp/test-offline/vitest.config.ts`): pass. "Test Files  3 passed | 1 skipped (4)", "Tests  20 passed | 9 skipped (29)". The skipped file is people-sql, which needs its own scratch Postgres.
- Typecheck of notify, contracts and api: pass.
- `pnpm --filter @tonightly/notify test:db` (scratch Postgres 16 with pgvector 0.8, stand-in auth/realtime/vault schemas, all 48 migrations; `NOTIFY_DB_REUSE=1` on a freshly built `tonightly_b24`): **fail**. "Test Files  2 failed | 4 passed (6)", "Tests  5 failed | 73 passed (78)". The same setup on base `ad6fffae`: "Tests  70 passed (70)". The stand-ins are not the hosted stack, but every failure here is in policy or test logic, not in the stand-ins (findings 1 to 3).
- `apps/api` `test/contract/plans-lifecycle.test.ts` (same scratch server, `tonightly_api_test`, `TEST_DB_REUSE=1`): pass. "Tests  17 passed (17)". Its new check is empty (finding 1).

Tests: fail
Verdict: fix needed
