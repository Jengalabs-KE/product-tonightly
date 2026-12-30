# Plan flow on the phone (B14)

Status: built and checked in a phone-size browser against the real API; waiting for the Mac device
check (Maestro F-4 and F-5 on simulators). Details in the root `STATUS.md`.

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
- **Totals after your own vote** (GD-10, `voteTotalsVisible`), or for everyone once the plan is
  decided. Hidden votes stay hidden until the vote closes. A small-Plan notice says totals are not
  anonymous. Totals never name anyone; the app never calls `openVotes`.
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
| Offline votes | `data/outbox.ts` | Every vote goes through one ordered chain per plan and is written down before it is sent. No internet, a busy server or a request hanging past 15 s keeps it queued (latest tap per place wins) until it can send; a refusal for good (plan locked) is shown once. A lock sends queued votes first. `forgetPlanData()` clears an account's queue; `bootShell` (`shell/Shell.tsx`) calls it at sign-out. |
| Other changes | `data/usePlan.ts` (`ask`), `data/told.ts` | Time answer, confirm time, Undo and "Let in" show at the tap and wait 15 s at most; then the old state comes back with the reason. A pitch has no limit: it says "Adding…". After a refusal or the limit the plan is read, and the change counts as refused only if the plan does not hold it ("We couldn't check if…" when that read fails too). Each try has a number and only the newest may tell; one that waited its turn is not sent once a newer one was made. If the plan held the same answer before the tap, a refusal by the server is always told. After 3 s without an answer the time answer, confirm time and "Let in" say "Still sending…". A refusal that comes after the page was left is kept, in memory, until it is tapped away, the change is tried again, or a read shows that the plan holds it. Votes tell in the same way, one line per place. |
| Booking | `data/serverBookings.ts`, `data/tillyBookings.ts`, `data/booking.ts`, `data/bookingPort.tsx` | The plan's booking is the server's (`/plans/:id/bookings`, the routes the web uses), so everyone in the plan sees the same table, and a yes tapped on the phone stays. A yes from a place the plan is not on moves the plan there first (`updatePlan` with `repick`), and the server tells the friends. Tilly's own route is a stand-in on the phone in dev and test builds ("Test mode: nothing is sent"); a release build offers only "book it myself" (pre-written WhatsApp message or call script). |
| People | `data/people.ts` | Crews, and recent-plan people who follow you, for "add people"; contact hashing and the match call (route requested from B09). |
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
pnpm --filter "@tonightly/api^..." build && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_BOOKING_TEST_MODE=1 pnpm --filter @tonightly/mobile build:web
cd apps/mobile && PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b14 pnpm preview &
NODE_PATH=../../node_modules/.pnpm/playwright-core@1.65.1/node_modules node src/features/plan/e2e/walk.mjs <outDir>
```

  It signs up the organiser in a 393 × 852 browser, has two more members join by keycode and vote
  through the API, and saves every screen in light and dark. Latest screenshots: `e2e/shots/`.
- **Maestro** (Mac, simulators): `e2e/maestro/f04-group-plan.yaml`, `f05-booking.yaml`, with
  `sim-members.js` playing the other two members. Not run yet (no simulator on the server).

## Not done here

- Tilly's request that was drafted and never sent is no booking (`serverBookings.ts`, `unsent`). What the page says for each state of the server is in `booking/words.ts` (`waitWords`, `endWords`), held by `__tests__/bookingStates.test.tsx`.
- The server does not give the name of the person who recorded a booking, so "Booked by" names the plan's organiser.
- Contact matching needs B09's `matchContacts` route; until then the phone hashes and sends nothing.
- Tilly's picks show when Tilly (B28) adds them to the pool; the "3 similar places" re-plan option
  waits for B28 too. Re-plan offers the runner-up, a 10-minute quick re-vote, or doing it yourself.
- Realtime is unit-tested with a fake socket only: the shared stack's Realtime serves the shared
  database, not a private test one.
