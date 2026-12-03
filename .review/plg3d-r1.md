Round: 1
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `git diff origin/main...origin/oracle/plg3d`, tip 40670832 (main at f6ae99f3). 6 files: tilly-pick.ts (new), plans/routes.ts, contracts plans.ts and routes.ts, plans-lifecycle.test.ts (5 new tests), the hand-over. No other product file, no migration, no workflow.

Round 1 earned (decision 144 (6)): yes. The build brief's "Done when" has a test per line, and the hand-over maps each one to a named test. It pastes the targeted run (4 files, 43 passed), the API typecheck and lint (clean), and contracts typecheck and test (12 passed). It also has a whole-API run (3 failures in linkouts.test.ts, outside this part), a self-check and known limits. Turbo could not run in the cloud container; the hand-over says so.

Goal: met. `POST /tilly/plan-pick` returns one place, the time, why, and a token signed with HMAC-SHA256 (good for 15 minutes); nothing is kept (`tilly-pick.ts:146-190`). The plan is scored inside a transaction that is rolled back. `createLoopPlan` takes only `tx`, so nothing it does (invites, timers, chat) can leave that transaction. `POST /tilly/plan-pick/confirm` makes the plan, adds Tilly's pitch and locks it with `concierge_pick` and "Plansy's pick, confirmed by <first name>." in one transaction (`routes.ts:516-591`, `v2.conciergePickWhy`). "It's on" comes from `lockLoop`, as the plan says.

Token attacks (look-for 5), each checked in the code:
- Forged or altered: `readPick` (tilly-pick.ts:81-91) checks the HMAC with a timing-safe compare and a strict schema → 400.
- Expired (:253) or reused (:254-255): a fresh proposal, never a lock.
- Two taps at once: the token holds the plan id and the row is inserted with that id. The second transaction waits on the primary key, gets 23505 `plans_pkey`, and is answered with a fresh proposal (:263). One plan.
- Another user: `claims.u` → 403 (:251).
- Another crew: the request is inside the signed token, and `createLoopPlan` checks the crew and the invitees again at the tap.
- `concierge_pick` for a place Tilly never proposed: only the confirm route passes a claim. The claim must be one RSVP place equal to the token's (routes.ts:528-529). `CreatePlanBody` and `TillyPickBody` are strict and have no reason field.
- A limit that changed: the place is scored again at the tap (`breaksLimit` → 409, routes.ts:580), and `place_is_live` is checked (404). The plan is rolled back whole.
- Half-made plan: impossible, one transaction.
- No candidate: `{kind:"nothing"}` and no plan.
- Privacy: the proposal names no member and no limit. `why` is `pickReason`'s group-level words. The token carries the organiser's own request (member ids, crew, area, window), signed but readable by that organiser; it holds no names, limits or budgets.

1. [minor] apps/api/src/modules/plans/tilly-pick.ts:134-139 (cause in apps/api/src/modules/ask/catalog.ts, about :128) The search's area and opening-time filters are dropped, because catalog.ts sends the query text without `pgText` (the builder found and reported this). This part holds the area again in SQL (:153-157), so a place outside it is never offered. But the 30 candidates are the city's top 30, so in a big city a fitting place in the chosen area can be missed, and the organiser wrongly gets "Nothing fits everyone". The existing `tillyPicks` route has the same fault. Fix (a separate part, catalog.ts is not on this part's list): wrap the query with `pgText` as places/discovery.ts does, then rerun plans-lifecycle.
2. [minor] apps/api/src/modules/plans/tilly-pick.ts:165-180 The candidates never set `promoted`, so `choosePicks`' G6 rule ("never a paid placement", services/agents/src/suggest/agent.ts:101) cannot fire here, though the comment at :123 claims it. ask/suggest.ts on main leaves it unset too, so this is copied, not new. Fix: carry a paid or promoted flag from the search result, or say in the comment where paid placements are kept out (if the search already excludes them, cite that).
3. [minor] apps/api/src/modules/plans/tilly-pick.ts:247-266 No `concierge_pick_added` analytics event is sent, though `packages/analytics` defines it. The hand-over names this (not on the file list). Fix: send it from the confirm tap in a follow-up part, or remove the event.
4. [low] apps/api/src/modules/plans/tilly-pick.ts:153-157 The "widen to the whole city when the area has fewer than 5 places" step of `rankCandidates` is dropped on purpose (stated in the hand-over). This is fine for a chosen area, but the two Tilly paths now behave differently. Fix: a line in G3-PARTS or the ask README.
5. [low] apps/api/src/modules/plans/tilly-pick.ts:72 The token is signed with the JWT secret under its own label (`:tilly-plan-pick:v1`). That is safe as written. A dedicated secret would let one be rotated without the other.

Tests: pass, from the builder's runs on a stand-in Postgres 16 (no Supabase): `test/contract/plans-lifecycle.test.ts test/contract/plans.test.ts test/route-table.test.ts test/coverage.test.ts`: "Test Files 4 passed (4)", "Tests 43 passed (43)"; API typecheck and lint clean; contracts test 12 passed. Not rerun on this Mac (load over 30, disk 98% full, no Supabase). On the real Supabase stack: pending (server DB). The same server run should check whether linkouts.test.ts's 3 failures also happen on main.
Verdict: minors only
