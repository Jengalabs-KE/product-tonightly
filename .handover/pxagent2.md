# pxagent2: the venue the agent asked is always told, once

Status: finished
Kind: build-plus. Model: the one the brief set (its name is left out of the repository). Effort: the brief asks for medium; the session cannot read its own setting.
Branch: the one assigned to this session (its name does not follow decision 146: please rename it when you land it).
Base: `origin/main` at `350d3fca9`, then merged with main as it was after stack-g. One conflict, in `bookings/agent/jobs.ts`: both sides kept.
Answers: `.review/pxagent-c2.md`, findings 1 to 4. All four were still open on main.

## In short

When a request ends, the venue that has it now hears so, once. A venue's yes is no longer hidden by its next message. The organiser hears that the table was let go. Booking a table yourself tells the venue the agent had asked. Made-up venues and the stand-in sender only; no switch was changed.

## What changed

| Finding | Now |
| --- | --- |
| 1. Venues told nothing at the hard stop | Every venue that has the request gets one closing note: also one that asked something, offered another time, or went quiet, and also when the plan never moved. An offer more than a day old, held by the desk, used to get nothing; it gets the approved closing template. |
| 2. A second message hid the yes | The last clear yes or no counts, as on the desk. The screen says our desk is checking the yes, and the organiser is told at the hard stop. If the plan wants the table again and the venue then offers another time or asks for a deposit, the organiser still sees that offer. |
| 3. "Call them before you go" | "... replied yes, but our desk did not confirm it in time, so we let the table go. Still want it? Call them before you go." |
| 4. Booking a table yourself | The agent closes its own request in the same transaction, and the venue is told. A request with no answer yet keeps its state, but its venue is told at once and not again at the hard stop. |

**Sent once, also after a crash.** The note, the state and the timers are saved together or not at all. Tests stop the work halfway, run it again, repeat a job that is done, and tap twice at the same moment.

**One exception, from the review's own fix for finding 4.** If the organiser's own table is at the same venue within 12 hours of the one asked for, the venue gets no "no longer needed" note, now or at the hard stop. It would be untrue and could lose them the table.

**Where:** `bookings/agent/jobs.ts`, `plan-moved.ts`, `handover.ts` (`bookingsMakeWay`), `bookings/self/routes.ts`, the booking machine (`state-machine.ts`, `status.ts`, `DESIGN.md`; one new row, T83), and one line in `services/notify/src/templates.ts`.

**Database:** no new step. **Deploy order:** API and worker together, then notify.

## Tests run

Local database, made-up data. Only the changed files and those beside them.

New tests on the old code (failed first):

```
API pxagent-plan-moved, the new tests:   Tests  15 failed | 4 passed | 32 skipped (51)
agents, state-machine:                   Tests  2 failed | 1169 passed (1171)
notify, templates:                       Tests  1 failed | 31 passed (32)
```

The 4 that passed there are guards: they check that something that worked still works (a no after a yes, an offer can still be taken, no note to the same venue, no note when the venue never got the request).

After the fix, merged with main:

```
API pxagent-plan-moved, pwfix-pause-booking, bookings-self-checkin:            Test Files  3 passed (3)  Tests  90 passed (90)
API pf25-booking-handoffs, pb5-tilly-booking, bookings-self, bookings-told-time: Test Files  4 passed (4)  Tests  86 passed (86)
API ps34-booking-trust, plans-cancel, -handover, -restore:                     Test Files  4 passed (4)  Tests  62 passed (62)
agents, src/booking and pb5-tilly-booking:                                     Test Files  4 passed (4)  Tests  1284 passed (1284)
notify, templates:                                                             Test Files  1 passed (1)  Tests  33 passed (33)
```

Before the merge, one run of `bookings-self` had 2 failures. That database was a copy of a used one. On a new database the same code passed 25 of 25, as did main; the likely cause is made-up phone numbers used twice.

Type check clean: API, agents, notify. Lint clean on the changed files. Not run: the full suite, SQL, admin, web and phone tests. No screen was checked by eye.

## Done when

| Line | Met |
| --- | --- |
| Finding 1 has a test that failed first and passes now | Yes: "at the hard stop" (7 tests) |
| Finding 2 | Yes: "a second message does not hide the yes" |
| Finding 3 | Yes: notify, "a venue that replied yes..." |
| Finding 4 | Yes: "the organiser books a table themselves" |
| No message sent twice, also after a crash | Yes: "a crash before the end is saved...", "two taps at the same moment..." |
| No existing test weakened | Yes: none was changed, only lines and tests added |
| The hand-over lists what was not reached | Yes, below |

## Known limits

- **Staff pause.** While staff have paused the agent, the venue or the city, no message leaves, so a request that ends then does not tell its venue, and nothing sends the note later. The "Request withdrawn" screen still says the venue was told. This came in with stack-g.
- **Message limit.** The agent sends a venue at most 6 messages about one request. If all 6 are used, the closing note does not go; the desk is asked instead.
- **Deposit marked paid.** Nothing is closed by itself, by an older rule: the desk calls the venue.
- `plan/03` 8.3 still says the note goes only to a venue that never answered. The brief goes further; `DESIGN.md` says so, the plan was not edited.
- An organiser who taps "withdraw" on an old request, with their own table at the same venue, still sends the note: it is their own tap.

## For Nilay to choose (not built)

- May the one "no longer needed" note go out during a staff pause, or go once the pause is lifted?
- May the closing note go over the limit of 6 messages?

## What is left

- A second review, then landing.
- From the first review (`.review/pxagent-c2.md`): 2, 4, 5, 6, 7 and 8 were not in this brief and were not looked at. It asks for 2 and 8 before any real venue is switched on.

## Line for STATUS.md

> ## 24 Dec 2026: the venue the booking agent asked is always told, once (pxagent2), built, waiting for its check
>
> At the hard stop every made-up venue that has the request is told, a later message no longer hides its yes, the organiser hears the table was let go, and booking a table yourself tells the venue. No database step. Limits and two choices for Nilay: `.handover/pxagent2.md`.
