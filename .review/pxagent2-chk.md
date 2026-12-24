# pxagent2 check: the venue the agent asked is always told, once

Checked: `origin/claude/pxagent2-build-n3aor4` at `0bcb2d56b`, merged with `origin/main` at `1c6f4ed8b`.
Blockers: 0
Majors: 0
Minors: 5
Tests: pass

**Verdict: ready to land.** Findings 1 to 4 of `.review/pxagent-c2.md` are closed for the cases they describe. Fix minors 1 and 2 before any real venue is switched on. Report only; nothing was fixed.

**Clashes with main: none.** Main is already inside the build branch, so the merged code is the build branch's code.

"Seen" means I ran it on a local database through the real routes and worker, with made-up data. "Read" means from the code only.

## What the brief asked

| Question | Answer |
| --- | --- |
| Finding 1: some venues told nothing at the hard stop | Closed. Seen for a venue that asked something, gave an unsure answer, asked for a deposit, offered another time or went quiet: one note each. |
| Finding 2: a second message hides the yes | Closed. Seen with a yes followed by two questions, another time, or an unsure answer. The screen says the desk is checking the yes, and the organiser is told at the hard stop. Minor 4 is a new, narrower case. |
| Finding 3: the words leave out that we let the table go | Closed. The full sentence fits the message limit with the longest venue name (Read). |
| Finding 4: booking a table yourself tells the venue nothing | Closed, except during a staff pause (minor 1). |
| Can a message go out twice? | I found no way. See below. |
| Can anything reach a real place? | No. The send step still refuses any place that is not made up. "Sending" is one row in our own database, and nothing in the code passes those rows on. The change adds no network call. |
| Do switches that are off stay off? | Yes. No setting, environment file or default changed. |
| Database steps | None on this branch, so there is nothing to number or run twice. Main's last is `20261224070400`. |

## Sent once, also after a crash (all Seen)

| Tried | Notes to the venue |
| --- | --- |
| Database connection killed after the note was written, before it was saved | 0, and the request still open. After the next run: 1 |
| Worker died after saving, before the job was marked done; the job ran two more times | 1 |
| Two workers and the organiser's own booking at the same moment as the hard stop, 6 rounds (3 with a withdraw too) | 1 each time |
| Own table booked, then the hard stop | 1 |
| Venue said STOP | 0 |

This holds because the note, the state and the timers are saved together in our own database. A real sender would be outside it, so it needs its own check before it is switched on.

## Minors

**1. minor, new on this branch. A staff pause at the wrong moment means the venue is never told. (Seen)**
- Case: the venue has not answered. Staff pause the agent. The organiser books a table elsewhere. Staff lift the pause before the hard stop.
- Result: no note, ever. On main the same steps send one note at the hard stop.
- Why: `closeWithVenue` (`state-machine.ts:1080`) marks the venue as told even when the note was refused.
- The hand-over says no note follows a pause. It does not say that main did better here.
- Smallest fix: mark the venue as told only when the note really left.

**2. minor. The screen says "The venue was told" when it was not. (Seen)**
- Case A, new here: the agent is paused while a request is open, and the organiser books elsewhere. Main says "The venue has not been told", which is true.
- Case B, on main too: all 6 messages are used, then the organiser withdraws.
- Same cause and same fix as minor 1.

**3. minor, new on this branch. An own booking that still waits for the organiser's OK counts as a table. (Seen)**
- Case: the venue has not answered. The organiser records their own booking outside the plan's limits, so it is only a draft, and never OKs it.
- At the same venue: the venue is told nothing at the hard stop. Main tells it.
- Elsewhere: the first venue is told "no longer needed" at once, though the group has no table yet. Main waits for the hard stop.
- Where: `ownTableHere` (`plan-moved.ts:65`) counts drafts, and `bookingsMakeWay` runs before the limits are checked (`self/routes.ts:273`).
- Smallest fix: leave drafts out of `ownTableHere`, and tell a venue that has not answered only once the booking goes through.

**4. minor, new on this branch. A yes after the note is shown to nobody. (Seen)**
- Case: the organiser books elsewhere, the first venue is told, the organiser cancels that table, and the first venue then says yes.
- Not booking it is right, because we told the venue to let it go. But the screen still says "No answer from the venue yet", and the organiser hears nothing, also at the hard stop. On main this yes booked the table.
- Smallest fix: tell the organiser the venue replied, and to call if they still want the table.

**5. minor, new on this branch. The organiser is not told we let the table go when the plan never moved. (Seen)**
- Case: the plan still wants the table. The venue gives an unsure answer ("I think we can fit you in"), and nobody on the desk acts.
- At the hard stop the venue now hears the table is not needed. The organiser gets no message. The screen says "Call the venue, or walk in."
- The same happens after a question, a deposit request or an offer.
- Smallest fix: add "we let the table go" to that screen and send the notice finding 3 already has.

**Same as main, not counted:** if the organiser records a table at the same venue and then taps undo, a request that was still open stays closed and the venue is not told. The screen says so.

**Still open from the first review:** its findings 2, 4, 5, 6, 7 and 8. This branch does not touch them. That review asks for 2 and 8 before any real venue.

## Tests

On the merge, on fresh copies of a database built from zero (160 migrations):

```
API pxagent-plan-moved:                                              Test Files  1 passed (1)  Tests  51 passed (51)
API pf25-booking-handoffs, pwfix-pause-booking:                      Test Files  2 passed (2)  Tests  57 passed (57)
API pb5-tilly-booking, pt4-venue-guard, venue-guard:                 Test Files  3 passed (3)  Tests  102 passed (102)
API bookings-self, -self-checkin, bookings-told-time:                Test Files  3 passed (3)  Tests  52 passed (52)
API plans-cancel, -handover, -restore:                               Test Files  3 passed (3)  Tests  56 passed (56)
API plans-move, -alone, -happened, -timers:                          Test Files  4 passed (4)  Tests  77 passed (77)
API ps34-booking-trust, ps34-group-flow, pxneworg, approvals-standing: Test Files  4 passed (4)  Tests  41 passed (41)
API plans-lifecycle, -repick-asks, shipped-app:                      Test Files  3 passed (3)  Tests  57 passed (57)
agents, src/booking and pb5-tilly-booking:                           Test Files  4 passed (4)  Tests  1284 passed (1284)
notify, all:                                                         Test Files  17 passed (17)  Tests  290 passed (290)
admin database, queue and rights:                                    Test Files  2 passed (2)  Tests  60 passed (60)
admin database, actions and review-fixes:                            Test Files  2 passed (2)  Tests  62 passed (62)
SQL 003, 012, g4, pb5, pwfix_pause:                                  222 ok, 0 not ok
```

The branch's tests on main's code, to see that they fail there:

```
API pxagent-plan-moved:   Tests  15 failed | 36 passed (51)
agents, state-machine:    Tests  2 failed | 1170 passed (1172)
notify, templates:        Tests  1 failed | 32 passed (33)
```

Type check passes for API, agents, notify and admin. Lint passes for the API bookings folder and the changed API test, the agents booking folder, and notify.

My own throw-away checks for the tables above are not in the branch.

Not run: the full API suite, the other SQL files, and web and phone tests (the branch changes no file of theirs). No screen was checked by eye.
