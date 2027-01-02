# The night and Square up on the phone (B16)

Status: wired to the real night and Square up routes (plnight-mobile). One thing is still owed: the
Mac device check (Maestro flow `e2e/maestro/f07-the-night.yaml` on the simulators). The browser walk
below was not re-run after the wiring (it needs the Docker database on the server). Details are in
the root `STATUS.md`.

The plan card runs the night: where, when, who, the booking code, directions and parking, ride
links, reminders, the calendar file, sharing your plan with someone you trust, and the "home safe?"
check. Afterwards come Square up and the next-morning prompt to write a Take. This covers screens
33 to 35 of `docs/product/11`. The look follows the prototypes (`design/prototype` "Plan day view"
and v2 "Square up"), built with the UI kit's theme colour names, so the Cobalt brand v2 arrives
when the kit switches its tokens. People see the name **Plansy**.

## Screens and routes

Route files in `apps/mobile/app/` are B12's one-line re-exports; this folder fills them.

| Screen | Route | File |
| --- | --- | --- |
| 33 Plan card (the night) | `/plan/<id>/directions` (B24's "nearly time" link) | `screens/Night.tsx` |
| 34 Square up | `/plan/<id>/square-up` (B24's `squareup_request` and `squareup_reminder`) | `screens/SquareUp.tsx` |
| 35 Home safe | `/plan/<id>/home-safe` (B24's `home_safe`) | `screens/HomeSafe.tsx` |

## What each screen does

- **Plan card.** Shows the venue, the time it is booked for (or "From" the agreed window), the table
  size, who is coming, and the booking code with the free-cancellation time. One line changes with
  the clock: "Starts in 3 h", "Leave in about 25 min, at 7:15pm, to be there on time", "Leave now.
  Starts in 40 min." (with a Directions button), "It's on now". Below it:
  - **Leave now.** Worked out from how long the trip takes: the person picks 10, 20, 30, 45, 60 or 90
    minutes ("How long does it take you to get there?"; 45 until they pick). The choice stays on the
    phone, per account and plan. Plansy tracks no location, so it never guesses from where they are.
    The line shows from two hours before the start. The server's own leave-now push still goes 45
    minutes before (B24); this line is the phone's.
  - **We're here.** From two hours before the start, one button calls `nightHere` (no location is
    sent or kept). A second tap while the call is on its way does nothing; a failed call shows the
    error and the same button tries again. "Here now" and "Home safe" list who has tapped
    (`getNight`); when that can't be read, the card says so and offers Try again. Not read from the
    saved copy.
  - Directions in Google Maps or Apple Maps, ride links and a call button. The Uber link fills in
    the drop-off; Bolt and Little open without one, so the address is shown to type in.
  - The calendar file (`.ics`) or, where the phone can't save files, Google Calendar's page.
  - The address, parking, and the source credits for the place details.
  - Who's coming, and the reminders view (B24's schedule).
  - Rows for the home-safe check and Square up, and "Can't make it".
  - The next morning, "How was it?" with five stars, which opens the Take with that rating.
- **Offline (E12).** The latest card is saved on the phone for each account, once the booking and
  the place have both answered. A failed call never wipes the booking code or address the copy
  already had. In flight mode, or when Plansy can't be reached, the card opens from that copy and
  says when it was saved. On an event night, a failed event call shows the saved copy rather than
  a card with no address. Copies are deleted a week after the night (checked each time a night
  card opens), when the plan is no longer open to the person (with its home-safe check and
  alerts), and at sign-out. Square ups go 30 days after they were made, or once settled and a week
  past the night.
- **After a re-plan**, the card follows the booking: if the winner said no and the runner-up was
  booked, the venue, directions, share text and calendar all show the runner-up, also after a
  restart. After a re-vote, the saved copy's booking no longer counts (each copy records the
  decision it was made under).
- **Share my plan (E4).** A message from your own WhatsApp or SMS to someone you trust. It says
  where and until when, with a map pin and the booking code. Plansy tracks no location: for live
  location, the screen points to WhatsApp's own.
- **Home safe (E5).**
  - The check goes off when the night ends, or 1 or 2 hours later. If nobody answers, it asks once
    more 30 minutes later. Each choice names the time it sets. Switched on after that time, the first
    check is now, and times already gone are not offered. "Not yet" before the first check asks again
    30 minutes later and keeps the first check and the one after it.
  - The page speaks of an ask only while it is still to come, and names its time. The alerts are set again
    when the page opens, when the app comes back to the front, and when notifications are turned on from the
    page. When the phone has not set them, or has not answered in 5 seconds, the page says so and each ask reads "on this
    page only". `data/homeAlerts.ts` gives every change to the phone at once and the newest one wins, so
    "I'm home" waits for nothing.
  - When the phone does not save (`data/unsaved.ts`): the page says what is so, and the alerts go with what it says.
    "I'm home" goes out at once, whatever the phone does. "Saved" and "we'll keep trying" are said only of what is kept.
  - "I'm home" calls `nightHomeSafe`: words and a time, never a place. The first tap also puts one
    system line in the Plan chat and sends one notification to each other person still in the plan
    (the route does both; a repeat tap changes nothing). The crew sees it on the night card.
  - With no connection, or when the call can't reach Plansy, it is kept, the screen shows the error
    and says the crew hasn't been told yet, and "Try again now" sends it. `data/homeSafeTell.ts`
    also keeps trying (when the app comes back to the front, and every minute) while someone is
    signed in, whatever screen is open. One guard per plan means one call at a time, and `told` is kept once it got
    through, so it is never sent again. It goes only while the same account is signed in, and stops
    at sign-out.
  - A refusal is not retried. A 409 shows "This plan isn't on right now." A 403 or 404 shows
    "You're no longer on this plan." Either way the card says "Your crew wasn't told." The button
    reads "Check again" and makes one route call per tap. Background retries skip a refused plan.
    If "Check again" can't reach Plansy, the refusal is forgotten and the plan waits for a
    connection like any other.
  - The trusted contact (name and number) stays on this phone and never goes to Plansy.
  - Also on this screen: rides home, and Call 999 or 112.
- **Square up (E6, calculator at launch).** Runs on the five Square up routes (`getSquareUp`,
  `createSquareUp`, `squareUpShare`, `squareUpPosted`, `discardSquareUp`) through the shared typed
  client (`data/liveSquareUp.ts`). No money moves; nothing here starts a payment, asks for a card or an
  M-Pesa PIN, or calls a payment route (a test reads this folder's source and the route list to check).
  - The person who paid the bill picks Even, By item or Custom, adds a tip, and chooses who is in
    the split. The amounts are B23's maths, in whole shillings, and always add up to the bill
    (rounded up to the shilling) plus the tip. The server works them out again from the same split.
  - Before sharing, a sheet shows each amount, their M-Pesa number and what happens next. They must
    first switch on "Post this number in the plan chat". `createSquareUp` goes once per tap. The split
    then goes to the plan chat and `squareUpPosted` records it; if the chat post fails, the collector
    sees a warning and "Post in the plan chat" again.
  - Each payer sees their amount, who gets it and the number, with **Copy number** and **Copy amount**
    buttons (the number in M-Pesa's local form), before any tap. They send the money from their own
    M-Pesa and tap "I've paid" (one `mark_paid` call; a failure shows the error and Try again). The
    organiser's screen reads the Square up again every 15 seconds and when it is opened, so the
    tick shows without a tap: "Says paid, waiting for you to confirm". The tick is a word, not money:
    "still owed" drops only when the organiser confirms. The organiser can also say it hasn't
    arrived, let someone off (with a "can't be undone" check), or send up to two reminders (the
    route notes each one, and the message goes from their own WhatsApp).
  - States: loading (a spinner), empty (the calculator), offline or error (an error with Try again;
    it is never read as "none", so a second Square up is never offered on top of one that can't be
    seen), and a settled one (the number is gone).
  - Plansy never holds the money. There is no STK Push in this app: it was removed, because the routes
    take only the organiser's own number.

## Data

| Part | File | Notes |
| --- | --- | --- |
| Card | `data/useNight.ts`, `logic/card.ts` | B14's `usePlan` and `useBooking`, plus `getPlace` / `getEvent`. The card holds what shared screens show; no private needs, no members' numbers. |
| On the phone | `data/store.ts` | Card, home-safe settings, trusted contact and Square ups per account. `forgetNightData(kv, userId)` removes them all; `shell/phoneKeys.ts` calls it when a session ends. |
| An "I'm home" kept after the server ended the session | `data/notTold.ts` | Whose it is, the plan and the time of the tap. Shown on every screen by `shell/NotToldBanner.tsx`. |
| Square up | `data/liveSquareUp.ts`, `data/squareUp.ts`, `data/ports.tsx` | The live port (the routes), the port's shape and rules, and `localSquareUps`, a stand-in that keeps a Square up on this phone for some tests only. The app uses the live port. |
| Who is here | `data/useNightMarks.ts` | `getNight` and `nightHere`. |
| Maths | `logic/split.ts`, `logic/b23/squareup.ts` | B23's `services/payments` (squareup, shares, money). `b23/squareup.ts` is a word-for-word copy: the app bundler can't follow B23's `./money.js` import. A test fails if the copy and B23's file ever differ. |
| Phone tools | `data/device.ts` | Links, the share sheet, the calendar file, copying and local alerts for the home-safe check. The calendar file uses `expo-file-system` and `expo-sharing`, and copying uses `expo-clipboard`, if present (none is an app dependency yet). |
| Home-safe alerts | `data/homeAlerts.ts` | The order of the changes to the alerts, for both night pages: the newest wins, whatever the phone answers and when. |
| Leave now | `logic/leave.ts` | The leave time from the trip time, and the three states: later, now, started. |
| Words and times | `logic/` | Links (maps, rides, calls, texts), calendar file (RFC 5545), reminders (copied from B24's producers), home-safe rules, Square up words. |

## Checks

```bash
pnpm --filter @tonightly/mobile test        # includes the night tests in src/features/night/__tests__
pnpm --filter @tonightly/mobile lint
pnpm --filter @tonightly/mobile typecheck
```

- `__tests__/logic.test.ts` covers the card from the plan, booking and place, the phase of the night,
  links, the calendar file, the reminder schedule, home-safe states, the share text and B23's split
  (and that the copied file still matches B23's).
- `__tests__/wired.test.ts` covers leave now (the leave time, the three states, the trip time kept per
  account), rounding (even for awkward bills and group sizes, by item, custom), and the live Square up
  port against the route fake (body shape, rules, errors passed on, every screen part told).
- `__tests__/data.test.ts` covers what is kept per account and what goes at sign-out, the Square up
  rules on the stand-in, and the home-safe retries.
- `__tests__/noPayments.test.ts` reads this folder and the route table: no payment route, STK, card or
  PIN anywhere, and the only routes called are the ones the screens need.
- `__tests__/screens.test.tsx` runs the screens on B14's in-memory Plan API plus `fakeNightApi.ts`, a
  stand-in for the night and Square up routes that parses every request and answer with the route's own
  schema from `packages/contracts`: the card, offline, share my plan, the morning-after Take prompt,
  leave now by the clock, directions and ride links, We're here (once, failure, offline), who is here,
  home safe (once, failure and retry, offline), and Square up as the person who paid and as a payer
  (create, chat post, ticks seen by the organiser, copy buttons, failure and retry, loading and error
  states, a second one refused).
- **Browser walk against the real API** (port 5182, own database, never the shared one):

```bash
cd apps/web && WEB_TEST_DB=tonightly_b16 npx tsx src/consumer/e2e/setup/build-db.ts
pnpm --filter "@tonightly/api^..." build && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_BOOKING_TEST_MODE=1 pnpm --filter @tonightly/mobile build:web
cd apps/mobile && PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b16 pnpm preview &
NODE_PATH=../../node_modules/.pnpm/playwright-core@1.65.1/node_modules node src/features/night/e2e/walk.mjs <outDir>
```

  The walk signs up the organiser and has two friends join and vote. The plan is locked and booked
  for later today in test mode. It then saves every night screen, light and dark, and finally opens
  the plan card with the API cut off. Latest screenshots are in `e2e/shots/`.
- **A press goes where it was aimed** (`e2e/aim.mjs`, ports 5180-5189, made-up answers, no server). The rule is in
  `src/ui/Steady.tsx`: a place where something else stood less than a second ago takes no press. The check looks, after each
  change of the night page and Home safe, at what a press on each button's old place would open: at five points, in the
  window of a phone, at the top and scrolled to the end. It also asks each time whether a word of the page and a way to help
  are in view. Build the web app with `EXPO_PUBLIC_PREVIEW_BUILD=1`, then from
  apps/mobile: `node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/night/e2e/aim.mjs --dist <build> --part 1/6`,
  up to `6/6`, one after the other. `--touch` tries the moments that went wrong before with a real finger in the browser;
  `--scroll` scrolls down with a real finger, lets the page get shorter, and asks whether a word and a way to help are in view;
  `--tops` prints where each way to help stands, to compare with another build.
- **Maestro** (Mac, simulators): `e2e/maestro/f07-the-night.yaml`, after B14's F-4. Not run yet:
  there is no simulator on the server.

## Sign-out

**Sign-out** calls `forgetNightData(kv, userId)` (from `shell/phoneKeys.ts`), however the session ends. It clears everything above and cancels the home-safe alerts. An "I'm home" that has not gone is tried once more first, and the
person is asked before it is lost (`settings/leaving.tsx`).

**When the server ends the session**, the person did not choose it, so an "I'm home" that has not gone is kept
(`data/notTold.ts`): only whose it is, the plan and the time of the tap. Every screen then says the crew hasn't been told,
and that a "Home safe?" check that was set is off. If the same person signs in again within 12 hours of the tap, it is
sent. Later than that it is not sent, and the screen says the crew was never told. If anyone else signs in, it is deleted.
If the phone will not read what was kept, it is left alone and read again at the next sign-in or start.

**With the session still good**, the same words above every screen say when an "I'm home" won't go and no screen was there
to say so: the plan refused a retry, the plan is closed to the person, or 12 hours have passed since the tap (no retry and
no button sends it after that). "Got it" is remembered, so it is said once. Only our own API's 403, 404 or 409 is a refusal;
a wifi log-in page is not, and the retries go on.

## Not done here

- **Copying on a phone** opens the share sheet (which has Copy) until `expo-clipboard` is an app
  dependency. The web preview copies directly.
- **"Did you go?"**: the `nightWent` route exists; this part does not use it yet.
- **Telling the trusted contact automatically** when both home-safe checks go unanswered needs the
  server (B24's `home_safe` job and the contact's number held with consent). The screen says so.
- **The server's leave-now push** goes a fixed 45 minutes before; it does not know the phone's trip
  time (the contract has no field for it).
- **Parking** shows "not known yet" until the place contract carries the `safe-parking` tag.
- **The calendar file on a phone** needs `expo-file-system` and `expo-sharing` in
  `apps/mobile/package.json`. Until then the phone opens Google Calendar's page.
- **The Bolt and Little links** open the app or its website without a drop-off. Check them on a
  real phone.
- **The browser walk and the Maestro flow** were not re-run after the wiring.
