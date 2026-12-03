# Plan flow on the phone (B14, G6 / B55m)

## G6 (B55m): Simple mode first, the plan card, the hold sheet

Built on G3's loop routes (`createPlan` with `preset`, `updatePlan` with `mode`, `lock`, `headCount`, `lockPlan`, the votes). Words: all in `logic/copy.ts`.

| What | Where |
| --- | --- |
| New plan, 4 steps (What and when, Options, Share, then Book on the plan), at most 6 taps; "Let Tilly pick"; "More options" one tap away on steps 1 and 2 | `screens/NewPlan.tsx`, `logic/simple.ts`. The open vote's set-up moved to `screens/OpenPlanForm.tsx` (it sends `mode: "open"`). |
| Plan home: who's waiting on whom, what changed, the head count line, "what happens if no one picks", a friend's one-tap pick, Just pick, open the vote, the plan card | `screens/LoopSection.tsx`, `ui/cards.tsx` |
| One card for each row of plan/12 section 4 that reaches the phone (rows not on this part are in `NOT_ON_THIS_PART`, with the reason) | `logic/cards.ts` |
| Hold sheet (31a): K7 and drafts of the confirm, release, extend and cancel messages (worded as plan/12 2.2; the code is a test-mode stand-in until the live port gives the booking's own code) | `ui/cards.tsx` (`HoldSheet`), `logic/copy.ts` (`holdMessages`), `logic/loop.ts` (`holdOffer`) |
| Booking status in plain words ("Held until 3:20pm", "Table lost") | `logic/copy.ts` (`bookingWords`), `screens/Booking.tsx` (`DeskStatus`), `screens/Result.tsx` |
| "Did you go?", the Take nudge, Same again | cards on Plan home; Same again opens Simple mode a week on (`?again=<planId>`) |
| Booking facts from the desk | `data/deskBooking.ts`, `data/deskPort.tsx`: G4's self-booking routes are not mounted or exported yet, so a stand-in plays them in dev and test builds; a release build hides the buttons that need them. |

Tests: `__tests__/loop.test.ts` (one test for each section 4 row, hold sheet messages, privacy over the copy) and `__tests__/loopScreens.test.tsx` (the screens, tap counts, offline pick).

---

# Plan flow on the phone (B14)

Status: built and checked in a phone-size browser against the real API; waiting for the Mac device
check (Maestro F-4 and F-5 on simulators) and for B29's booking routes. Details in the root `STATUS.md`.

The core loop: start a plan, invite the crew, agree a time, pitch, vote in the Huddle, It's on, book.
Screens 21 to 32 of `docs/product/11`, drawn from `design/prototype` flows 4 and 5, with the UI kit
(`@tonightly/ui-native`) and every call through `packages/contracts`. The app name people see is
**Plansy**; the concierge is **Tilly**.

## Screens and routes

Route files in `apps/mobile/app/` are B12's one-line re-exports; this folder fills them.

| Screen (docs/product/11) | Route | File |
| --- | --- | --- |
| Plan tab: happening and past plans, Crews, join with a code | `/plans` | `screens/Plans.tsx` |
| 21 New plan: who, occasion, day, time window, pitches each, Huddle closes, Tilly's picks | `/crew/<crewId>/new-plan` (`/crew/pick/new-plan` with no crew) | `screens/NewPlan.tsx` |
| 22 Invite and who's coming: WhatsApp share, link, keycode, crews and recents, contacts | `/plan/<id>/members` | `screens/Members.tsx` |
| 23 Plan home, 24 time answers, 25 private needs, chat | `/plan/<id>` | `screens/PlanHome.tsx` |
| 26 Pitch: counter, search, Tilly's picks, pool | `/plan/<id>/pitch` | `screens/Pitch.tsx` |
| 27 Vote list, 28 swipe | `/plan/<id>/vote` (`?mode=swipe`) | `screens/Vote.tsx` |
| 29 Deciding, 30 It's on | `/plan/<id>/result` (`?deciding=1`) | `screens/Result.tsx` |
| 31 Booking sheet and tracker, 32 re-plan | `/plan/<id>/booking` (`?self=1`) | `screens/Booking.tsx` |

## Rules the screens keep

- **Three votes** in the app: In, Maybe, Pass (founder decision 17). A stored "love" (older client,
  WhatsApp) shows as In. Tapping your vote again takes it back.
- **Live totals only from 3 voters or after the lock** (founder decision 4). Below that, a small-Plan
  notice says why. Totals never name anyone; the app never calls `openVotes`.
- **No private answer on a shared screen.** Budget caps, "not tonight" items and start points live
  only in the private needs sheet, read for their owner. Hard-limit flags come from the API in words
  that name nobody. A test renders every shared screen with other people's needs and votes set and
  checks none of it shows.
- **"Can't make it" on every Plan screen**, one confirm, one tap to rejoin.
- **Calm booking.** The sheet shows venue, day, time inside the window, party size, name and notes
  before the one tap; "You haven't been charged" on every state; no bounce on money or booking.
- **Consent in context.** C-NOT (plan updates) when you create or join a plan, our words first, the
  phone's pop-up only after a yes. C-CON before reading contacts; numbers are hashed (SHA-256 of E.164)
  on the phone and names never leave it.

## Data

| Part | File | Notes |
| --- | --- | --- |
| Plan bundle | `data/usePlan.ts` | Plan, pitches, my votes, totals, time answers, result. Shared between screens in memory for this run of the app. |
| Live totals | `data/realtime.ts` | Joins the private topic `plan:<id>` (Phoenix channels over WebSocket, no extra package) with the API's access token; swaps in fresh tokens; reconnects with back-off. Set `EXPO_PUBLIC_REALTIME_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to switch it on. Without them, or while the socket is down, totals poll every 15 s (60 s when live). |
| Offline votes | `data/outbox.ts` | Every vote goes through one ordered chain per plan and is written down before it is sent. No internet, a busy server or a request hanging past 15 s keeps it queued (latest tap per place wins) until it can send; a refusal for good (plan locked) is shown once. A lock sends queued votes first. `forgetPlanData()` clears an account's queue at sign-out (B12 request). |
| Booking | `data/booking.ts`, `data/bookingPort.tsx` | The port the screens need from B29, and a local stand-in until B29's routes exist. Dev and test builds (or `EXPO_PUBLIC_BOOKING_TEST_MODE=1`) play Tilly's WhatsApp route on the phone ("Test mode: nothing is sent"). A release build offers only "book it myself" (pre-written WhatsApp message or call script) and says plainly that the result shows only on this phone until the app closes, so the organiser tells the crew in the plan chat. |
| People | `data/people.ts` | Crews and recent plans for "add people"; contact hashing and the match call (route requested from B09). |
| Rules and words | `logic/` | Time windows in the city's zone, pitch limits, deadlines, totals rule, steps, member lines, invite and booking messages (Plansy), contact numbers. |

## Checks

```bash
pnpm --filter @tonightly/mobile test        # includes 46 Plan tests in src/features/plan/__tests__
pnpm --filter @tonightly/mobile lint
pnpm --filter @tonightly/mobile typecheck
```

- `__tests__/screens.test.tsx` runs F-4 and F-5 with three simulated members on an in-memory Plan
  API (`fakePlanApi.ts`, answers checked against the contract), the privacy test, offline and back,
  and "Can't make it" on every screen.
- **Browser walk against the real API** (port 5182, own database, never the shared one):

```bash
cd apps/web && WEB_TEST_DB=tonightly_b14 npx tsx src/consumer/e2e/setup/build-db.ts   # schema + made-up Nairobi
pnpm --filter "@tonightly/api^..." build && EXPO_PUBLIC_BOOKING_TEST_MODE=1 pnpm --filter @tonightly/mobile build:web
cd apps/mobile && PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b14 pnpm preview &
NODE_PATH=../../node_modules/.pnpm/playwright-core@1.65.1/node_modules node src/features/plan/e2e/walk.mjs <outDir>
```

  It signs up the organiser in a 393 × 852 browser, has two more members join by keycode and vote
  through the API, and saves every screen in light and dark. Latest screenshots: `e2e/shots/`.
- **Maestro** (Mac, simulators): `e2e/maestro/f04-group-plan.yaml`, `f05-booking.yaml`, with
  `sim-members.js` playing the other two members. Not run yet (no simulator on the server).

## Not done here

- Booking goes through the local stand-in until B29 adds booking routes to `packages/contracts`
  (with `createApproval` on Send request, plan/03 8.1). The screens call only the `BookingPort`.
- Contact matching needs B09's `matchContacts` route; until then the phone hashes and sends nothing.
- Tilly's picks show when Tilly (B28) adds them to the pool; the "3 similar places" re-plan option
  waits for B28 too. Re-plan offers the runner-up, a 10-minute quick re-vote, or doing it yourself.
- Realtime is unit-tested with a fake socket only: the shared stack's Realtime serves the shared
  database, not a private test one.
