Status: finished
Model and effort I ran as: sonnet, high

What I did:
- `POST /plans/:planId/fork` (`forkPlan`): any approved member of a live Plan starts their own Plan (new `plans/fork.ts`).
- `joinPlan` asks "Leave the first plan?" when the Plan is a fork of a live Plan the person is in. `leaveFirst: true/false` answers it.
- `updatePlan` takes `thenNote` (organiser only, at most 200, null or blank clears it) and the card (`loop.thenNote`) returns it.

Files changed:
- apps/api/src/modules/plans/fork.ts (new)
- apps/api/src/modules/plans/routes.ts
- apps/api/src/modules/plans/loop.ts
- packages/contracts/src/plans.ts
- packages/contracts/src/routes.ts
- apps/api/test/contract/plans-fork.test.ts (new)
- .handover/plg3m2-build.md

Wiring files touched: routes.ts (plans), loop.ts (`loopView` returns `thenNote`, nothing else), contracts plans.ts, contracts routes.ts.
plg3m1's code was NOT there (no move-to-another-day code in the branch), so nothing of theirs to sit beside. My edits to the shared files are small and additive, except one: see "removeMember" under What is left.

Tests run and result:
- Database: no Docker here, so I built a local Postgres 16 (PostGIS and pgvector installed from apt, stand-in `auth`, `realtime`, `storage`, `vault` schemas, all 48 migrations applied) on port 54422, outside the repo. The environment sets `TEST_DATABASE_URL` to an unrelated database, so I overrode it: `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test TEST_DB_REUSE=1`.
- `npx vitest run test/contract/plans-fork.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans.test.ts test/route-table.test.ts test/coverage.test.ts`: pass. "Test Files 5 passed (5), Tests 54 passed (54)". plans-fork.test.ts alone is 16 tests, all passing.
- `pnpm --filter @tonightly/contracts test`: pass. "Test Files 2 passed (2), Tests 12 passed (12)".
- `pnpm --filter @tonightly/api typecheck`, `lint`; `pnpm --filter @tonightly/contracts typecheck`, `lint`: all pass (no errors).
- Whole API suite on the same database: 339 passed, 4 failed. The 4 fail the same way without my change (checked by putting back the old plans/contracts files and running those three files): `linkouts.test.ts` x3 (per-IP counting) and `plan-flow.test.ts` x1 (reads `realtime.messages`; my stand-in `realtime.send` writes nothing). `wiring2` "notify drain" failed in one of my two full runs and passes when its file is run alone, both with and without my change (it reads queue state other files leave behind). None of these touch plans.
- I did not run any GitHub Actions.

Self-check against the brief (each in `plans-fork.test.ts`):
- A member's fork has `parent_plan_id`, same crew and shape, maker as organiser, no picks or votes: "a member's fork has parent_plan_id..." reads `parent_plan_id` from the database, compares crew, occasion, window and shape, checks the maker is organiser and the only member, and that pitches and votes on the fork are 0 while the first plan keeps its 2 votes and head count. True.
- Not an approved member cannot fork; cancelled, expired, happened cannot: "only an approved member..." (outsider 404, person waiting for approval 404, web guest 403, nothing made) and "a cancelled, expired or happened plan..." (409 `plan_closed` for each, nothing made). True.
- Joining a fork while in the first Plan with no answer changes nothing and asks, with the first organiser's first name: "with no answer..." checks `leaveFirstQuestion.firstOrganiserFirstName === "Zuri"`, `joinApproved: false`, still in the first, not in the fork (by link and by keycode). True.
- "Yes" leaves the first and joins the fork in one transaction; "no" refuses and leaves both unchanged: "yes: leaves the first plan..." and "no: refuses the join...". Both run inside the one `joinPlan` transaction; "no" throws 409 so nothing is written. True.
- A join refused for another reason leaves the person in the first Plan: "a join refused for another reason..." covers removed (403), blocked (404), link off (403), full (409 `plan_full`), and a closed fork (409), each sent with `leaveFirst: true`, and the person is still in the first. The question comes after all those checks, so a full fork gives `plan_full` even with no answer. True.
- Organiser leaving the first gets a new organiser by the `removeMember` rule: "when the person leaving organised the first plan..." checks the earliest member who is in takes over and has role organiser, and that a plain `removeMember` leave picks the same person. It is the same code (`afterMemberLeaves`). True.
- Not in the first Plan: joins with no question: "someone who is not in the first plan..." (also: first plan already over, or an answer sent by someone not in it). True.
- "then:" saved, at most 200 (201 refused), cleared, organiser only, shown on the card: the four tests under 'the "then:" line (R9)'. 200 saves, 201 returns 400 and leaves the old line; null or blank clears; a member gets 403, an outsider 404, a co-organiser 403; members see it in `getPlan` `loop.thenNote`; it can be set on a locked plan, 409 on a cancelled one, 400 on an older (non-loop) plan. True.
- Hand-over `Status: finished` and pushed: this file.

Choices I made (the brief asked me to say):
- Fork shape: an RSVP plan (shape D) is locked on one place from the start and a fork has no place, so its fork is a "pick a place" plan with the same mode. A "when?" plan (B or C) keeps its time slots that are still in the future (up to 3); with none left it becomes "pick a place". Slot answers are never copied.
- Fork time: the first plan's agreed window if it has one, else its proposed window. A fork of a plan whose time is already over is refused (409 `plan_closed`).
- Fork crew: kept only if the maker is in that crew; a person who came by the link gets a fork with no crew (so they cannot put a plan under a crew they are not in).
- Fork settings: link on, approval off; "who pitched", open voting, "Suggest another", pitch limit and concierge picks are copied. Title, occasion, city, area and date are copied. No head count, places, picks, votes, private needs or invites.
- Forks are always group-loop Plans (so the card, timers and cutoff work), also when forked from an older B09 plan. Parties cannot be forked (400).
- Leave-first question: only the direct parent counts, only an approved member of a live first Plan, and the person is asked once per join call. The response has `joinApproved: false`, `state: "invited"` and `leaveFirstQuestion { firstPlanId, firstPlanTitle, firstOrganiserFirstName, approvalNeeded }`. "No" is a 409 `conflict`. Leaving writes no `plan_removals` row, so they can come back by the first link.
- The "then:" line is handled before the "plan is open" check, so the organiser can set it after the lock. It is refused on cancelled, expired or happened Plans. It writes no `plan_changes` row because that table has no matching `what` value (a G2 change).

Known limits:
- If the fork needs approval (the organiser switched it on later), "yes" leaves the first Plan at once and files a join request in the fork. The question carries `approvalNeeded: true` so the app can warn. Until approved the person is in neither Plan.
- Two forks of the same first Plan are not linked to each other: someone in fork A joining fork B is not asked.
- Joining the first Plan again from inside a fork asks nothing.
- If the person leaving organised the first Plan and the next in line is its co-organiser, the existing hand-over rule fails on `plans_co_not_organiser` (same defect `removeMember` already has). That belongs to plg3m4; I did not fix it.
- Light guests joining a fork by link are plg3g2 and not handled here.
- Notifications: none sent. Nobody in the first Plan is told that someone left it for a fork. TODO for plg3n2 (the notify catalogue type names come from plg3n1; I did not invent one).

What is left or risky:
- WhatsApp adapter (`apps/api/src/modules/whatsapp/adapters.ts`, not in my list): `join()` calls `joinPlan` with no answer. For a fork of a plan the person is in, it now gets `joinApproved: false` with `leaveFirstQuestion`, so it is not taken as a successful join (it falls to the "approval needed" branch, with wrong wording, and changes nothing). Needed there: after `callAs(... "joinPlan" ...)`, if `r.leaveFirstQuestion` is set, return a new result such as `{ ok: false, reason: "leave_first", organiserFirstName: r.leaveFirstQuestion.firstOrganiserFirstName }`, ask "Leave <name>'s plan?" in the chat, and call `joinPlan` again with `leaveFirst: true` or `false`. Also `JoinResult` in the WhatsApp module needs that new reason.
- Apps (mobile, web `PlanApp.tsx`, `PlansList.tsx`) call `joinPlan` and need to show the question and re-send with `leaveFirst`. They are off limits here.
- `removeMember` in `plans/routes.ts`: I moved its body after the delete (pitches withdrawn, organiser hand-over, lock check) into `afterMemberLeaves` in `fork.ts` so both leaving paths share one rule, unchanged. Anyone else editing that block (plg3m4, the co-organiser hand-over fix) will conflict with this and should edit `afterMemberLeaves` instead. `fork.ts` does not import `routes.ts` (to avoid a cycle), so it calls `enqueue` for the lock check itself, the same call as `queueLockCheck`, and has its own small keycode helper.
- Realtime: `thenNote` changes bump the plan `version` but send no extra event beyond what that already does.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
