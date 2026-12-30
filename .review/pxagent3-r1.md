# pxagent3: the venue is told, or nobody says it was. Check, round 1 of 2

Reviewed commit: `b172cf8df` (branch `pxagent3-build-8g36y3`), against `origin/main` at `08a821019`. It sits straight on main, so there is no clash.
Blockers: 0
Majors: 3
Minors: 7
Tests: pass
Verdict: may it land: **no**. Three small repairs first. All three were tried and work.

The checker did not write the code. Made-up data and the stand-in sender only, on a local throw-away database built from all 169 migrations. The booking switch stayed off. Nothing was sent.
"Seen" means run through the real routes and worker, or through the booking machine with a pretend host. "Read" means from the code only.

## In short

The main promise holds. For every way a request ends that I tried, the venue got one note, or the booking's own words said that it was not told. No way was found to send a note twice, also with several workers at once.

What does not hold: a late note can reach a venue that said stop, in two ways. And one screen can still say "We told them" when the note came back as failed.

## The three questions

**1. Is the venue told once, or does everything say that it was not?** Yes for the booking's own words. No for one screen line (major 3).

| Tried (all Seen) | Notes to the venue | What the booking says |
| --- | --- | --- |
| Ends while the agent runs, ten ways | 1 | Told |
| Paused (the agent, everything, one venue, one city), then lifted | 0, then 1 | Not told yet, then told |
| Paused, never lifted | 0 | Not told |
| No message left | 0 | Not told |
| Host fails for a moment, then works | 1 | Not told yet, then told |
| Host fails three times, the next end is paused, then lifted | 1 | Not told, not told yet, told |
| Host refuses, then a second end | 0, then 1 | Not told, then told |
| Host took it and it came back as failed | It is not sent again | Not told. The plan's line says "We told them" (major 3) |
| First answer unclear, then delivered | No second try | Told |
| Account erased while the note waits, then lifted | 1 | - |

**2. Can a late lift send something it should not?** Yes, to a venue that said stop (majors 1 and 2). Smaller cases: a table asked for through the desk (minor 1), and the quiet hours (minor 3). Dropped as it should be: a new request at that venue, the person's own table there, a stop in the same request in plain words, and a table whose time has passed.

**3. Two workers at once.** One note each time.

| Tried (all Seen) | Rounds | Notes |
| --- | --- | --- |
| Two workers, the same timer run twice more, and a read of the screen | 6 | 1 each |
| The note's timer twice, the hard stop and the person's tap together | 6 | 1 each |
| A timer run twice during the pause, so two clocks wait | 1 | 1 |

The note, the state and the timers are saved together in our own database. A real host is outside it and needs its own check.

## Majors

**1. major. A late note goes to a venue that said stop in another group's request. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/store.ts:137` (`demoFacts`). The last check before each send always gets "has not said stop".
- Trigger: a note waits for the lift. The venue says stop to another group. The pause is lifted.
- Result: one message after the stop. A stop is kept on one booking only.
- Main too: partly. Main sends it when nothing is paused. After a pause main sends nothing, so the late note is new.
- Smallest fix: in `demoFacts`, set `optedOut` when any booking at this place has the stop on record. One query, no database step.
- Tried: yes. No note goes, paused or not, and the booking says "not told".

**2. major, new with this change. A stop in other words, sent during the pause, is not read before the late note goes. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:194` (`keepWhilePaused`) and `jobs.ts:102` (`fireNote`).
- Trigger: during a pause only the fixed words for stop are obeyed. Other words are kept to be read after the lift. If the request had ended, or had no answer yet, they are never read. If it was still open, they are read, but the note may go first.
- Result: one message after the stop. With nothing paused, the same words are read and obeyed.
- Main too: the reply is unread there as well, but no note follows it.
- Smallest fix: keep the wait for a request that is over too (take the condition at line 194 out). In `fireNote`, wait while a kept reply is still unread (`replyWaits`).
- Tried: yes, for a request that had ended and one with no answer yet. The stop is obeyed and no note goes. The pause, plan-moved and pxagent3 tests stay green (107 of 107).

**3. major. "We told them you don't need the table" stays on the screen after the note came back as failed. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/plan-moved.ts:93-94` (`movedLine`).
- Trigger: the venue never answered, the person takes a table elsewhere, and the host reports the note as failed.
- Result: a false "told" on the main line of the screen. The booking's own words, which are right, are hidden by it.
- Main too: yes. The builder saw it and left it as a minor row, because the stand-in sender never fails. This brief asks for a failing host and calls a false "told" a major, so it counts here.
- Smallest fix: leave out messages with status `failed` in that query. One condition.
- Tried: yes. The line is gone, and 51 of 51 plan-moved tests stay green.

## Minors

1. **minor, new. The desk is asked for a table at the same venue again, and the late note still says it is not needed. (Seen)** `jobs.ts:84` (`tableWantedAgain`) looks at the person's own tables and at agent requests, not at open desk requests. Fix: look at open rows of `booking_desk_requests` for the plan, place and night too. Not tried. Main sends nothing after a pause.
2. **minor, new. The desk takes a booking over while its note waits: the lift no longer sends it. (Seen)** Taking over stops the note's timer (`pf25_hold`). The note goes at the hard stop, 2 hours before the table, once. Until then the booking says "not told". The hand-over says the note also waits with the desk; that holds only when the desk had it first. Fix without a database step: when the hard stop is the only timer left and a note is owed, tell the desk. Not tried. Main never tells the venue here.
3. **minor, a choice for the owner. A late note can go in the quiet hours. (Seen)** Four cases: the table is before 9am or late the same night; the hard stop comes before 9am; the person taps withdraw at night; a quick retry runs hours late. Notes at the end of a request were never held to the quiet hours, so this is the old rule. A cancel keeps its own rule. Fix, if wanted: use the same hours check in the first and last case, and say "not told". Not tried. Main too for a note that is not late.
4. **minor. During a pause the plan's line does not say that the venue was not told. (Seen)** After another table is taken with no answer from the first venue, the screen says to withdraw the request if the table is not needed. The hand-over's table says the app shows "not told yet". `plan-moved.ts:95`. Fix: add the "not told yet" line there. Not tried. Main too.
5. **minor, new. A note given up after "We tell them as soon as we can" reaches the person only if they open the booking. (Seen)** `state-machine.ts:1794` (`onNoteTimer`) writes a log row, not an Activity row. The hand-over names it. Fix: one Activity row, or ask the desk. Not tried.
6. **minor. The person books their own table at the same venue, then withdraws the old request: the venue hears the table is not needed. (Seen)** The other paths check for their own table; this tap does not (`routes.ts`, `withdrawTillyBooking`). Fix: pass `tellVenue: false` when `ownTableHere` is true. Not tried. Main too, the same.
7. **minor, tests. No test holds the rule that a note that came back as failed is not sent again at the hard stop. (Seen)** The code is right. With the rule taken out (`bounced` in `onStatus`), all 1539 booking tests stay green, and the venue would get a second note. Fix: one test from "no answer yet": another table taken, the note fails, then the hard stop. Tried: green on this code, red without the rule.

Seen too, not counted: when the note comes back as failed after the desk took over, the record stays "sent". No words the person sees come from it then.

## Tests

New tests on main's code (the two missing names added as stand-ins): red, as they should be.

```
agents venue-told + state-machine:      Tests  269 failed | 1202 passed (1471)
   of these, venue-told alone:          269 failed, 3 passed (272)
API pxagent3-venue-told:                35 failed, 2 passed (37)
```

The five that pass there describe what main already did right: no message left on a cancel (twice), the tap is used up, the person told the venue, old bookings read as before.

On the change:

```
agents, all:                                                 Test Files  62 passed (62)  Tests  3191 passed (3191)
made-up venues (tests/fake-venues):                          Test Files  1 passed (1)    Tests  58 passed (58)
API pxagent3-venue-told (alone):                             Test Files  1 passed (1)    Tests  37 passed (37)
API pxagent3, pxagent-plan-moved, bookings-self, -checkin:   Test Files  4 passed (4)    Tests  133 passed (133)
API pwfix-pause-booking, pb5, venue-guard (two), pxneworg:   Test Files  5 passed (5)    Tests  132 passed (132)
API pf25, plans-cancel, -handover, -restore, ps34-trust:     Test Files  5 passed (5)    Tests  100 passed (100)
```

Type check: clean for agents and the API. Older tests: none weaker. One case was added to `state-machine.test.ts`; no older line changed.

Taken out one at a time, these made a booking test red: the wait for a pause, the wait for 9am, the hours of a cancel, the table wanted again, the person told the venue, the table's time. These did not: the failed note (minor 7), and four places that drop a waiting note (a stop, a table confirmed, a withdraw or a hard stop with their own table there). Other checks also cover the stop; the other three were not followed further.

No switch, no database step, no new package, no network call in the change. My own trial tests and fixes were taken out again.

## Not checked

- The full API suite, SQL, admin, web and phone tests, and lint. None of their files changed.
- The screens by eye.
- A real host. The pretend host's failures were put in by hand.
- Holds: the API does not make them yet. Read only.
- A pause set in the same instant as a send.
- Bookings that ended before this change. They keep their old words, as the hand-over says.

## Rows for docs/OPEN-ITEMS.md

Majors 1 to 3 should be repaired before this lands. Take the row "pxagent3, 30 December 2026, left from pxagent2-chk minor 2" out when major 3 is repaired. If one of them is left, use its row.

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 1, major 1 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/store.ts (`demoFacts`) | A venue's stop counts for one booking only, so a message of another group can still go to it. Read the stop for the place before every send. **Must be fixed before any real venue.** | major |
| pxagent3 round 1, major 2 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/jobs.ts (`keepWhilePaused`, `fireNote`) | A stop in other words, sent during a staff pause, is not read before the late note goes. Read kept replies first. **Must be fixed before any real venue.** | major |
| pxagent3 round 1, major 3 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/plan-moved.ts (`movedLine`) | "We told them" stays when the note came back as failed. Leave out failed messages. **Must be fixed before any real venue.** | major |
| pxagent3 round 1, minor 1 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/jobs.ts (`tableWantedAgain`) | A late "not needed" note goes though the desk was asked for a table at that venue again. Count open desk requests too. | minor; before any real venue |
| pxagent3 round 1, minor 2 | `.review/pxagent3-r1.md`; `private.pf25_hold` | When the desk takes over a booking whose note waits, the note goes only 2 hours before the table. Tell the desk that it is owed. | minor; before any real venue |
| pxagent3 round 1, minor 3 | `.review/pxagent3-r1.md`; services/agents/src/booking/state-machine.ts (`onNoteTimer`, `closeWithVenue`) | A "not needed" note may go in the quiet hours, also when it is late. The owner chooses: send it, or wait and say the venue was not told. | minor; waits for the owner |
| pxagent3 round 1, minor 4 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/plan-moved.ts (`movedLine`) | During a pause the line on a plan that moved does not say that the venue was not told yet. | minor |
| pxagent3 round 1, minor 5 | `.review/pxagent3-r1.md`; services/agents/src/booking/state-machine.ts (`onNoteTimer`) | The person gets no Activity row when a promised note is given up. | minor; before any real venue |
| pxagent3 round 1, minor 6 | `.review/pxagent3-r1.md`; apps/api/src/modules/bookings/agent/routes.ts (`withdrawTillyBooking`) | Withdrawing an old request tells the venue the table is not needed, though the person has their own table there. On main too. | minor; before any real venue |
| pxagent3 round 1, minor 7 | `.review/pxagent3-r1.md`; services/agents/src/booking/venue-told.test.ts | No test holds that a failed note is not sent again at the hard stop. | minor |
