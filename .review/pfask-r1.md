Round: 1
Findings: 3
Blockers: 0
Majors: 0

Reviewed: `oracle/pfask` at `16d2003b4`, diff from `76cfb9e5ca`. Measure: the Goal and "Done when" of the pfask-p1 brief. "My own test" is a throwaway file of 11 cases, not committed.

## Each point of the brief

- **Book on the chat row: done.** My own test, a place called "Cafe (No. 1) & Co" with each of `book`, `message_venue`, `call_yourself` and `request_table`: one button each time, spoken "Book Cafe (No. 1) & Co".
- **Book on the second and later results: done.** My own test, 5 bookable chat rows: 3 have Book, and all 5 do after "Show 2 more".
- **Book on a first result at level 2: done.** The job's test covers it, light and dark.
- **No booking action, no Book: done.** Rows with no actions, or only `save` and `tickets`, show none. An event row, and a row whose caller passes no `onBook`, show none.
- **Nothing is sent before Send request: done.** Book on a row only opens the sheet; 0 approvals after the tap.
- **The Ask-screen test proves its name: done.** I made the sheet show "Wrong reason" on purpose, and the test failed on that check. If the pick card lost its Book, the first button would be a row's, and the title check compares the sheet with the pick's own title.
- **Tests failed first: true.** The job's tests on the old `OptionCard.tsx`: `8 failed | 20 passed (28)`. All 8 are in `bookRow.test.tsx`; the ninth there checks that Book is absent, so it rightly passes on old code.
- **A screen reader hears the name with Book: done on rows, not on the pick card** (finding 1).
- **Light and dark snapshots updated on purpose: done.** 4 screens per theme. I looked at 4 of the 8 pictures. In two of them (04 dark, 06 light) Book shows on the bookable row and not on the row above it; the other two (03 light, 08 dark) have no bookable place in view. See finding 3 for how they were made.
- **Files: inside the brief's list.** Minor 1 of the earlier review was left alone, as ordered.

## Tried to break it

- "Closest we have" rows and rows still arriving while Tilly searches: Book shows, by the same rule.
- Book is beside the row's "open" button, not inside it, so a tap on Book does not also open the place.
- A web find with a booking action (the server sends none today): the sheet says it can't be booked through Plansy, and sends nothing.
- Book on one row, close, Book on another: the sheet shows the second place.
- An answer with no list of actions cannot crash the row: `model/thread.ts` drops it before it is drawn.
- What people now see: bookable rows are taller by one 44-point button. The one old check that changed ("exactly one Book on the screen") had to, and its replacement checks more.

## Merge with main

Clean, no conflict, with `origin/main` at `c9c28b49e`. Main did not touch the files this job changed. The changed tests also pass on the merged code (see Tests).

## Findings

1. [minor] apps/mobile/src/features/ask/components/OptionCard.tsx:117 The big pick card's Book is still spoken as just "Book". Input: a results page with "Pick" and "A", both bookable. The two buttons are spoken "Book" and "Book A". Someone moving from button to button cannot tell what the first one books. The job says so in its hand-over. Smallest fix: add ``label={`Book ${o.title}`}`` to that Button, and update the two tests in `plan/__tests__/sheet.test.tsx` that look it up by "Book".
2. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:171 The Tilly sheet opened from other screens (a place, an event, Explore) draws the same answers but passes no `onBook`, so no answer there has Book, card or rows. This was so before the job, and the order named only the card and the rows, so the job is not at fault; the goal "every bookable answer" is met on the Ask screen only. People can still book through Details, then the place page. Smallest fix: a follow-up that passes `onBook`, makes sure one `BookingSheetHost` is mounted, and tests that the booking sheet shows above the Tilly sheet.
3. [low] apps/mobile/src/features/ask/dev/walk.mjs:93 The 8 new pictures came from a script that was not committed, because the hand-over says this walk now stops at its voice step. So nobody can remake them with the README's command, and the other 30 pictures are still from 30 Nov. I did not run the walk. Smallest fix: drop or update the walk's voice step, then re-shoot the whole set.

## Tests

- Branch (`bookRow`, `screen`, `plan/sheet`, `ask/anywhere`): `Test Files 11 passed (11)`, `Tests 311 passed | 2 skipped (313)`. The 2 skipped are in the picture-making block, which is off by default.
- Merged with main at `936f6ee3e`: `28 passed (28)` and `35 passed | 2 skipped (37)`.
- Merged with main at `c9c28b49e`: `63 passed | 2 skipped (65)`.
- My own test, on the merged code: 10 of 11 pass; the 1 failure is finding 1.
- Mobile typecheck, and lint of the Ask feature: no errors.
- Not run: the browser walk, and a real screen reader on a phone. No database was needed.

Tests: pass
Verdict: minors only
