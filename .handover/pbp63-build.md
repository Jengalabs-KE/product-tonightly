Status: blocked
Model and effort I ran as: claude-sonnet-5-5, high

What I did: built "Plan this" for a place and an event; an event's date and time now come from the event and cannot be changed.
A thing to do is NOT built: a pitch can hold only a place or an event, and changing that needs files outside this part.

Files changed:
- apps/api/src/modules/plans/from-item.ts (new)
- apps/api/src/modules/plans/routes.ts
- apps/api/src/modules/plans/from-request.ts (one constant exported)
- apps/api/test/contract/plans-from-item.test.ts (new)
- .handover/pbp63-build.md

Wiring files touched: none

Tests run and result (code commit 5222c1c0, own database tonightly_pbp63, dropped afterwards):
- `vitest run --root apps/api` on plans-from-item, contract/plans-from-request, plans-from-request, contract/plans,
  contract/plans-slots, contract/plans-lifecycle: pass. `Test Files  6 passed (6)` / `Tests  94 passed | 1 todo (95)`
- `tsc --noEmit -p apps/api/tsconfig.json`: pass (no output)
- `eslint apps/api/src/modules/plans apps/api/test/contract/plans-from-item.test.ts`: pass (no output)
- The 1 todo is the thing-to-do test. It is not a pass.

Self-check against the brief:
- A plan from a place has the item as first pitch: met. Test "from a place".
- A plan from an event has the item as first pitch: met. Test "from an event".
- A plan from a thing to do has the item as first pitch: NOT met. See "Blocked on".
- A plan from an event cannot change its date: met. Test "cannot change its date" (edit, confirm time, time slots).
- Hand-over says finished: no, it says blocked.

How "Plan this" calls it: the existing `createPlan`, with a `request` holding one card. No new route.
For an event the server replaces the `planDate` and `window` sent. The sheet (`pui18`) can tell the time is fixed
when `plan.request.cards` is one card with an `eventId`.

Choices I made that the row does not spell out (please overrule any that are wrong):
- An Ask that returns a single event card gets the same fixed time. A plan from several cards does not.
- An event longer than 18 hours (a fair over several days): the day sent is kept if the event is on then, and is then fixed.
- A postponed event is refused: it has no date to plan.
- The plan's city is the event's city, so the date is read in the right time zone.
- A single item that is gone is refused without the words "Leave it out and try again".
- The time stays fixed if other places are added, or if the event pitch is later withdrawn or another place picked.

Known limits:
- If the event itself moves after the plan is made, the plan keeps the old time (re-planning is `pbp65`).
- A fork ("start my own plan from this one") copies the time but no pitches, so its time is not fixed.

What is left or risky:
- The thing-to-do part. `pbp109` (journey J3, "Plan this" from an activity page) depends on it.
- Exact change needed, outside this part's files:
  1. A new migration in `supabase/migrations/`: add `pitches.activity_id` (references `public.activities`); make
     `pitches_one_target` count all three; a unique index for one active pitch per plan and thing; add `activity_id`
     to the `plan_pitches` view; a "is this thing to do live" check.
  2. `packages/contracts/src/plans.ts`: `activityId` on the request card, the kept card, the pitch and the add-pitch body.
  3. `apps/api/src/modules/pitches/routes.ts`: add and read a thing-to-do pitch.
  4. Then in `plans/` (allowed here): from-request.ts and engine.ts.
  5. Other code that reads pitches needs checking so a winning thing to do has a name: guests/routes.ts,
     whatsapp/jobs.ts, whatsapp/adapters.ts, takes/didyougo.ts, services/notify/src/facts.ts.
- This is bigger than this row (0.4). I suggest its own row, then finish the third kind on top of this work.

Blocked on: a thing to do cannot be a pitch. Looked at: `supabase/migrations/20261130100400_b08_05_crews_plans.sql`
(`pitches_one_target` is place or event only), `20261207121100_pex_01_activities.sql` (the `activities` table; nothing
links it to pitches), `packages/contracts/src/plans.ts` (the request card takes `placeId` or `eventId` only).
Question for the orchestrator or Nilay:
- (a) Recommended: a new row makes pitches hold a thing to do (the change above).
- (b) Or: "Plan this" on a thing to do pitches the place where it happens. No database change, but the plan shows the
  place's name, not the thing, and a thing with no place (a hike from a gate) still cannot be planned.

## Founder said
nothing
