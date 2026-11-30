# The night and Square up on the phone (B16)

Status: built and tested in a phone-size browser against the real API. Two things are still owed:
the Mac device check (Maestro flow `e2e/maestro/f07-the-night.yaml` on the simulators) and the
Square up routes (requested from B09). Details are in the root `STATUS.md`.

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
| 33 Plan card (the night) | `/plan/<id>/directions` (B24's "leave now" and "2 hours to go" links) | `screens/Night.tsx` |
| 34 Square up | `/plan/<id>/square-up` (B24's `squareup_request` and `squareup_reminder`) | `screens/SquareUp.tsx` |
| 35 Home safe | `/plan/<id>/home-safe` (B24's `home_safe`) | `screens/HomeSafe.tsx` |

## What each screen does

- **Plan card.** Shows the venue, the time it is booked for (or "From" the agreed window), the table
  size, who is coming, and the booking code with the free-cancellation time. One line changes with
  the clock: "Starts in 3 h", "Leave in about 25 min", "It's on now". Below it:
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
    more 30 minutes later.
  - "I'm home" posts "I'm home safe." in the plan chat: words only, never a place. With no
    connection it is kept and the screen says the crew hasn't been told yet. `data/homeSafeTell.ts`
    keeps trying (when the app comes back to the front, and every minute) from the moment a night
    screen opens. One guard per plan stops two posts at once; it posts only while the same account
    is signed in, and stops at sign-out. (A reply lost on the way could still mean a second post:
    the chat route has no message ID to tell repeats apart; request to B09.)
  - The trusted contact (name and number) stays on this phone and never goes to Plansy.
  - Also on this screen: rides home, and Call 999 or 112.
- **Square up (E6, calculator at launch).**
  - The person who paid the bill picks Even, By item or Custom, adds a tip, and chooses who is in
    the split. The amounts come from B23's maths: whole shillings that always add up, rounded up so
    the bill is never short.
  - Before sharing, a sheet shows each amount, their M-Pesa number and what happens next. They must
    first switch on "Post this number in the plan chat" (everyone in the plan can see it there).
    The split then goes to the plan chat; if it doesn't get there, the collector sees a warning and
    "Post in the plan chat" again.
  - Each payer sees the amount, who gets it and their number (with a Copy button) before any tap. They send the money
    from their own M-Pesa and tap "I've paid"; the collector confirms. The collector can also say
    it hasn't arrived, let someone off (with a "can't be undone" check), or send up to two
    reminders (from their own WhatsApp).
  - Plansy never holds the money.
- **STK Push (V1, behind `EXPO_PUBLIC_STK_PUSH=1`, sandbox only).** This works only when a venue
  has a partner till (`venueTill`). The pay sheet shows the amount, the payee's registered name
  and till, what the payment is for, the fee, the refund line and which phone gets the PIN prompt.
  The tap creates a single-use approval for exactly that sheet (D3). Then: "Check your phone"; after
  90 seconds "We're checking with M-Pesa. Please don't pay again yet." (D6); a failure gives the
  reason and "Try again" (D7). Closing the sheet keeps checking, and "Pay" doesn't come back until
  the result is final. Each payment belongs to one plan, one split and one payer's share, at the amount
  approved: a payment made before the collector started over never settles the new split (the payer
  sees a warning to talk to the collector first). A success that
  arrives while the screen is closed settles that share when it opens again, and "Pay" never comes
  back after a success. In till mode the M-Pesa result settles the share, so nobody confirms by
  hand, and the chat message says each person pays the venue's till.
  The flag is off by default: no build sends a prompt.

## Data

| Part | File | Notes |
| --- | --- | --- |
| Card | `data/useNight.ts`, `logic/card.ts` | B14's `usePlan` and `useBooking`, plus `getPlace` / `getEvent`. The card holds what shared screens show; no private needs, no members' numbers. |
| On the phone | `data/store.ts` | Card, home-safe settings, trusted contact and Square ups per account. `forgetNightData(kv, userId)` removes them all (B12 request: call it at sign-out). |
| Square up | `data/squareUp.ts`, `data/ports.tsx` | The port the screens need from the Square up routes (none in packages/contracts yet), and a stand-in that keeps a Square up on the collector's phone. The rules every port keeps are listed at the top of the file. |
| Maths | `logic/split.ts`, `logic/b23/squareup.ts` | B23's `services/payments` (squareup, shares, money). `b23/squareup.ts` is a word-for-word copy: the app bundler can't follow B23's `./money.js` import. A test fails if the copy and B23's file ever differ. |
| STK | `data/stk.ts` | The port and a sandbox stand-in (no network, no money). |
| Phone tools | `data/device.ts` | Links, the share sheet, the calendar file and local alerts for the home-safe check. The calendar file uses `expo-file-system` and `expo-sharing` if present (not app dependencies yet). |
| Words and times | `logic/` | Links (maps, rides, calls, texts), calendar file (RFC 5545), reminders (copied from B24's producers), home-safe rules, Square up words. |

## Checks

```bash
pnpm --filter @tonightly/mobile test        # includes 70 night tests in src/features/night/__tests__
pnpm --filter @tonightly/mobile lint
pnpm --filter @tonightly/mobile typecheck
```

- `__tests__/logic.test.ts` covers:
  - the card from the plan, booking and place, and the phase of the night by the clock;
  - links and the calendar file (escaping, folding, UTC times);
  - the reminder schedule for In, Maybe and Out, and for parties;
  - the venue following a runner-up booking, and the saved booking kept after a failed call;
  - home-safe states, and the share text;
  - B23's split, and a check that the copied file still matches B23's.
- `__tests__/data.test.ts` covers:
  - what is kept per account, and what goes at sign-out;
  - Square up rules: who may do what, two reminders at most, starting over;
  - the STK sandbox: no prompt without the tap on that exact sheet, one prompt at a time.
- `__tests__/screens.test.tsx` runs on B14's in-memory Plan API with three members:
  - the plan card and its links, calendar file and fallback;
  - flight mode after a restart;
  - share my plan, and the morning-after Take prompt;
  - Square up as the person who paid and as a payer;
  - STK with the flag on and off;
  - home safe (also with no connection, then back online) and the trusted contact;
  - a split that didn't reach the chat, the STK default (off), and closing the sheet mid-payment.
- **Browser walk against the real API** (port 5182, own database, never the shared one):

```bash
cd apps/web && WEB_TEST_DB=tonightly_b16 npx tsx src/consumer/e2e/setup/build-db.ts
pnpm --filter "@tonightly/api^..." build && EXPO_PUBLIC_BOOKING_TEST_MODE=1 pnpm --filter @tonightly/mobile build:web
cd apps/mobile && PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b16 pnpm preview &
NODE_PATH=../../node_modules/.pnpm/playwright-core@1.65.1/node_modules node src/features/night/e2e/walk.mjs <outDir>
```

  The walk signs up the organiser and has two friends join and vote. The plan is locked and booked
  for later today in test mode. It then saves every night screen, light and dark, and finally opens
  the plan card with the API cut off. Latest screenshots are in `e2e/shots/`.
- **Maestro** (Mac, simulators): `e2e/maestro/f07-the-night.yaml`, after B14's F-4. Not run yet:
  there is no simulator on the server.

## Not done here

- **Square up is kept on the collector's phone** until B09 adds the routes (`createSquareUp`,
  `getSquareUp`, `squareUpShareAction`, backed by `square_ups` and `square_up_shares`). Until then:
  - the others learn the split from the plan chat message and pay from it;
  - the collector marks each payment on their own phone;
  - the payer screens (amount, number, "I've paid") show once the routes share the Square up, and
    are tested now on a shared stand-in. A payer's "I've paid" then also posts to the chat.
  When the routes exist, a live port replaces the stand-in in `data/ports.tsx` and nowhere else.
- **Sign-out** must call `forgetNightData(kv, userId)` (B12's `forgetAccount`, outside this folder).
  It removes the cards, home-safe settings, the contact and the Square ups, and cancels the
  home-safe alerts. Until it is wired in, they stay on the phone after sign-out.
- **App start**: B12 could call `retryHomeSafe(api, kv, userId)` at start, so a waiting "I'm home"
  goes out before any night screen opens.
- **Copying on a phone** opens the share sheet (which has Copy) until `expo-clipboard` is an app
  dependency.
- **Telling the trusted contact automatically** when both home-safe checks go unanswered needs the
  server (B24's `home_safe` job and the contact's number held with consent). The screen says so.
- **Parking** shows "not known yet" until the place contract carries the `safe-parking` tag.
- **The calendar file on a phone** needs `expo-file-system` and `expo-sharing` in
  `apps/mobile/package.json`. Until then the phone opens Google Calendar's page.
- **The Bolt and Little links** open the app or its website without a drop-off. Check them on a
  real phone.
