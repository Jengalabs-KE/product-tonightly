Status: finished
Model and effort I ran as: opus, medium

What I did: Going, Maybe and Can't go (`in`, `maybe`, `out`) for members and now guests, with Maybe never counted as going. A "Still coming? Yes / No / Late" check 3 hours before the table of a decided plan, with answer routes for members and guests. After a drop-out, a "resize the booking?" offer for the organiser and co-organiser (pushed only at a difference of 2 or more) and a resize route that changes the booking only on their tap.

Files changed:
- packages/huddle-engine/src/v2/still-coming.ts (new: the pure rules), packages/huddle-engine/src/v2/index.ts
- packages/huddle-engine/test/v2/still-coming.test.ts (new)
- apps/api/src/modules/plans/still-coming.ts (new: the timer handler, answers, resize offer, plan view part)
- apps/api/src/modules/plans/timers.ts (arms `still_on_check` with the night timers)
- apps/api/src/modules/plans/routes.ts (`answerStillComing`; `setMyState` runs the resize check and clears a stale answer)
- apps/api/src/modules/plans/loop.ts (plan view: `stillComing`, `resizeOffer`)
- apps/api/src/modules/guests/routes.ts (guest Maybe, `stillComingGuestPlan`, card `stillComing`, resize check on Can't go)
- apps/api/src/modules/bookings/self/routes.ts (`resizeSelfBooking`, `resizeText`, `changeBooking` takes `partySize`), access.ts (`hostPlan`)
- packages/contracts/src/plans.ts, routes.ts, guests.ts, bookings.ts, notify.ts
- services/notify/src/catalogue.ts, templates.ts
- supabase/migrations/20261210121000_pt35_01_still_coming.sql (new)
- Tests: apps/api/test/plans-still-coming-pure.test.ts (new), apps/api/test/contract/plans-still-coming.test.ts (new, database), apps/api/test/worker/worker.test.ts, packages/contracts/test/guests.test.ts, services/notify/test/config-catalogue.test.ts, plan-cap.test.ts, templates.test.ts

Wiring files touched:
- apps/api/src/worker/handlers.ts: job `plan.still_coming`; `TIMER_JOBS.still_on_check`.
- apps/web/app/(guest)/_lib/guest/contract.ts: `GuestState` and the card check accept `maybe` (so a Maybe guest's card still reads). No screen change.
- packages/contracts/src/**: added fields, values and routes only (`answerStillComing`, `stillComingGuestPlan`, `resizeSelfBooking`; `PlanLoop.stillComing`, `PlanLoop.resizeOffer`, `GuestCard.stillComing`; `maybe` on guest states; two notification ids).
- supabase/migrations/20261210121000_pt35_01_still_coming.sql: `plan_guests.state` takes `maybe` (constraint `plan_guests_state_check` replaced); `still_coming` and `still_coming_at` on `plan_members` and `plan_guests`; `still_coming_asked_at` and `still_coming_for` on `plans`. No new timer kind: `still_on_check` was already in `job_timers_kind_check`.

Tests run and result (no database started; turbo itself would not start here, "Exec format error", so I ran each package's own scripts; I built geo, ui-web, fixtures, payments and analytics first so typecheck could resolve them):
- `pnpm install --frozen-lockfile`: installed; it ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not approved). Nothing else needed them.
- lint and typecheck, each package the turbo filter `...[origin/main]` takes in (huddle-engine, contracts, api, notify, web, mobile): pass (tsc and eslint print nothing).
- `npx vitest run` in packages/huddle-engine: pass. ` Test Files  15 passed (15)` ` Tests  187 passed (187)`
- `npx vitest run` in packages/contracts: pass. ` Test Files  3 passed (3)` ` Tests  26 passed (26)`
- `npx vitest run test/templates.test.ts test/config-catalogue.test.ts test/plan-cap.test.ts test/api-written-types.test.ts` in services/notify: pass. ` Test Files  4 passed (4)` ` Tests  82 passed (82)`
- `npx vitest run "app/(guest)/_tests"` in apps/web: pass. ` Test Files  11 passed (11)` ` Tests  126 passed (126)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-still-coming-pure.test.ts test/plans-repick-pure.test.ts test/route-table.test.ts test/night-window.test.ts test/fix1-wire.test.ts`: pass. ` Test Files  5 passed (5)` ` Tests  50 passed (50)`

Database tests owed (server gate):
- New: `pnpm --filter @tonightly/api test:db -- test/contract/plans-still-coming.test.ts` (Maybe not counted; the check's time, move, decided-late, cancelled and expired; who is asked; answers and who may change them; head count; the resize offer and who sees it; no booking changed by a timer or an answer; the resize tap). Written, never run: expect small fixes.
- Changed: `test/worker/worker.test.ts` (the loop timer list now has `still_on_check`).
- Re-run, because they touch the changed code: `test/contract/plans-timers.test.ts`, `test/contract/plans-guests.test.ts`, `test/guests/guest-routes.test.ts`, `test/guests/guest-rules.test.ts`, `test/contract/bookings-self.test.ts`, `test/contract/plans-card.test.ts`, `test/contract/plans-happened.test.ts`, `test/contract/plans-cancel.test.ts`.
- notify database tests: `services/notify/test/db/plan-cap.test.ts`.
- The migration needs `supabase db reset` (or the server's migration check) once.

Choices made:
- The R1 note is `plan/21-p3b-architecture.md`, which is on `origin/oracle/pr1`, not on this branch (I read it there; I did not merge). It says only that group-loop nudges and reminders go through services/notify and its per-plan cap; it sets no cap for this check, so the brief's fallback applies.
- Cap: `plan_still_coming` counts for the organiser as K14's prompt does, and as a friend's capped message (plan/12 1.7 lists K14 only for the organiser). With "It's on" and the reminder already sent, a friend's check is held to Activity only; they can still answer in the app. `plan_resize_offer` counts for the organiser (and the co-organiser's friend cap).
- The check uses K14's 3 hours but not K14's "skip after the organiser's own tap" rule: the brief asks for every decided plan, booked or not.
- "Decided at" is the newest `plan_results.created_at` (as `loop.ts` reads the lock time). A table moved after the check was due asks at once; a moved time asks again and clears old answers (states stay).
- Who is asked: approved members who are Going or Maybe (the organiser too). Guests have no account, so no message; their card shows the question once it is asked.
- A person may answer once asked, whatever their state (an out member can say yes and come back), until the plan has happened.
- Late: kept, and shown only to the organiser and co-organiser in `stillComing.summary` (counts plus first names of who is late; a named guest shows as "A guest", as on the card).
- Going/Maybe/Can't go after a check answer keeps the answer only if it still matches (yes or late with Going, no with Can't go); otherwise it is cleared.
- A named guest cannot answer Maybe or "no" (only the organiser takes a name off, plan/12 1.4); a light guest can. A Maybe guest who taps a time slot stays Maybe (as a member's availability answer does); a vote of In still makes them Going, as for members.
- The resize compares the live booking's party size with the counted head count (people `in`), not a hand-set one. Push once per booking and booked size; later drop-outs show in the app.
- The change path: `resizeSelfBooking` goes through `changeBooking` (one log row, "resized"), makes the table smaller only, refuses agent bookings (they point to the desk: the offer says `how: "desk"`) and gives the text to send; Plansy sends nothing. The organiser and co-organiser may tap it (G4's other writes stay organiser-only).

Self-check against the brief:
- Members and guests can answer Going, Maybe and Can't go; a Maybe is not counted as going: guest route and contract take `maybe`; every count I own counts `in` only (card, guest card, guests admin, engine people, the resize count); pure test `countGoing`/`headCountOf` in the engine; API contract test written (owed).
- The check is due 3 hours before the table, moves with the time, not sent for closed or late-decided plans: engine test `stillComingAt` and API pure test `nightTimes`; handler checks status, decided time and table time; timer behaviour in the owed contract test.
- Yes, no and late set the state; a person changes their own answer only: the routes act on the caller's own row (`/me/still-coming`, the guest token); `stateForAnswer` pure test; contract test owed.
- A "no" lowers the counted head count and leaves a hand-set one: the count reads `in`, `plans.head_count` untouched; engine test `headCountOf`.
- The resize offer appears only to the organiser and co-organiser, only when the booking is larger; a difference of 1 does not push: engine test `resizeOffer`; `resizeOfferFor` returns null for others; access in the owed contract test.
- No booking is changed without the organiser's tap, and no table is released by a timer: the only booking write is `resizeSelfBooking`; the timer handler writes plans, members, guests and notifications only; owed contract test checks it.
- The hand-over lists the database tests owed, says Status: finished and is pushed: this file.

Known limits:
- Two counts outside my paths still count a Maybe as "in": `apps/api/src/modules/ask/suggest.ts:171` (`in_count`, `state <> 'out'`) and `apps/api/src/modules/whatsapp/adapters.ts:126` (`in_count`, `state <> 'out'`). Not mine to change; they need a small follow-up.
- Guests who took "Get updates on WhatsApp" are not messaged the check (the people-side WhatsApp is WG2's); they see it on the card.
- No database test was run here.
- The friend cap means many friends will see the check in Activity only, not as a push (see Choices).

What is left or risky:
- K14's table release by timer is not built. The answers are kept (`still_coming = 'yes'` is K14's "Still on"); the release must also read the organiser's own-tap rule and the 2-people rule at 2 hours before.
- P4 screens must call: `POST /plans/:planId/me/still-coming` `{answer}`; `PUT /guest/plans/:linkCode/still-coming` `{answer}`; `PUT /guest/plans/:linkCode/answer` with `maybe`; `POST /plans/:planId/bookings/:bookingId/resize` `{partySize}` when `resizeOffer.how` is `self`, else `askDesk` (kind `change`). They must show: `plan.loop.stillComing` (the question once `askedFor` is set, my answer, and for hosts the counts and late names), `plan.loop.resizeOffer` (both numbers), the guest card's `stillComing`, and the resize's `messageToSend` for the organiser to send. Notification deep link: `tonightly://plan/<id>/still-coming`.
- A guest web screen for Maybe and the check is P4's; the guest web client still sends only `in`/`out`.

## Founder said
nothing
