Round: 1
Blockers: 0
Majors: 1
Minors: 6
Tests: fail (2 tests, one in the API and one in the tests package; both fail the same way on `main` without this branch)
Verdict: not ready. One small fix, tried here, closes the major.

# pf35b: from "It's on" to a booked table

Reviewed: `organizer-booking-flow-behz71` at `17acc81fd`, merged locally with `origin/main` at `1a34c5bd438a3c882160a0659b633ad677c3f336`. The merge was clean and was not pushed.
`main` moved to `f8a1fbb11b4fb37e497ab3b4265c415b81a990dc` while I worked. The branch merges cleanly there too. I ran the web suite, the web type check, the first-screen check and the plan manager's tests again on it, not the API suite: this branch changes no API file.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.
"Shown" means I made it happen on the merge. "Read" means code only.

## Major

1. `apps/web/src/consumer/plan/SelfBooking.tsx`, the `{err ? <Notice tone="error">...` line under the page title. **When a tap saves nothing, the reason is off the screen, so the organiser sees nothing happen.** The buttons moved to the bottom of a longer page. The reason still shows at the top. Shown in a real browser, by tapping "I sent the message" when the server refuses the booking:

   | Screen | On `main` | This branch | With the fix below |
   | --- | --- | --- | --- |
   | 390 x 844 | on screen | 401 px above it | on screen |
   | 430 x 932 | on screen | 357 px above it | on screen |
   | 1440 x 900 | on screen | 303 px above it | on screen |

   The numbers depend on how far the person has scrolled. On a phone the two never fit together. On a laptop they can, just.
   - **Someone joined a moment ago.** The page says "The plan just changed, so nothing is saved yet", 401 px above the phone's screen. The new number is off the screen too. The organiser either leaves, thinking it is saved, or taps again, and that saves a number they never saw. The branch promises they see it first.
   - **The organiser already holds two tables.** The server says "You already hold 2 tables on other plans. Free one first." Three taps, and nothing changed on the screen. They have already messaged the venue.
   - **A field is empty.** The same with "Add how many, from 1 to 40."
   - Why major: it is on the main path, on phones, and `main` does not have it. The organiser can believe a table is recorded when it is not. Then nobody is asked "Did they say yes?".
   - Smallest fix, tried: while the page is at the "ask" step (`phase === "start"`), show that notice in the "Asked them? Tell us" card, just above "They already said yes", and not at the top. All 658 tests of the plan folder still pass, and so does the type check. Add a test that the reason is inside that card.

## Minors

2. [new] `SelfBooking.tsx`, `Opened` and the "Did you send it?" notice. **If the time changes after the message is opened, nothing says so.** Shown: the message asked for 7:00 pm, the plan moved to 9:30 pm, the organiser came back, and one tap recorded 9:30 pm. For the number there is a line ("Your message said 3, and the table is for 4 now"). Smallest fix: keep the time in `Opened` as well, and say the same for it.
3. [new] `SelfBooking.tsx`, the note on the "Did they say yes?" card. **"You told us you asked them" is shown to people who told us nothing.** Shown for a new organiser: right under "You run this plan now". Read: a member who opens the page gets it too. Smallest fix: "The organiser asked them. Plansy has not messaged them."
4. [new] `SelfBooking.tsx`, `saidYes`. **"They already said yes" stays on when the place changes.** Shown: switched on for one venue, the plan moved to another, and the next tap sent "said yes" for the new one. Rare. Smallest fix: switch it off when the place changes.
5. [new] `SelfBooking.tsx`, the copy button. It still says "Copied" after the number, and so the message, has changed. Shown. Smallest fix: say "Copied" only while the copied words are the ones on the page.
6. [older, more visible now] The two-table limit is checked only after the venue has been asked. Shown. The API can already answer this before (`bookingTrust`), and the web does not use it. Smallest fix: ask it when the page opens, and say so above the message.
7. [older, more visible now] A place known to be shut. The decided page says only "Booked it? Save it here", but the booking page then says "Ask Journey Corner yourself" and offers WhatsApp and Call. Shown. Smallest fix: leave out the message part for such a place.

## The faults it set out to close

| Fault | Result |
| --- | --- |
| F2, two ways to book side by side | **Closed.** One button on the decided page. |
| F3, someone joins after the page opened | **Closed in the data, not on the screen.** Nothing wrong is saved on the first tap, but see finding 1. |
| F4, recorded, nothing sent, nothing said | **Closed.** Shown in the browser: opening WhatsApp and coming back records nothing, also after a reload. |
| F5, "1 people" | **Closed.** |
| Booking agent's table size (`manager.ts`) | **Closed** in the manager. Nothing calls it with the new number yet, as the hand-over says. |
| After a "no", the new place is used | **Closed.** |

- No sentence on the two pages says that Plansy messaged the venue.
- A made-up venue gets no WhatsApp or phone link. Shown.
- Phone size in light and dark: looked at, and it reads well.

**The new tests are real.** I took out seven parts of the change, one at a time, and a test failed each time.

## Tests

On the merge with `1a34c5bd4`. Each API part and each module with a database ran on its own fresh one, with all 143 migrations.

| What | Result |
| --- | --- |
| Web, whole package | `Test Files  160 passed (160)`, `Tests  2534 passed (2534)` |
| Web first-screen check | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.` |
| Agents, whole package | `Test Files  51 passed (51)`, `Tests  2377 passed (2377)` |
| Tests package | `Tests  1 failed \| 393 passed \| 4 expected fail \| 48 todo (446)` |
| Browser journey, all cases | `17 passed (1.4m)` |
| API, part 1 of 4 | `Tests  504 passed \| 1 expected fail (505)` |
| API, part 2 of 4 | `Tests  370 passed \| 5 expected fail (375)` |
| API, part 3 of 4 | `Tests  1 failed \| 503 passed \| 4 expected fail (508)` |
| API, part 4 of 4 | `Tests  508 passed (508)` |
| API modules with their own settings: ask, takes, whatsapp | `118`, `143`, `82` passed, none failed |
| advisory, consents, editorial, freshness, seen | `39`, `31`, `6`, `20`, `20` passed, none failed |
| whatsapp, offline | `20 passed \| 9 skipped (29)`; with a scratch database: `29 passed (29)` |
| Type checks: web, API, agents, tests | clean |
| Lint: the plan folder, `services/agents/src/plan`, its test | clean |

On the merge with `f8a1fbb11`: web `Tests  2534 passed (2534)`, web type check clean, first screens `0 over`, plan manager `15 passed (15)`. The plan page is 296.6 KB and the booking page 243.1 KB of 300 KB.

**The two failures are not from this branch.**
- `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It fails alone, twice on the merge and twice on `main`. The file's evening failures are already in `docs/OPEN-ITEMS.md`.
- `tests/unit/visible-name.test.ts`: six lines that hold the old name. The same six on `main`.

Not run: phone app tests (nothing there changed), a real phone, GitHub Actions.

## For landing

- `/me` is at 299.8 of 300 KB. That is not from this branch, but the next change there may fail the check.
- The commits have the right author, no credit lines and no vendor names.
- The case for F1 in `faults.journey.ts` still has "KNOWN FAULT" in its title, though it passes. The hand-over says so.
- The build's hand-over names one more page with its own WhatsApp link that records nothing (`IDecideHome.tsx`). I read it and agree. It needs its own task.
