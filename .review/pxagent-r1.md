# pxagent review, round 1

Round: 1
Findings: 8
Blockers: 0
Majors: 1
Minors: 7
Tests: pass

(One file, the cost-map check, fails on this branch. It fails the same way on main without it. See Tests.)

Reviewed: `claude/pxagent-build-tasks-1nhv7r` at `e257a1ebc`, on a local merge with `origin/main` (not pushed). Main moved during the review, so I merged at `2b0cc6331` and again at `c12aff4cd`. Both merges had no conflict. Report only; nothing was fixed. Treated as high-risk, because it touches bookings and who may read a booking's log.

In short: the main promise holds. A venue's late yes no longer books a table the plan moved away from, also when the two happen at once. One gap is left: after a real "open the vote again", a yes that was kept has nothing that ever ends it, so the venue can hold a table and hear nothing.

"Seen" means I ran it on a local database through the real routes, worker and desk functions, with made-up data. "Read" means from the code only.

## Major

**1. major. After a re-vote, a kept yes never ends, and the venue is never told. (Seen)**
- Where: `apps/api/src/modules/plans/close.ts:162` (re-open) and `:101` (call off) stop every timer of the plan's bookings, the hard stop too. `private.pf25_arm_hard_stop` (`20261223110000`, line 144) does not put it back, because the booking's own copy still lists it.
- Case: a group-loop plan (the kind the "New plan" screen on the phone makes). The venue does not answer, the organiser opens the vote again, the venue says yes, the group picks another place.
- Result: the yes is kept, as it should be. But no timer is left on the request. The hand-over says the venue hears something at the hard stop at the latest. That does not happen here. The request stays open after the table time, and the venue holds a table until the organiser taps withdraw or the desk closes it.
- Also seen, same cause:
  - The group picks the same place again: the organiser keeps reading "Our desk is checking the venue's yes", with no end.
  - The desk takes the booking over after the re-vote: still no hard stop, so a booking the desk forgets never ends.
  - The plan is called off after the kept yes: the cancel answers 200 with nothing to send, the request stays open, and the venue gets no note. The hand-over's table says it does. That is true only if the venue writes again after the cancel.
- Why the branch's tests miss it: they use the older kind of plan, where opening the vote again does not stop these timers.
- The timers were stopped this way before this branch. It counts here because keeping the yes now depends on that hard stop.
- Smallest fix: keep a booking's `hard_stop` timer in the re-open. When a plan is called off, close the agent's open requests (`bookingsLeftBehind` already does this, with the note to the venue). Test both on a group-loop plan.

## Minors

**2. minor. A confirmed table can be left with nobody who can cancel it. (Seen)**
- Where: `apps/api/src/modules/plans/handover.ts:61-79`.
- Case: a table is confirmed, and the organiser leaves. The only friend left has blocked them, or was blocked by them.
- Result: the plan is called off, as the hand-over says. The table stays confirmed at the venue. The friend is told the plan is off, but the booking screen still says "Booked". Nobody can cancel, because the plan has no organiser, and the venue is not told. On main the friend took the plan and the table over.
- It is minor because everyone left has to be blocked or suspended. Fix it before real venues are switched on.
- Smallest fix: in this case put a confirmed table in the desk queue, and say on the screen that the plan is off.

**3. minor. A kept yes can run out without a word to the organiser. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:72-75`.
- Case: an older plan, where the hard stop does run. The yes was kept, the group picked the same place again, and nobody on the desk acted.
- Result: the request expires. The venue is told the table is no longer needed, though the group wants it. The screen says "Too close to the time to keep asking". The organiser gets no notice. The words for this exist (`desk_expired_yes`), but are used only once a desk person has taken the booking.
- Smallest fix: use that notice for a kept yes too.

**4. minor. An old draft can still book the wrong day. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/store.ts:186` lets a draft through when the reason is "changed".
- Case: an older plan. A draft is made, the vote is opened again, and the plan is locked on another place, 7 days later. The old draft is then sent, and the venue says yes.
- Result: the plan is `booked` with a table a week too early, at the old place. The screen shows the draft's time but not its day.
- It is minor because group-loop plans refuse a re-vote or a move while a draft waits, and the phone app makes a new draft at every send.
- Smallest fix: drop that exception. The draft already keeps what the plan said when it was made.

**5. minor. "Withdraw it first" cannot be done for an older failed request. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/routes.ts:177`, and the send check in `store.ts`.
- Case: a request failed, the organiser made a new draft, then the desk took the failed one.
- Result: sending is refused with "Withdraw it first, or wait for their answer". Both booking screens show only the newest request, so the organiser cannot reach the old one. Waiting still works: the desk or the hard stop ends it.
- Smallest fix: show the request the desk holds, or say only "wait for their answer".

**6. minor. The organiser is told we asked when we have not. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/plan-moved.ts:67`.
- Case: the request waits for 9am and the plan moves.
- Result: until 9am the screen says "We asked [the venue] for a table". Nothing was sent. At 9am it is corrected.
- Smallest fix: another line while nothing has gone out.

**7. minor. The desk cannot finish an accepted other time. (Seen)**
- Where: `20261223140000`, line 94, with `plan-moved.ts:56`.
- Case: the organiser took the venue's other time, the plan moved before the venue got the answer, and then moved back.
- Result: the screen says the desk is checking the yes. The desk cannot confirm that time and is sent to "Ask the organiser", but the organiser has no way to answer. Only withdraw or the hard stop ends it. Rare.
- Smallest fix: let the desk confirm the time the organiser already accepted.

**8. minor. A retry of a release note would be held back too. (Read)**
- Where: `plan-moved.ts`, `asksForTable`, the `send_retry` case.
- Case: a note that lets a table go fails for a moment and is due again, after the plan moved. The check stops every retry, not only those that ask for a table.
- It cannot happen today, because demo sends never fail for a moment. It would with real venues.
- Smallest fix: hold back a retry only when its message asks for or accepts a table.

## What held

| Tried | Result |
| --- | --- |
| Late yes after a re-vote, another place, day or time, or a cancel | Nothing booked, on both kinds of plan |
| Yes at the same moment as: leave, withdraw, desk take-over, a move (4 rounds each) | Table and plan always agreed. No error, no deadlock |
| Same place and time picked again, then a new yes | Booked |
| No, and STOP, on a moved plan | Still count |
| The branch's 21 booking tests on main's code | 18 fail, 3 pass, so they test the change |
| Rights on the new rule function | Service role only. Signed-in and signed-out users may not run it |
| The desk's question | Not in new log rows. Old rows are hidden from friends; the organiser still sees them |
| The new `admin_booking_resolve` against the old one, line by line | Only the changes the hand-over names |
| Migration order | All 134 files build a clean database, with main's new `20261223130000` before this one. Applied twice without an error |

## Landing

- **Migration number:** `20261223140000` is unique on every pushed branch. Other branches hold `20261223120000` and `20261223130000`. If one of those lands after this, it must be renumbered.
- **Deploy order:** migration, then API and notify, as the hand-over says.
- **`STATUS.md`:** not changed by the branch. Its hand-over has the entry to add.

## Tests

On the merge with `2b0cc6331`:

```
API, bookings (pxagent, pf25, pb5, ps34):          Test Files  6 passed (6)    Tests  97 passed (97)
API, hand-over, cancel, privacy, timers, others:   Test Files  9 passed (9)    Tests  162 passed (162)
API, move, fork, lifecycle, repick, worker, others: Test Files  11 passed (11)  Tests  175 passed (175)
admin, database:                                   Test Files  8 passed (8)    Tests  152 passed (152)
admin, unit and screens:                           Test Files  13 passed (13)  Tests  106 passed (106)
contracts:                                         Test Files  25 passed (25)  Tests  346 passed (346)
SQL tests, 32 files:                               Files=32, Tests=3100        Result: PASS
agents:                                            Test Files  1 failed | 46 passed (47)  Tests  4 failed | 2190 passed (2194)
notify:                                            Test Files  1 failed | 14 passed (15)  Tests  1 failed | 269 passed (270)
```

The failures in agents and notify are the same file, `services/agents/test/cost-map.test.ts` (notify runs it too). It says `apps/api/src/lib/limits.ts` makes outbound calls and is not in the cost map. This branch does not touch that file. On main alone the same 4 checks fail (4 failed, 50 passed). Main needs its own small fix.

Again on the merge with `c12aff4cd`, on databases built from zero:

```
API, bookings (pxagent, pf25, pb5, ps34-booking-trust): Test Files  4 passed (4)  Tests  79 passed (79)
API, hand-over, self booking, cancel, bill split, privacy: Test Files  5 passed (5)  Tests  84 passed (84)
```

Type check passes for API, agents, notify and admin (API on both merges). Lint passes on the changed files. I also ran 15 throw-away checks of my own; they are not in the branch.

Not run: the full API suite, the other SQL files, web and phone tests (no file of theirs changed), and no screen was checked by eye.

Verdict: not ready to land. Fix finding 1 with a test on a group-loop plan, then a short second round on that fix. The minors can follow; 2 and 8 before any real venue is switched on.
