# pxagent3-fix2: a stop holds in the last four cases, and "told" only when the note arrived

Status: finished
Kind: fix, the one extra repair allowed by the owner (list 121), after `.review/pxagent3-r2.md`. Model and effort: the ones the brief set (the name is left out of the repository; the effort is medium by the brief, the session cannot read its own setting).
Base: `origin/claude/pxagent3-fix-dgro4s` at `b0756dd8b`, with `origin/main` at `d9959bbac` merged in. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Only made-up venues and the stand-in sender were used. No database step, no phone or web file.

## What changed

**Major 1, closed.** `jobs.ts`: a new reply is stored in a step of its own (`storeReply`) before anyone reads it. From then on it counts as unread, so all other groups wait. The timer that stored it carries a mark. So a repeat does nothing, and a run that broke off after the first step still acts on the reply, once.

**Major 2, closed.** `reply.ts`: `mayAskToStop` is a wide word list, English and Swahili. When it matches, the fixed rules say nothing and the reader decides, also beside a refusal, "fully booked", a question or a yes. If the cleaner takes those words out, in whole or in part, they count as a stop. The reader's instruction got one line: a stop counts also when the venue answers the request as well. "Stop by at 8pm" was read as a stop before and shut the venue; now it is not.

The table is `services/agents/src/booking/stop-words.test.ts`: 96 made-up replies, 50 stops and 46 that are no stop.

**Major 3, closed.** `jobs.ts`, `venue-word.ts`: with no reading host allowed, a reply stays unread, as when the reader is down. Nothing goes to that venue, and the desk is asked.

**Major 4, closed.** `jobs.ts` (`lockById`): a booking that another module moved is settled first, and the reply is then handled. The first reply after a check-in is stored, and a stop in it is obeyed.

**Major 5, closed by the owner's word.** The note now records that it arrived (`closingNote.arrived`). `venueTold` is true only then; `venueWritten` is the older, weaker fact. The words are in the table below. A cancelled table follows the same rule and keeps its call button until the note arrived.

**Minors.**

1. Closed. `plans/close.ts`: when a plan is called off, the note's own timer runs on, and so does the word that it arrived. All other timers stop, as before.
2. Closed. A nudge, question or yes that failed for a moment, and may not go any more because of a stop, is given up like any failed message.
3. Closed. A request held back by unread words after 9:00 gives the same Activity row and the same line as a pause, once.
4. Closed. Other words when the note has not gone (new notice `desk_expired_yes_not_told`).
5. Closed. One common form before comparing: "+254 (0)712...", "+2540712...", "00254...", "0712..." and "712..." are one number.
6. and 7. Not touched. They are rows in `docs/OPEN-ITEMS.md`. The older row "With no reading host allowed at all" is taken out, because major 3 closes it.

## Changed words

| Where | Before | Now |
| --- | --- | --- |
| Request withdrawn, the note went and has not arrived yet | "The venue was told you no longer need the table." | "We wrote to the venue that you no longer need the table." |
| The same, once delivered or read | the same | "The venue was told you no longer need the table." |
| Table cancelled, the note went and has not arrived yet | "The venue has not been told yet. Call them." | "We wrote to the venue that you no longer need the table." |
| Table cancelled, delivered or read | "The venue was told." | the same |
| Plan moved, the note went and has not arrived yet | "We told them you don't need the table." | "We wrote to the venue that you no longer need the table." |
| Plan moved, delivered or read | "We told them you don't need the table." | the same |
| The note failed or will not go | "The venue has not been told..." | the same |
| Activity: the desk had a yes, time ran out, the note has not gone | "...so we let the table go. Still want it? Call them before you go." | "<venue> replied yes, but our desk did not confirm it in time. Nothing is booked, and they have not been told yet. Still want it? Call them before you go." |
| A request held back by unread words after 9:00 | "Venues get requests from 9am. Tilly sends it then." | "Tilly can't message this venue for now. Message or call them yourself. If it is back on in time, your request goes then." |

Two new sentences: "We wrote to the venue..." (the owner's) and the Activity one. The others existed.

With the stand-in sender, "We wrote" turns into "was told" after a few seconds.

## Tests

New and changed tests on the old code (the join of `b0756dd8b` and main), so they are red first:

```
agents stop-words + venue-told:                  Tests  152 failed | 239 passed (391)
API pxagent3-stop-and-unread:                    Tests  18 failed | 21 passed (39)
API pxagent3-stop-and-unread, major 4 again:     Tests  2 failed | 37 skipped (39)
API pxagent3-venue-told + pxagent-plan-moved:    Tests  19 failed | 71 passed (90)
```

In the first API run the two tests of major 4 were green on the old code, because another timer settled the booking first. The test was made stricter; the third line is that second run. Three new tests are green on the old code on purpose: two forms of a number that already matched, and two different numbers that must not match.

At the end, on the final code. Each API part ran on its own fresh database, built from all 170 migrations:

```
services/agents, whole:              Test Files  63 passed (63)   Tests  3310 passed (3310)
services/notify, whole:              Test Files  18 passed (18)   Tests  292 passed (292)
API, booking and plan tests, part 1: Test Files  24 passed (24)   Tests  324 passed | 2 expected fail (326)
API, booking and plan tests, part 2: Test Files  24 passed (24)   Tests  265 passed | 2 expected fail (267)
API, booking and plan tests, part 3: Test Files  24 passed (24)   Tests  353 passed | 2 expected fail (355)
API, booking and plan tests, part 4: Test Files  24 passed (24)   Tests  449 passed (449)
API, booking and plan tests, part 5: Test Files  24 passed (24)   Tests  430 passed | 2 expected fail (432)
API, booking and plan tests, part 6: Test Files  23 passed (23)   Tests  533 passed | 1 expected fail (534)
made-up venues (tests/fake-venues):  Test Files  1 passed (1)     Tests  58 passed (58)
```

The six parts are the 143 API test files that name a booking or a plan. The 9 "expected fail" are older tests marked so. Types and lint: clean for `services/agents`, `services/notify` and `apps/api`.

Older tests that changed:

- `pb5-tilly-booking.test.ts`, the test named in major 3: it now expects that the reply stays unread, that the desk is asked and that nothing goes back.
- Tests that expected "told" at once (`venue-told.test.ts`, one line in `state-machine.test.ts`, `pxagent-plan-moved.test.ts`, `pxagent3-venue-told.test.ts`): they now expect "We wrote", then the word that it arrived, then "told". That is one step more, not one less.
- `venue-told.test.ts`, "a booking written before this change": such a booking has no record of the note, so it now says "We wrote".
- `venue-replies-300.test.ts`: the list of known wrong readings lost the two "Stop by..." replies, because they are read right now.
- `templates.test.ts`: the new notice was added.

Not run: SQL, admin, web and phone tests, and the API files that name neither a booking nor a plan. None of their files changed.

## The join with `origin/claude/booking-words-majors-0jq1lu` at `43f0e24c5`

Tried in a throw-away copy, now removed. No merge is on this branch.

- Clean: yes, no clash. A first try clashed on one line in `plan-moved.ts`; that wording was moved out of its way.
- Types of `apps/api`: clean.
- Booking tests on the join, two parts, each on a fresh database. Green:

```
join, part 1:                        Test Files  7 passed (7)     Tests  207 passed (207)
join, part 2:                        Test Files  7 passed (7)     Tests  183 passed (183)
```

Its phone and web tests were not run on the join.

## Done when, line by line

- Majors 1 to 5 closed with tests: yes.
- Minors 1 to 5 closed with tests: yes.
- The table of at least 60 replies, stops and no stops: yes, 96.
- The counts are here: yes.
- Changed words listed: yes.
- Pushed: yes. No test runs any more: yes.

## Known limits

1. The table of major 2 uses a pretend reader that knows the answers. It proves that the reader is asked, not that a real host reads each one right.
2. The word list is wide. A harmless reply such as "Do not send the deposit yet" now needs the reader. While the reader is down, or no host is allowed, that venue waits until the words are read (minor 6 is the row for it).
3. A reply that the cleaner empties and that says "do not send a message" counts as a stop, also if the venue meant only this once.
4. A stop in words that are not on the list, beside a plain refusal, can still be read as the refusal only.
5. A note sent before this change says "We wrote", unless the host says later that it arrived.
6. If the host never says that a note arrived, the booking says "We wrote" for good.
7. A stop or a pause in the same instant as a send was not tried.
8. A comment in `services/agents/src/model/provider.ts` (`noBookingHost`) still tells the older rule of major 3. The file was not ours to change.

## Left

Land it, with the join above. Minors 6 and 7 stay as rows, before any real venue.

## Founder said

Nothing was typed in this session.
