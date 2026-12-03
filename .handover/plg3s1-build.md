# plg3s1-build hand-over

Status: finished

Model: sonnet. Effort: high. Attempt 1. Branch: `claude/plg3s1-build-a1-nvta3m`.

## What I did

Members and guests can now tap the time slots that work on "when?" plans (shapes B and C). The lock stores the winning slot as the agreed time. Editing the slots keeps the answers on slots that stay.

- **Members tap slots on `putAvailability`.** `PUT /plans/:planId/availability` takes an optional `slotIds` (up to 3). The list replaces the person's earlier taps; an empty list clears them. A tap brings an invited or out member in (the route already did this for "works"). `cant` clears their taps and refuses `slotIds`. Shape A (and any plan without slots) refuses `slotIds` with 409 `conflict`. A slot of another plan is 400. A decided plan is 409 `plan_closed`.
- **Members read their own taps** in `mySlotIds` on `GET /plans/:planId/availability` and `slotIds` on the answer they just sent. Nobody else's taps are ever returned. The plan view's `loop.slots[].works` is a count only.
- **Guests tap slots on a new route.** `PUT /guest/plans/:linkCode/slots` (`answerGuestSlots`, body `{ slotIds }`, header `x-guest-token`). A tap marks the guest in. Shape A is 409; a decided plan is 409 `plan_closed`; a bad token is 401. The guest card gains an optional `slots` list (`slotId`, `startsAt`, `works`, `mine`). `works` is null until the guest has tapped, like the option totals. A guest saying "out" clears their taps, so saying "in" again keeps no old tap.
- **The lock picks the slot.** `lockLoop` calls `agreeSlot` (in `slots.ts`) on shapes B and C. The engine's `decideSlot` gives most people in, tie to the earlier slot; no answers at all gives the earliest. It sets `plans.agreed_window` to start at the slot and run as long as the proposed window (3 hours if there is none, at most 18). The "locked" chat line, the change line on the card and `plan_results` (`reasons`, `why.slot`, `counts.slots`) carry the slot line ("The 19:30 slot won. 3 of 4 said it works."). Counts only, no names. A re-pick (`repick_swap`, `repick_vote`) moves the place only; the agreed time stays. Shapes A and D are untouched.
- **`setSlots` keeps unchanged slots** (G2 minor 13). `syncSlots` in `slots.ts` keeps the row of every slot whose time stays, deletes only slots that left, moves positions in an order the unique key allows, and inserts new ones. Answers on kept slots stay; answers on removed slots go with them.

## Files changed

- `apps/api/src/modules/plans/slots.ts` (new): `syncSlots`, `answerSlots`, `clearSlotAnswers`, `slotIdsOf`, `decideSlotOf`, `worksBySlot`, `agreeSlot`, `hasSlots`.
- `apps/api/src/modules/plans/routes.ts`: `setSlots` uses `syncSlots`; `putAvailability` and `listAvailability` handle slots.
- `apps/api/src/modules/plans/loop.ts`: `lockLoop` stores the slot; `loopView` adds `works` per slot.
- `apps/api/src/modules/guests/routes.ts`: `answerGuestSlots`, the card's `slots`, "out" clears taps.
- `packages/contracts/src/plans.ts`: `PlanSlot.works`, `PutAvailabilityBody.slotIds`, `Availability.slotIds`, `AvailabilityList.mySlotIds`.
- `packages/contracts/src/guests.ts`: `GuestSlot`, `GuestCard.slots`, `GuestSlotsBody`, the `answerGuestSlots` route, the rules comment.
- `apps/api/test/contract/plans-slots.test.ts` (new).
- `packages/contracts/test/guests.test.ts`: six guest routes now (was five); new checks for slot bodies and the card's slots.

## Tests

- `apps/api/test/contract/plans-slots.test.ts` has 19 tests in 4 groups. **Not run, needs the database** (Docker and the Supabase stack are not in this container). They are not counted as passed.
  - The lock picks the slot: most people in wins and the lock sets the agreed window (start, length, chat line, result and change line); a tie goes to the earlier slot; no answers gives the earliest; shape C (vote picks the place, slots pick the time); shape A lock leaves the window alone; a re-pick keeps the agreed time.
  - Members: a tap replaces earlier ones and an empty list clears (own answers only); a tap brings a member in and "can't" clears; out and maybe do not count, a stranger is refused; another plan's slot refused and a locked plan refused; shape A refuses slot answers.
  - Editing slots: replacing one of three keeps the answers on the other two (same row ids); slots that move position keep their answers (shift down and up); the same slots again change nothing and a removed slot takes its answers.
  - Guests: a guest's answer counts (breaks the tie the members left; the lock then picks the guest's slot; the card hides counts until their tap); tap replaces, empty clears, "out" clears, a tap brings an out guest back; a tap survives a slot edit that keeps its slot; refusals (shape A, other plan's slot, no or foreign token, more than 3, decided plan); a link switched off is 404 `link_gone`.
- I checked the new SQL (`syncSlots`, `answerSlots`, `slotIdsOf`, `clearSlotAnswers`) against a real Postgres 16 with a minimal copy of `plan_slots`, `plan_slot_answers` and their keys, using a throwaway test I deleted afterwards (2 tests, 2 passed): position shifts both ways keep the rows and answers, repeated taps keep `created_at`, the empty list clears, guests work, a `works = false` row turns back on. This is **not** the real schema or the API; the lock and the card SQL (`agreeSlot`, `slotsOf`) were not run.
- Run here:
  - `pnpm --filter @tonightly/contracts test`: 2 files, 14 tests passed.
  - `TEST_DB_REUSE=1 pnpm --filter api exec vitest run test/coverage.test.ts test/route-table.test.ts`: 2 files, 11 tests passed (the new route has a handler and is called by a test).
  - `pnpm --filter @tonightly/mobile test`: 624 passed. `pnpm --filter @tonightly/web test`: 24 files, 308 passed. `pnpm --filter @tonightly/notify test`: 7 files, 163 passed.
  - Typecheck and lint: clean for api, contracts, web, mobile; typecheck clean for notify.
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'` did not run: turbo fails with "Exec format error" in this container. I ran the same checks per package instead, after building the packages' `dist` (not committed).

## Self-check against "Done when"

- `plans-slots.test.ts` has "most people in wins; a tie goes to the earlier slot; the lock sets the agreed window": written, not run (needs the database).
- Same file, "replacing one of three slots keeps the answers on the other two": written, not run.
- Same file, "shape A refuses slot answers; a guest's answer counts": written, not run.
- Hand-over `Status: finished` and pushed: yes.

## Known limits

- **Member route.** `packages/contracts/src/routes.ts` is off limits for this part, so there is no dedicated member route. Member taps ride on `putAvailability`. If a clean `PUT /plans/:planId/slots` is wanted later, the change is in `routes.ts` (the route) and a handler in `plans/routes.ts` that calls `answerSlots`.
- **Per-slot "mine".** `read.ts` is off limits, so the plan view cannot say which slots are the caller's. The caller reads `mySlotIds` from `listAvailability` instead.
- **No screens.** The web guest page and the app's plan view do not show slots yet (apps are off limits). The API is ready for them: `loop.slots[].works`, `mySlotIds`, the guest card's `slots` and `answerGuestSlots`.
- **Past slots.** `setSlots` still refuses a list with any slot in the past, kept ones included (the old rule). So once the first slot is past, the organiser must remove it to edit the others.
- **Member "out".** A member who goes out keeps their taps (they stop counting while out, like votes) and they count again if the member comes back in. Guests' taps are cleared on "out", like their pick.
- **Timers.** The cutoff timers (K1, K2) still run from the proposed window's start, not from the slots. On a "when?" plan whose slots are before the window start, the cutoff is later than the first slot. Not changed here.
- `apps/api/test/guests/guest-rules.test.ts` still says "five routes" in one helper's comment; it lists the old five and still passes.
- `agreed_window` has no database check against the slot; it is written only by `agreeSlot`.

## What is left

- Run `plans-slots.test.ts` (and the whole API suite) on a machine with the database: `pnpm --filter api test:db`. This is the first thing for the reviewer.
- Screens for slots in the web guest page and the app (later parts).
- Optional: the dedicated member route (see Known limits).

## Founder said

(nothing yet)
