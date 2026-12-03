Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: guests can now join, say in or out and set a name on a decided plan; votes stay closed (review round 2, finding 1).
API, web page, mock, stand-in API, tests, README and the contract's rule comment follow the one rule. Code commit: aca34a6a.
One gap needs a decision: see the first item under "What is left or risky".
Files changed:
- apps/api/src/modules/guests/routes.ts
- apps/api/test/guests/guest-routes.test.ts
- packages/contracts/src/guests.ts (comment only)
- apps/web/app/(guest)/_components/guest/GuestApp.tsx (comment only)
- apps/web/app/(guest)/_lib/guest/present.ts, mock.ts
- apps/web/app/(guest)/_e2e/fake-api.mjs, guest-real.spec.ts, guest-v2.spec.ts
- apps/web/app/(guest)/_tests/guest-mock.test.ts, guest-present.test.ts, guest-routes.test.ts
- apps/web/app/(guest)/README.md
- .handover/pguest2-fix2.md
Wiring files touched: apps/api/src/modules/guests/routes.ts, packages/contracts/src/guests.ts

The rule as built:
- Join: as `joinPlan`. Open plans; plus locked, booking and booked when the plan is a group-loop plan (`isLoop`).
- In, out, name (a guest already on the plan): any plan that has not happened or ended, as members' `setMyState`.
- Vote: open plans only; never on an RSVP plan. Otherwise 409 `plan_closed`.
- "Out" after the lock keeps the guest's vote rows (members' "Can't" deletes none). While the vote is open it still clears the pick.
- Head count, timers: a late join or late "can't" on the member routes starts no timer (lock checks are queued only for open plans), and counts are read live. Nothing to call from the guests module.
- Also: the late-join, happened and vote refusals now each have their own API message.

Tests run and result (all through the heavy gate):
- Failing first: `pnpm --filter @tonightly/api exec vitest run test/guests/guest-routes.test.ts`: `Tests  7 failed | 2 passed (9)`; `pnpm --filter @tonightly/web test`: `Tests  4 failed | 231 passed (235)`
- `pnpm --filter @tonightly/api exec vitest run test/guests test/guest-site-ip.test.ts test/contract/plans.test.ts`: pass, `Test Files  4 passed (4)`, `Tests  25 passed (25)`
- `pnpm --filter @tonightly/web test`: pass, `Test Files  21 passed (21)`, `Tests  235 passed (235)`
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output)
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm turbo run lint --filter=@tonightly/api --filter=@tonightly/contracts`: pass, `Tasks:    4 successful, 4 total`
- `pnpm --filter @tonightly/web build`, then Playwright guest suite on ports 5181 to 5183: pass, `44 passed (33.0s)`
- Set-up: `pnpm install --frozen-lockfile --prefer-offline` ended with the known ERR_PNPM_IGNORED_BUILDS; then a turbo build of the API and web dependencies. No CI.

Self-check against the brief:
- New guest joins a locked RSVP plan, in then out, made through the real create route: yes (API case "a new guest joins a locked RSVP plan").
- Late join, answer and rename on locked, booking, booked: yes (three API cases, on group-loop plans from the real create route; status then set by SQL).
- Vote on a decided plan is 409 and the place does not change: yes (same cases).
- Happened refuses join, answer, name; cancelled and expired are link_gone: yes (API case).
- Full plan and switched-off link refuse a late join: yes (API case). The token checks are unchanged and their tests pass. Approval: the code that sets `join_approved` is unchanged; no new test.
- Page offers in, can't and name exactly where the API takes them: PARTLY. True for group-loop plans and for guests already on any plan. Not true for a friend who has not joined a decided plan that is not group-loop (below). `_tests/guest-present.test.ts` covers the status rule.
- Mock and stand-in API follow the rule, RSVPNIGHT locked: yes (`guest-mock.test.ts`, `guest-routes.test.ts`).
- Browser test taps "I'm coming" on a locked RSVP plan and is shown as coming: yes (guest-v2.spec.ts, and a second one on the stand-in API in guest-real.spec.ts).
- Hand-over finished and committed: this file.

Known limits:
- The browser tests use the mock and the stand-in API, not the real API with a database.
- The mock has no group-loop flag: every mock plan behaves as group-loop.

What is left or risky:
- LATE JOIN ON PLANS THAT ARE NOT GROUP-LOOP. The card does not say whether a plan is group-loop, so a friend who has not joined such a decided plan sees "I'm coming" and the tap is refused (409, shown as "This plan is locked, so votes are closed."). This is a real case today: the "new plan" screens in apps/web/src/consumer/plan/NewPlan.tsx and apps/mobile/src/features/plan/screens/NewPlan.tsx send no mode or shape, so they make such plans. RSVP plans are always group-loop and are not affected. Fix: add `lateJoin: boolean` to `GuestCard` (packages/contracts/src/guests.ts, beyond the comment-only change allowed here), set it in `buildCard` from the same condition as the join, read it in apps/web `_lib/guest/contract.ts`, and show the buttons when `card.you || card.lateJoin`, with "Ask <organiser> to add you" otherwise. The other choice is to let guests join those plans too, which differs from members' rule.
- With approval needed, a guest's join sends the organiser no `plan_join_request` notification (members' join does). This was already so for open plans; the member payload is keyed on a user id, which a guest has not got.
- A member's "can't" also writes `plan_availability`; the guest routes write nothing there, as before.
- A refused late join or happened plan shows the page's one closed message ("votes are closed"), from `_lib/guest/outcome.ts`, which is not on this part's list.
- Review findings 2 to 6 are not touched.
- One commit attempt was refused by the permission check. It carried a session-link trailer, which decision 146 does not allow; the commit without it went through.

## Founder said
nothing
