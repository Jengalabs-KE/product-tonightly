# pxagent3: the venue is told, or nobody says it was

Status: finished
Kind: build. Model and effort: the ones the brief set (its name is left out of the repository); effort medium by the brief, the session cannot read its own setting.
Branch: the one assigned to this session (its name does not follow decision 146: please rename it when you land it).
Base: `origin/main` at `08a821019`. Answers: `.review/pxagent2-chk.md`, minors 1 and 2. Both were still open on that code: the new tests are red there.

## In short

A booking says "The venue was told" only when the note was sent. If staff have paused the agent when a request ends, the note waits and goes once after the pause is lifted. If it can not go, the server records that and the booking says "The venue has not been told". The booking switch stays off; only made-up venues and the stand-in sender were used. No database step, no new package, no switch.

## The table

The note is the message that says the table is not needed: a closing note, an offer released or declined, or a cancel.

| What stands in the way | Is the venue told? | What the server records | What the app gets |
| --- | --- | --- | --- |
| Nothing | At once, once | The message, one "done" action, note `sent` | "The venue was told you no longer need the table." |
| Paused, never lifted | No. Given up at the table's time | One refusal (`agent_paused`), note `waiting`; then `too_late`, note `not_sent` | "The venue has not been told yet. We tell them as soon as we can. Call them if they expect you."; then "The venue has not been told. Call them if they expect you." |
| Paused, lifted later | Once, up to 5 minutes after the lift | The same message key, so it counts as one of the six | The "not yet" words, then "was told" |
| No message left | No | Refusal `message_budget`, note `not_sent`, the desk is asked | "The venue has not been told. ..." |
| The send failed once | Once, 10 seconds later | Note `waiting`, then `sent` | The "not yet" words, then "was told" |
| The send failed for hours | No. Three retries as before; a later end of the same booking tries once more | Note `not_sent` | "The venue has not been told. ..." |
| It left and came back as failed | No, and it is not sent again | Note `not_sent` | "The venue has not been told. ..." |

It holds for every way a request ends: cancelled by the person (withdraw, no to another time, cancel a table), plan changed, plan called off, too old, account gone, another table taken, an offer that lapses. The machine test runs each from every state it can end in. The api test runs them through the real routes and worker for the rows it can make: running, paused, lifted, no message left.

"Still matters": the note is dropped when the plan has, or asks for, a table at that venue that night again, when the venue said STOP, or when the table's time has passed.

**Unchanged:** the quiet hours, the venue's STOP, the six messages. A closing note was never held to the quiet hours. My choice: one that is already late waits for 9am if 9am comes before the table. A late cancel keeps its own rule: 9am to 9pm, and not inside 2 hours of the table.

## Where

- `services/agents/src/booking`: `state-machine.ts` (`closingNote`, `venueTold`, timer `closing_note`, row T84), `status.ts`, `DESIGN.md`.
- `apps/api/src/modules/bookings/agent`: `jobs.ts` (the waiting note, also while the desk has the booking), `store.ts`.

## Changed words, for the owner

All come from the server; the phone needs no new word.

| When | Before | Now |
| --- | --- | --- |
| Withdrawn, the note waits | The venue was told you no longer need the table. | The venue has not been told yet. We tell them as soon as we can. Call them if they expect you. |
| Withdrawn, the note can not go | The venue was told you no longer need the table. | The venue has not been told. Call them if they expect you. (existing words) |
| Table cancelled, the note waits | The venue has not been told yet. Call them. | The "not told yet" line above |
| Declined, expired or no answer, venue not told | Nothing about the venue | One of the two lines above is added at the end |

A withdrawn booking says "Call them" but has no call button. It was so before; a button would be the phone's piece.

## Tests run

Local database built from all 169 migrations, made-up data.

New tests on the old code (red first):

```
agents, venue-told:            Tests  269 failed | 3 passed (272)
API, pxagent3-venue-told:      Tests  35 failed | 2 passed (37)
```

The two names the old machine lacks were added as stand-ins for that run. The rows where the agent runs are red there only because the old code keeps no record of the note; the others are red on the words or the missing note.

The 5 that pass on the old code are guards for what already worked: a cancelled table with all messages used (one in each file), a person who says they told the venue, a booking written before this change, and the cancel tap that is used up.

Taken out one at a time, each of these made a test red: the check for a table wanted again, the retry on a plan that moved, the desk's timer, the desk's failed status.

After the change:

```
agents, all:                                                    Test Files  62 passed (62)  Tests  3191 passed (3191)
made-up venues (tests/fake-venues):                             Test Files  1 passed (1)    Tests  58 passed (58)
API pxagent3-venue-told, bookings-self:                         Test Files  2 passed (2)    Tests  62 passed (62)
API pxagent-plan-moved, plans-cancel, plans-handover:           Test Files  3 passed (3)    Tests  95 passed (95)
API pwfix-pause-booking, pb5-tilly-booking, venue-guard, pxneworg: Test Files  4 passed (4) Tests  120 passed (120)
API pf25-booking-handoffs, ps34-booking-trust, bookings-self-checkin, bookings-told-time, plans-restore: Test Files  5 passed (5)  Tests  83 passed (83)
API bookings-self, plans-lifecycle:                             Test Files  2 passed (2)    Tests  50 passed (50)
```

One red run, cause shown: `bookings-self` had 1 failure ("This account has been deleted") when four runs went side by side. They shared one counter file for made-up phone numbers, so a number was used twice. With its own counter (`TEST_DB_NAME`) the same code passed 62 of 62.

Type check and lint are clean for agents and the API's booking files. Not run: the full API suite, SQL, admin, web and phone tests (no file of theirs changed). No screen was checked by eye. No test runs any more.

## Done when

| Line | Met |
| --- | --- |
| One table by a test | Yes: `venue-told.test.ts` and `pxagent3-venue-told.test.ts` |
| Minor 1 closed | Yes. Row taken out of `docs/OPEN-ITEMS.md` |
| Minor 2 closed | Yes, for the booking's own words. One narrow rest is left as a row (below) |
| One rule: told only when sent; sent after the lift if it matters; else said | Yes |
| Quiet hours, STOP, number of messages as they are | Yes, with the choice named above |
| Switch off, pretend host only | Yes |
| Each new test red without its change; older tests none weaker | Yes, but for the 5 guards named under "Tests run". One case was added to `state-machine.test.ts` for row T84; no older line changed |
| Counts, changed words, pushed | Yes |

## Known limits and what is left

- **Left as a row:** `plan-moved.ts` belongs to another piece. Its line "We told them you don’t need the table" reads that a note was written, not whether it came back as failed. The stand-in sender never fails, so it can not show today.
- A booking that ended before this change keeps its old words. All are made-up venues.
- The person gets no message in Activity when a note is given up; the booking screen says it. A new notice would need the notify words, another piece's file.
- Up to 5 minutes pass between the lift and the note.
- Minors 3, 4 and 5 of the same check were not in this brief.

## Line for STATUS.md

> ## 30 Dec 2026: the venue is told, or nobody says it was (pxagent3), built, waiting for its check
>
> A note stopped by a staff pause goes once after the lift. A booking says the venue was told only when the note was sent. No database step. `.handover/pxagent3.md`.
