# pxbookwords

Status: finished

Effort: medium. The model is the one the brief set; it is not named in this repository.

## Read first

1. With the switch off, a person's build never offers "Send request", and no path there comes to "Request sent on WhatsApp". A plan gets the person's own WhatsApp ("Message them on WhatsApp"), else "Call them", else no button.
2. One path did show a waiting state although nothing went out from the app: the night's card said "Booking request sent. Waiting for the venue." for a table the organiser had asked for themselves and that was not yet answered, or that waited for their OK. Repaired in words only.
3. A dev or marked preview build with `EXPO_PUBLIC_BOOKING_TEST_MODE=1` plays Tilly on the phone. There, "Send request" leads to the tracker with "Request sent on WhatsApp". The tracker now also says "Test mode: nothing was sent." Such a build keeps Tilly's words even with the switch off. A friends' build should not set that variable.
4. The cut button (3a) could not be reproduced here. See "Known limits": it needs a look on an Android phone.

## The walk before any change (switch off, then on)

| Screen | It said, switch off | Buttons |
|---|---|---|
| Book panel from a place page, no plan (same while a plan is voting) | "Tilly writes it, you tap send." / "Tilly asks X for you once your crew has decided..." / "Start a plan: your crew votes, and Tilly asks the venue for the table when it's decided." | Message them on WhatsApp, or Call them; Plan this with friends |
| Same, venue with no number | "We can't book X through Plansy yet. Call them or message them yourself." | Plan this with friends |
| Booking step of a voting plan | "There's nothing to book yet. The plan books once the Huddle has a winner." | Back; Can't make it |
| Result of a decided plan | "Book a table for 3 at X. I've written the message and the call script for you." | Directions; See the place; Book it myself |
| Panel of a decided plan | "We haven't confirmed X's number by phone yet, so Tilly can't message them..." | Message them on WhatsApp, or Call them, then They said no / yes; none with no number |
| Same, a friend | "The organiser books the table. You'll see it here as soon as it's sent." | Close |
| Booking step, venue marked for WhatsApp | "X hasn't joined Plansy yet, so I can't message them. Send this from your WhatsApp..." | Message them on WhatsApp |
| Booking step, asked and not answered | "You asked X. Did they say yes?" | They said no; They said yes; Cancel this request |
| Night's card, same booking | "Booking request sent. Waiting for the venue." | See the booking |

Switch on: the panels read as above, except a marked venue in a decided plan: "Tilly sends it on WhatsApp to X", "Not now" and "Send request". All of these words are unchanged.

## What changed

- One place decides the words: `apps/mobile/src/features/plan/booking/words.ts`. It follows the booking port, which the switch sets (test mode counts as on, as the result screen already did). No second switch. With the switch off, screens say the crew votes, then you call or message the place.
- Changed with the switch off: the panel (no plan, decided plan, friend, heading "How to ask them"), the place page's own booking sheet, the booking step (friend, marked venue, "The booking was cancelled."), the night's card, the table alert's foot line, the search filter ("Takes bookings"), the Tilly limit sheet (no "Book by tap").
- 3a: the older sheet (`ui-native` `Sheet`) now keeps 8 points inside its scrolling part under the last control, taken from the panel's own bottom padding. Nothing moves; the cutting edge is 8 lower. It covers every screen on that sheet, the plan ones being: join with a code, keep a plan again, and the sheets of members, vote, plan home, new plan, booking and the shared plan parts.
- 3b: taste tiles and allergen tiles go from three in a row to two (or one) when the longest word would not fit.
- 3c: closing any sheet, in either kit, puts the keyboard away.
- Two snapshot files updated for the new switch-off words.

## Found and left, and why

- "Tilly asks a day" on the Plus page and elsewhere: counts questions, not bookings.
- "Tilly writes it, you tap send." / "Tilly writes what to say." / "I've written the message and the call script": she writes, the person sends. True.
- "We can't book X through Plansy yet": says it does not book. True.
- "Booking in progress" (result, Today, plan status chips): the organiser's own ask is in progress; it names nobody as sending.
- "A table is being asked for..." (booking step when the booking cannot be read), "Cancel this request": the organiser's own ask.
- "Request sent on WhatsApp" tracker and the server's hand-off lines for a booking Tilly's live route made earlier: they would be true, and need that route to have run.
- "Books by WhatsApp", "Booked with Plansy" badges and stamps: facts about a venue or a past visit.
- Ask's "You'll see the exact details before anything is sent": only in the made-up stand-in (`EXPO_PUBLIC_TILLY=fixture`). Live Ask answers come from the server, which was not touched.
- Invites, first-run screens, help, notices: nothing found that promises a booking.
- The place page's own booking sheet (`place/sheets.tsx` `BookSheet`) has no caller today; its words are fixed all the same.

## Tests run (only the changed folders and beside them)

- Phone app, `vitest run` on features plan, night, place, plus, search, alerts, onboarding, settings, ask, plus `src/ui` and the sheet room test: `Tests  3 failed | 1313 passed | 2 skipped (1318)`. Two failures were the two snapshots, updated after. The third (`night/__tests__/album.test.tsx`) passed alone: `Tests  14 passed (14)`.
- After the last edits: plan, plus, onboarding: `Test Files  35 passed (35)`, `Tests  501 passed | 2 skipped (503)`; then `bookingWords.test.tsx` with one test more: `Tests  25 passed (25)`.
- Snapshot files after update: `Tests  45 passed (45)` and `Tests  25 passed (25)`.
- `packages/ui-native`, whole: `Test Files  31 passed (31)`, `Tests  1409 passed (1409)`.
- Types and lint: phone app clean. `ui-native`: types and lint clean.
- Against the old code: screen and tile tests `16 failed | 18 passed (34)`; sheet tests `7 failed | 1 passed (8)`.
- The full suite was not run.

## Done when

- A test per screen of point 1, switch off, failing if a promise comes back: done (`plan/__tests__/bookingWords.test.tsx`).
- With it on, today's words: done, same file.
- One search of the shown text for the promise: done (`PROMISE`, over text and spoken labels).
- Tests for 3a, 3b, 3c that failed before: done (`ui-native/test/pxbookwords.test.tsx`, `onboarding/__tests__/tiles.test.tsx`).
- Changed tests, types, lint, `ui-native` whole green: done, with the album note above.

## Known limits

- 3a: in a browser the button was whole before and after; it sat exactly on the scrolling part's edge. The repair rests on that edge being what cuts on Android. Not tried on a phone.
- 3b: word widths were measured in the label font in a browser; not tried on a phone at large text.
- 3c: tested against the keyboard call, not on a phone.
- The "on" tests use a port that says it is live, not the real live route with its server calls.

## Left

- A look on an Android phone at 3a, 3b and 3c.
- No row of `docs/OPEN-ITEMS.md` was closed. The sending, the server, the switch and build files are untouched.
