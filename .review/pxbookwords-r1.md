# pxbookwords, review round 1

Round: 1
Reviewed commit: 7b69d5b4643b1f2979ad3998f6efaba8bbab0aa8 (against main at 7501a5ebf77cdd4a78b134606c4c3d87d67f1805, which is also the merge base)
Blockers: 0
Majors: 2
Minors: 8

The reviewer did not write this change. Report only: no code was changed. Made-up people and places only.

## Findings

Paths are under `apps/mobile/src/features/` unless they start with `packages/`.

1. [major] `plan/screens/Booking.tsx:79`. **One promise is left: "The plan books once the Huddle has a winner."**
   - Trigger: switch off, a plan still voting, open its booking step. The plan books nothing; the organiser calls or messages. This is the only sentence on that page that says what happens next.
   - The new test asks for this sentence by its words (`plan/__tests__/bookingWords.test.tsx:166`), and its search pattern does not know "the plan books".
   - Smallest fix: one more line in `plan/booking/words.ts`. Off: "There's nothing to book yet. Once your crew has decided, the organiser calls or messages the place." On: today's words. Add "the plan books" to the pattern.

2. [major] `plan/screens/Result.tsx:323` and `plan/booking/Sheet.tsx:319-325`. **A decided place with no number: a claim that is not true, then no way on.** On main too; the walk in the brief names this case, and the hand-over does not list it as left.
   - Trigger: switch off, a decided plan, the place has no phone and no WhatsApp. The result says "I've written the message and the call script for you." The tap on "Book it myself" opens a panel with neither. It says "Call them or message them yourself", then "plan with friends and pick another spot", though this is already a plan with friends. The only button is Close.
   - The booking step of the same plan (`plan/booking/PlanForm.tsx:124`) says "Try the runner-up, or walk in" and has no button for either. The phone app has no other way to change the decided place here, or to save a table the organiser got by other means.
   - A place with only a website gets the same untrue line, but does get "Open their website".
   - Smallest fix, switch off only: on the result, say the message is written only when the place has a WhatsApp number, and the call script only when it has a phone. With neither, say "We don't have a number for X. Walk in, or ask them another way." On the booking step, show the button that already exists for a shut place, "Booked it? Save it here" (`f.save`), when there is no route.

3. [minor] `packages/ui-native/src/v2/sheetFrame.tsx:282-284`. **The 8 points are safe, but they probably do not explain the cut that was seen.** See "The cut button" below. Smallest fix: a look on an Android phone with "Join with a code" open, keyboard up, at normal and at larger text, before 3a is called closed.

4. [minor] `plan/screens/Plans.tsx:219-227`. **"Join with a code" still shows its button cut when the keyboard is up and text is large.** It is content that scrolls, so the person can get to it. Worked out from the real font and the layout engine, keyboard at 42% of the screen, button 52 high:
   | Phone | Text | Hidden before | Hidden now |
   |---|---|---|---|
   | 360 x 740 | 1.15 | 4 | 0 |
   | 360 x 740 | 1.3 | 47 | 39 |
   | 360 x 740 | 1.5 and 2 | all | all |
   | 320 x 640 | 1 | 37 | 29 |
   | 411 x 891 | 2 | all | all |
   Smallest fix: put the long note under the button, or let the sheet scroll to its end when the keyboard comes up.

5. [minor] `packages/ui-native/src/v2/keyboardRoom.ts:10`. On an iPhone a sheet does not make room for the keyboard at all (the room is always 0 there, and the page's own lift does not reach a sheet). From the code, the button of "Join with a code" lies under the keyboard until the person presses return. Same on main. Smallest fix: a task of its own.

6. [minor] `plan/booking/words.ts:31`. "Your crew has voted. Call or message X yourself, then tell them how it went." It is also shown when the organiser locked the plan before everyone voted, and "them" can be read as the venue. Smallest fix: "Your plan is decided. Call or message X yourself, then tap how it went."

7. [minor] `plan/screens/Booking.tsx:200`. A table that Tilly's own route booked earlier, seen in a build with the switch off: the cancel sheet says "I'll tell X the table isn't needed, and tell your crew." The tap then answers "This one can't be cancelled from your phone yet. Call them to cancel it." Rare: it needs a booking from another build. The hand-over calls the leftover words for such bookings true; this one is not. Smallest fix: with the switch off say "Call X to cancel it" and leave out the button.

8. [minor] Four new branches have no test that goes red (tests listed below):
   - `words.ts:41`, the "waits for the organiser's OK" line;
   - `night/screens/Night.tsx:286`, Tilly's booking against the person's own, with the switch off;
   - `plan/screens/Booking.tsx:302`, the same split for "The request was cancelled.";
   - `src/ui/index.tsx:145-150` and `onboarding/v3.tsx:101`: the extra tenth, the border and padding, and the one-in-a-row width of the tiles.
   My own walk saw the right words in the first three. Smallest fix: one test each; for the tiles, a phone 320 wide at 2 times text.

9. [minor] `ask/anywhere/context.ts:32,35`. "Book for Friday 20:00" and "Book before it fills" are ready-made questions to Tilly. They are not shown today (`SUBJECT_REACHES_TILLY` is false). They become a booking promise the day that is turned on with the booking switch off. Smallest fix: take them from `words.ts` when that happens.

10. [minor] `plan/booking/Sheet.tsx:230` (as on main). With no plan, after the tap: "When they answer, tap how it went so your crew knows." Without a plan nobody is told and nothing is kept; the next panel says so. Smallest fix: show the line only inside a plan.

## 1. The walk, switch off

I walked 108 screen states in a test of my own and read every text and spoken label: the panel with no plan, in a plan, and as a friend; the result; the booking step; the night's card; the plan's home. Places had both numbers, only a phone, no number, or only a website. Bookings were none, asked, waiting for an OK, confirmed, declined, cancelled, and made by Tilly's route.

- Outside findings 1, 2 and 7, no text, button, notice, spoken label or waiting state promises or claims a request.
- No "Send request" and no "Book it, Tilly" for any place, also one marked for WhatsApp.
- With a WhatsApp number or a phone, the person has the button for it, the words to use, and "They said yes / no" after. A "no" leads to a quick re-vote or to contacting the place again.
- I searched the phone app for the same promise in other words. Findings 1, 9 and 10 came from that.

## 2. Switch on

- 106 screen states, the same walk on main and on this commit: every text and spoken label is identical.
- The files that send (`useBookingForm.ts`, `tillyBookings.ts`, `serverBookings.ts`, `bookingPort.tsx`, `logic.ts`) are untouched, and so are the server and the build files.
- The new words sit inside the app's one booking provider (`shell/RootLayout.tsx:81`), so they see the live route when the switch is on.
- One line is new, only on the marked test-mode tracker: "Test mode: nothing was sent." It is true.
- The sheet and tile repairs apply with the switch on too, as the task asks.

## 3. The sheet, the tiles and the keyboard

- 21 sheets in 11 files use the changed kind: search filters, night, bill split, vote, members, plan home, new plan, booking, plans, kept plans and the shared plan parts. They all go through one frame, so I checked the frame with content from short to far too long.
- I built the frame's boxes in the phone's own layout engine: 8,640 cases (four phone sizes, six screen densities, text at 1 to 2 times, the phone's buttons at 0, 24 and 48, keyboard up and down).
  - The sheet's height did not change in any case, the button did not move, and no sheet that fitted began to scroll.
  - At the end of the scroll the last button is always clear of the keyboard and of the phone's buttons, by at least 7 points.
  - Room under the button inside the part that cuts: from -0.7 to 0.4 points before, 7.3 to 8.4 now.
- Tiles: the words measured in the real font, five widths from 320 to 430, six text sizes from 1 to 2 times: no word breaks. Three in a row stay three at normal text.
- Closing puts the keyboard away in both kits, however the sheet closes. Tested through the keyboard call, not on a phone.

**The cut button (3a), from the code.**
- On Android the scrolling part cuts exactly at its own edge, and the last button used to end on that edge. The layout engine rounds to whole pixels, so up to one pixel could be lost there. The 8 points remove that at every text size. Sure of this.
- That is one pixel, not a visible slice of a button. The only larger cut I can find in the code is finding 4: with the keyboard up the sheet is taller than its room, and it scrolls. The 8 points show 8 more of the button there and do not do away with the cut.
- So: very sure the change does no harm, very sure about the edge itself, and not sure (about one in three) that it ends the cut that was reported. Only a phone can settle it.

**The test-mode variable.** `EXPO_PUBLIC_BOOKING_TEST_MODE` is set in no build file or script in the repository: not in `apps/mobile/eas.json`, `package.json`, `scripts`, `infra` or the workflow files. It appears in two README commands for a browser walk, in one test, and in notes. The preview profile does set `EXPO_PUBLIC_PREVIEW_BUILD=1`, so the variable would work in a friends build if someone set it. That profile also reads variables kept with the build service, which can't be seen from here: look there once before the friends build.

## 4. The tests

- No existing test file was changed. Two snapshot files changed, only in the two sentences that were meant to change. Three test files are new. None is weaker.
- 30 breaks, one at a time. 23 went red in the new tests, and one more (test mode not counted as on) in the older plan tests. Six stayed green: the four points of finding 8, where the tiles count as three (those three were tried on the new tile tests only).

Tests: whole run, once, in a clean copy of exactly this commit, in parts at the same time.
- Phone app, part 1: `Test Files  89 passed (89)`, `Tests  1247 passed (1247)`
- Phone app, part 2: `Test Files  88 passed (88)`, `Tests  1444 passed | 2 skipped (1446)`
- `packages/ui-native`: `Test Files  31 passed (31)`, `Tests  1409 passed (1409)`
- Types and lint, phone app and `ui-native`: clean, exit 0 all four.
- Nothing failed, so no file was run again on main. The known shaky tests did not fail in this one run. One green run does not show they are steady; The two I could find named in the notes are `night/__tests__/album.test.tsx` (failed once for the builder) and `src/shell/__tests__/shell-walk.test.tsx` (fails under load); both passed here.

Verdict: fix needed. Findings 1 and 2 are small and in words the change already has a place for. The rest of the change does what the task asked, and nothing a person reads changed with the switch on.
