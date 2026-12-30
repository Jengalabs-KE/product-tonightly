# pxagent3: a stop holds for the venue, and "told" only when it arrived. Short check of the extra repair (round 3)

Reviewed commit: `a4754256b` (branch of `pxagent3-fix2`), against `b0756dd8b` and `origin/main` at `62f5eddc1`. It joins with main without a clash.
Blockers: 0
Majors: 2 (one is the rest of an older one and main has it too; one is new in this form)
Minors: 3 (two new, one older)
Tests: fail (one older test, only between 12:00 and 13:00 Nairobi time; the change is not the cause. All else passes.)
Verdict: may it land: **yes**, with the booking switch off and the rows below added. Majors 1 and 2 must be fixed before any real venue.

Why yes with two majors open: the five majors of round 2 are closed for the cases written there. On no major is this branch worse than main: main does not hold a stop across groups at all. The new major needs two readings of the same words that differ. Its repair is one line, and it was tried.

The checker did not write the code. Made-up data and a pretend reader only, on a local throw-away database built from all 170 migrations. Nothing was sent.
"Seen" means run through the real routes and worker, or through the reply reader. "Read" means from the code only.

## 1. Is each finding of round 2 closed by its own trigger?

| Finding | Closed? |
| --- | --- |
| Major 1, a stop that is still being read | Yes (Seen). The reply is stored first, and all other groups wait. A side effect is major 2 below |
| Major 2, a stop beside another answer | **In large part** (Seen). See major 1 below |
| Major 3, no reading host allowed | Yes (Seen). The words stay unread, nothing goes back, the desk is asked |
| Major 4, the first reply after a check-in | Yes (Seen). It is stored, a stop is obeyed, and nothing is sent back. Also with the reader down first |
| Major 5, "told" without word that it arrived | Yes (Seen). "We wrote" first, "told" only after delivered or read, also after the desk took over |
| Minor 1, a waiting note and a plan called off | Yes (Seen). One note after the lift, also when the request was still open |
| Minor 2, a message that failed for a moment, then a stop | Yes (Seen) |
| Minor 3, held back after 9:00 | Yes (Seen). One Activity row, and the line of a pause |
| Minor 4, "we let the table go" | Yes (Seen) |
| Minor 5, one number in several forms | Yes (Seen), both ways round. Other numbers do not match |

## 2. Majors

**1. major. Some stops beside another answer are still taken for that answer. (Seen)**
- Where: `services/agents/src/booking/reply.ts:37` (`MAY_STOP`) and `:194`.
- Trigger, first part: the venue refuses and asks for no more messages in words that are not on the list. I wrote 28 such replies, English and Swahili, some of them hard on purpose. Before the change all 28 were read as the other answer. Now 11 still are.
- Trigger, second part: a reply of two lines. The cleaner takes out the line with the stop, and the other line has a harmless word of the list. The reader then never sees the stop. The hand-over says that such words count as a stop "in whole or in part"; here they do not.
- Result: another group's message goes to that venue.
- Main too: yes. This change makes it smaller. The hand-over names the first part as its known limit 4, but not the second.
- Smallest fix: also count it as a stop when a line that the cleaner took out may ask to stop. For the list: add the common missing words, or better, let the fixed rules read a refusal only when nothing else is written beside it.
- Tried: the second part, and one missing word. Both are then obeyed. The full list was not tried.

**2. major by the brief's measure, new in this form. A stop that was read can be written over by a second reading. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/venue-word.ts:70` (`keepReading`).
- Trigger: two jobs read the same reply, and the reader gives two different answers. The later one is kept. If the first was "stop", the stop is gone for all other groups, also after it was obeyed.
- Result: in my run the venue then got a nudge, a note and a new request.
- Why new: a fresh reply can now be seen by other groups while it is read, so two jobs can read it. For a reply kept during a pause it was already so at `b0756dd8b` (Seen).
- How likely: low. It needs an overlap of seconds and a reader that disagrees with itself. The stand-in reader never does.
- Main too: no. Main has no shared reading; it does not hold the stop for other groups at all.
- Smallest fix: never replace a stored "stop" (one condition in the update).
- Tried: yes. The stop stays in all four cases, and nothing goes. The whole test set was not run with it.

## 3. Minors

1. **minor, new, on the safe side. A plain yes can shut the venue for every group. (Seen)** `reply.ts:194`. The venue says yes, and says that it wants a message and no call. The cleaner takes that line out, so it counts as a stop: the request ends, and other groups are refused. At `b0756dd8b` the venue was asked for YES or NO. The hand-over's known limit 3 is near, but it names only words that ask for no message. Fix: when such a line speaks only of calls, keep it unread for the desk. Not tried. Main too: no.
2. **minor, new. A new request is refused while another group's reply is being read. (Seen)** `jobs.ts` (`storeReply`), `store.ts` (`demoFacts`). It takes seconds. The person reads "Tilly can't message this venue for now". The draft stays, and the same tap works a moment later. Fix: words that say to try again in a minute. Not tried. Main too: no.
3. **minor, older (`pxagent3-fix1`), a test only. One test fails for one hour each day. (Seen)** `apps/api/test/integration/pxagent3-stop-and-unread.test.ts:308`, "the plan is called off while the words wait". The test moves the clock to 12:00 Nairobi. Between 12:00 and 13:00 there is nothing to move, so the request is still open and the plan cannot be called off. It fails in the same way on the code before this change. With the clock moved one hour back it passes: 39 of 39. Fix: withdraw the request in the test first, or set its timers by hand. Not in main yet; it comes with this branch.

## 4. Did the change break or open anything else?

| Tried (all Seen) | Result |
| --- | --- |
| One question of the venue delivered three times, four workers, then a withdraw, the plan called off, the lift, and the note's timer three times: 6 rounds | 1 reply stored, 1 answer, 1 note each round, no error |
| A note that waits in a request with no answer yet, then the plan is called off, then the lift | 1 note, then "told" |
| Harmless words after a check-in, reader down, then back | Read later, nothing sent, the booking stays completed |
| A withdraw with a venue that said nothing | 1 note, as before |

No message went twice. No false "told" was found.

## 5. Tests

New and changed tests on the old code (the join of `b0756dd8b` and main), so they are red first:

```
agents stop-words, venue-told, state-machine, venue-replies-300:  Test Files  4 failed (4)   Tests  180 failed | 1439 passed (1619)
API pxagent3-stop-and-unread:                                     Test Files  1 failed (1)   Tests  21 failed | 18 passed (39)
API pxagent3-venue-told, pxagent-plan-moved, pb5-tilly-booking:   Test Files  3 failed (3)   Tests  20 failed | 86 passed (106)
```

One of the 21 is the test of minor 3. It is red on both sides.

On the change, each API part on its own fresh database:

```
agents, all:                                 Test Files  63 passed (63)   Tests  3310 passed (3310)
notify, all:                                 Test Files  18 passed (18)   Tests  292 passed (292)
API pxagent3-stop-and-unread:                Test Files  1 failed (1)     Tests  1 failed | 38 passed (39)
the same, clock moved one hour back:         Test Files  1 passed (1)     Tests  39 passed (39)
API pxagent3-venue-told, pb5-tilly-booking:  Test Files  2 passed (2)     Tests  53 passed (53)
API pxagent-plan-moved:                      Test Files  1 passed (1)     Tests  53 passed (53)
API, other booking and plan tests, part 1:   Test Files  35 passed (35)   Tests  607 passed | 4 expected fail (611)
API, other booking and plan tests, part 2:   Test Files  35 passed (35)   Tests  683 passed | 2 expected fail (685)
API, other booking and plan tests, part 3:   Test Files  35 passed (35)   Tests  415 passed | 2 expected fail (417)
API, other booking and plan tests, part 4:   Test Files  34 passed (34)   Tests  504 passed | 1 expected fail (505)
made-up venues (tests/fake-venues):          Test Files  1 passed (1)     Tests  58 passed (58)
```

These are the 143 API files of the hand-over, and the totals agree with it, but for the test of minor 3.

Types: clean for `services/agents` and `apps/api`.
Older tests: none weaker (Read). Where one changed, its rule changed, and it now asks for one step more. The test named in round 2's major 3 no longer goes on to a confirmed table, because that path is closed by the new rule.
My own tests and repairs are not on any branch.

## Not checked

- SQL, admin, web and phone tests, lint, the types of notify, and the API files that name neither a booking nor a plan.
- The join with `booking-words-majors`, which the hand-over tried.
- A real host: neither how it reads the words nor how often it disagrees with itself.
- The screens by eye.
- Minors 6 and 7 of round 2. They stay as rows on the branch.

## Rows for docs/OPEN-ITEMS.md

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 3 (30 December 2026), major 1 | `.review/pxagent3-r3.md`; services/agents/src/booking/reply.ts (`MAY_STOP`, `readReply`) | Some stops beside a refusal are still read as the refusal: words that are not on the list, and a line that the cleaner takes out while another line has a harmless word of the list. Let the fixed rules read a refusal only when nothing stands beside it, and count a taken-out line that may ask to stop. Main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 3 (30 December 2026), major 2 | `.review/pxagent3-r3.md`; apps/api/src/modules/bookings/agent/venue-word.ts (`keepReading`) | Two jobs may read one reply, and the later reading replaces the first, also when the first was a stop. Never replace a stored stop: one condition, tried. **Must be fixed before any real venue.** | major |
| pxagent3 round 3 (30 December 2026), minor 1 | `.review/pxagent3-r3.md`; services/agents/src/booking/reply.ts (`readReply`) | A yes that asks for a message and no call can count as a stop, and the venue is shut for every group. Keep such words unread for the desk. | minor; before any real venue |
| pxagent3 round 3 (30 December 2026), minor 2 | `.review/pxagent3-r3.md`; apps/api/src/modules/bookings/agent/store.ts (`demoFacts`); routes.ts (`refusalMessage`) | A new request is refused for the seconds in which another group's reply is read. Say "try again in a minute". | minor; before any real venue |
| pxagent3 round 3 (30 December 2026), minor 3 | `.review/pxagent3-r3.md`; apps/api/test/integration/pxagent3-stop-and-unread.test.ts ("the plan is called off while the words wait") | The test fails between 12:00 and 13:00 Nairobi time. Withdraw the request first, or set its timers by hand. | minor |
