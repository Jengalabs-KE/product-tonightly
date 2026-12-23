# pf35b-fix1: the booking page says why nothing was saved, beside the buttons

Status: finished

Run as: the model named on the brief's Model line, effort medium (model names are not written into repo files). No helpers or sub-sessions.

## For the orchestrator

- The work is on `organizer-booking-flow-merge-pb6ni5` (without its prefix), the branch this session was assigned. It holds all of pf35b (`organizer-booking-flow-behz71` at `17acc81fd`), the latest `main` (`f58ce85`, merged clean) and the fixes below. Land this branch in place of the first one.
- No migration, no new setting, no API change.

## What changed

All in `apps/web/src/consumer/plan`, mostly `SelfBooking.tsx`.

| Review finding | Now |
| --- | --- |
| 1, **major**: the reason a tap saved nothing is off the screen | **Fixed.** Before the venue is asked, the reason shows in the "Asked them? Tell us" card, just above "They already said yes", and not at the top. |
| 1, the new number is off the screen too | **Fixed.** The words hold it: "The plan just changed, so nothing is saved yet. It is now Saffron Yard, Sat 5 Dec, 7:00 pm, for 4 people. If that is right, tap again." |
| 2: the time moved after the message was opened | **Fixed.** "Your message said Sat 5 Dec, 7:00 pm, and the table is for Sat 5 Dec, 9:30 pm now. Tell them that too." |
| 3: "You told us you asked them" shown to people who did not | **Fixed.** "The organiser asked them. Plansy has not messaged them." |
| 4: "They already said yes" stays on for a new place | **Fixed.** It belongs to the place it was switched on for. |
| 5: "Copied" after the message changed | **Fixed.** It shows only while the copied words are the ones on the page. |
| 6: the two-table limit is said only after the venue was asked | **Fixed.** The page asks the API first (`bookingTrust`, already there) and says so above the message. If that cannot be read, the page works as before. |
| 7: a place we know is shut still offers a message | **Fixed.** No message, WhatsApp or Call. It says we have the place as closed. A table already booked can still be saved. |

- `selfBookingCalls.ts` can call `bookingTrust`. `words.ts` has `isShut`, used by the decided page and the booking page.
- `tests/journey/faults.journey.ts`: one new case for the major, and the new sentence in the F4 case.
- Five snapshots updated: one sentence, and field ids the framework numbers itself.

## Tests run

The brief asks for all tests of each changed package. The session rules say not to run the full suite even then, so I ran the changed files' tests, those beside them, and the ones named. The merge session runs the rest.

Web plan folder and `signed-out.test.tsx`:

```
 Test Files  24 passed (24)
      Tests  710 passed (710)
```

An earlier run of the same set, at the same time as the web build, had one failure: `lastAnswer.test.tsx`, "are kept while signed in and gone at a sign-out". This work does not touch it. It passed 3 times alone and in the full run above. It looks sensitive to a busy machine.

The new tests against the old page: `Tests  10 failed | 27 passed (37)`. So they catch the faults.

Web first-screen check:

```
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.
```

Whole browser journey, on a fresh local database with every migration:

```
  18 passed (1.2m)
```

`services/agents`, `test/plan.test.ts`: `Tests  15 passed (15)`

Type checks: web, agents and tests, clean. Lint: the web plan folder and `tests/journey`, clean.

Not run: the rest of the web and agents suites, the API's tests (no API file changed), the phone app, a real phone.

## Done when

- **Latest `main` merged in:** yes, no clash.
- **The major is fixed:** yes. In a real browser at 390 x 844, 430 x 932 and 1440 x 900, with the booking refused, the whole reason is on the screen after the tap.
- **The minors, if small:** all six fixed.
- **All tests of each changed package:** not all, see "Tests run".
- **Type checks and the first-screen check:** pass.

## Known limits

- "They already said yes" goes off when the place changes, not when only the time changes. The page does say the time moved if the message was opened.
- The two-table warning does not stop the organiser from messaging the venue. It only tells them first.
- The refusal in the new journey case is a made-up API answer. The real limit is covered by the API's own tests.
- `/me` is at 299.8 of 300 KB. Not from this branch.
- `scripts/db-start.sh` failed on this machine when its Docker network did not exist yet. I made the network by hand and did not change the script.

## What is left

- The "I decide" page (`IDecideHome.tsx`) has its own WhatsApp link that records nothing. It needs its own task, as pf35b said.
- The F1 journey case passes but still has "KNOWN FAULT" in its title.
