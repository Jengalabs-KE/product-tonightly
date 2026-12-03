Status: finished
Model and effort I ran as: claude-sonnet-5-5, high
What I did: group-loop cancel and "Re-open the vote" in `plans/close.ts`, the "keep or cancel?" line, `toSend` on the cancel
response, and 17 tests. Code is commit e1021bcb on `oracle/plg3r-build-a1`. Committed, not pushed (server part).

Files changed:
- apps/api/src/modules/plans/close.ts (new)
- apps/api/src/modules/plans/routes.ts (`cancelPlan`; the two places a member says they are out: `setMyState`, and
  `putAvailability` with "cant")
- apps/api/src/modules/votes/routes.ts (`reopenPlan`: group-loop plans go to `reopenLoop`)
- apps/api/src/modules/bookings/self/routes.ts (export only: `COLUMNS`, `isSelfRoute`)
- packages/contracts/src/plans.ts (`CancelPlanResponse`)
- packages/contracts/src/routes.ts (`cancelPlan` uses it)
- apps/api/test/contract/plans-cancel.test.ts (new)

Wiring files touched: packages/contracts/src/routes.ts, apps/api/src/modules/bookings/self/routes.ts

Plan text: I fetched `oracle/g3split` and read the "plg3r" section. It matched the text pasted in the brief.

D4 (keep or clear votes on re-open): votes are KEPT. To clear them, set `KEEP_VOTES_ON_REOPEN` to `false` in `plans/close.ts`.

Orchestrator message received mid-session (not from the founder): "from the G3 plan review (.review/g3split-r1.md on
oracle/g3split, major 2): do not invent notification type names. Use only the types plg3n1 adds to the notify catalogue
(part plg3n1, built in parallel); where you need a new type, write a TODO naming plg3n2 and leave the type out."
What this part does: it adds no notification type. It sends only `plan_cancelled` and `plan_reopened`, both already in the
catalogue on main. "Keep or cancel?" is a plan message (`plan_messages.kind = 'keep_or_cancel'`) with no notification, so
no TODO was needed.

Tests run and result (all through the heavy gate; own database `tonightly_plg3r_a1`, dropped afterwards):
- The brief's targeted API list (8 files), on commit e1021bcb: pass.
  `Test Files  8 passed (8)` / `Tests  115 passed (115)`
- `pnpm turbo run lint typecheck --filter=...[origin/main]`: pass. `Tasks:    20 successful, 20 total`
- `pnpm turbo run test --concurrency=1 --env-mode=loose --filter=...[origin/main]`: `Tasks:    12 successful, 14 total`
  - agents: `Test Files  20 passed (20)` / `Tests  1637 passed (1637)`
  - contracts: `2 passed (2)` / `12 passed (12)`
  - ui-web: `11 passed (11)` / `993 passed (993)`
  - notify: `7 passed (7)` / `163 passed (163)`
  - ranking: `8 passed (8)` / `85 passed (85)`
  - web: `22 passed (22)` / `285 passed (285)`
  - api: `1 failed | 29 passed (30)` / `3 failed | 341 passed (344)`. All three are in `linkouts.test.ts` counts, the
    known older failure the brief names.
  - mobile: `2 failed | 39 passed (41)` / `4 failed | 620 passed (624)`.
- Rerun of the two failing mobile files alone: the shell walk passed (it failed only under load). 3 party tests in
  `features/party/__tests__/screens.test.tsx` still fail. They depend on today's date; main fixed them in 78b88726, which
  this branch does not have yet.
- This branch is behind origin/main. Main's newer commits change nothing under `apps/api` or `packages/contracts`.
- GitHub Actions: not run, not changed.

Self-check against the brief (tests are in `plans-cancel.test.ts` unless said):
- Cancel from open, locked, booking, booked ends cancelled with no timer pending: tests "from an open plan", "from locked",
  "from booking and booked". Every pending timer of the plan and its bookings is stopped, whatever the kind (tested with
  `plan_expire`, `walkin_offer`, `plan_rsvp_by`).
- `cancel` change logged once: "from an open plan" (a second cancel refuses, still one row).
- Self booking returns the text, ends with a log row, sends nothing to the venue; walk-in gives none: "from booking and
  booked" (checks booking messages, agent actions and new timers are unchanged; the one new notification is the friend's)
  and "a walk-in gives no text".
- Agent booking refuses with "goes through the booking sheet", nothing changes: "an agent booking refuses" (compares plan,
  booking, timers, changes, lines and sent counts before and after).
- Checked-in or end state refuses; organiser only: "a checked-in plan and the end states refuse".
- Everyone but the organiser out: asked once, plan stays live: the four "keep or cancel?" tests.
- Re-open from locked: open, new future cutoff, new K1 and K2, no lock reason or decided place, change logged: "from
  locked: open again" and "an old cutoff in the past is never kept".
- Votes still there, a vote does not lock: "keeps the votes".
- Re-open from booking, booked or shape D refuses: "refuses from booking and booked", "refuses on shape D".
- Older plans behave as before: plan-rules.test.ts and plans.test.ts pass unchanged; "an older (non-loop) plan is cancelled
  as before".
- Hand-over says finished: this file (committed, not pushed, as the server rule says).

Choices I made that the brief did not spell out:
- A self booking still waiting for the organiser's OK leaves the plan `locked` but is live: cancel ends it and returns
  the text; re-open refuses until it is cancelled.
- Re-open cutoff with no deadline sent: the K1 rule if it is at least 20 minutes ahead and not after the table; otherwise
  one hour from now, never after the table.
- "Asked once": no second question unless someone new has joined since the last one and is also out.
- `plan_changes` has no "reopen" value, so re-open is logged as `lock`, "The organiser opened the vote again."

Known limits:
- No app screen shows `toSend` yet, so an organiser using the apps will not see the text to send. It is also returned only
  once: if the response is lost, no route gives it again.
- A guest who says out does not raise "keep or cancel?". Neither does a member who leaves the plan.
- The question is a line in the plan chat that every member can see.
- A member who comes back in and goes out again is not asked about a second time.
- Re-open close to the table time can set the cutoff at the table time, so K2 falls 15 minutes after it.
- A paid deposit: no refund words are stored anywhere, so none are shown.
- Older (non-loop) plans are unchanged: cancel leaves any self booking live.

What is left or risky:
- D7: `bookings/self/routes.ts` is G4's. I added two `export` keywords and changed no behaviour. Its owner or the
  integrator needs to agree.
- Desk requests (G4): an open `booking_desk_requests` row stays open after a cancel, so the desk could still act on a
  cancelled plan. Suggested change, in `closePlan` or by G4: mark the plan's open rows `dropped`.
- Off limits, for the app parts: `apps/web/src/consumer/plan/PlanHome.tsx` and
  `apps/mobile/src/features/plan/screens/PlanHome.tsx` should show each `toSend[].messageToSend` after cancel, with a Call
  button for `placeId`.
- Off limits: `apps/mobile/src/features/plan/screens/Booking.tsx` calls `reopenPlan` from booking screens. On a group-loop
  plan that is `booking` or `booked` it now gets 409 "Cancel the booking first".
- Off limits: `apps/api/src/modules/guests/routes.ts`, `answerGuestPlan`: after the update add
  `if (body.state === "out") await askKeepOrCancel(tx, await lockPlanRow(tx, p.id, false));`.
- Off limits: `services/notify/src/templates.ts`, `plan_reopened` says "Pitch and vote". In Simple mode friends cannot
  pitch; "Vote" is enough for group-loop plans.
- `removeMember` (not a handler I was to change): when the organiser leaves and nobody is left, it still cancels the plan
  without ending bookings or logging a `cancel` change.

## Founder said
nothing
