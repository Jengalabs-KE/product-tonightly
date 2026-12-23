# pxagent: the booking agent and a plan that moved

Status: finished

Kind: build-plus. Model: the one the brief set. Effort: medium.
Branch: `claude/pxagent-build-tasks-1nhv7r` (assigned to this session). Please land it under a `cloud/tonightly-<task>` name (decision 146).

## In short

A venue's late yes no longer books a table the plan has moved away from. The desk and the booking agent now ask one rule, in the database. Demo venues only; no switch was changed.

## What changed

**One rule.** `private.pf25_plan_moved(booking)` says why a plan no longer wants a table: called off or over, already booked, voting again, or another place, day or time. The desk's resolve uses it. The agent asks it in `runAgentEvent`, in the same transaction as the confirm, with the plan row locked. A second check stops any path that would still confirm.

**What happens when the plan has moved:**

| Case | Result |
| --- | --- |
| Venue says yes, offers another time or asks something | Nothing is booked. The answer goes to the desk queue. The organiser is told and sees it on the booking. |
| Venue says no, or STOP | Counts as before. |
| Plan called off or over | The request closes. The venue gets the "no longer needed" note if it had the request. |
| Request still waiting for 9am | Not sent. The organiser is told. |
| Reminder, answer or acceptance due | Not sent. |
| Organiser taps "keep waiting" or "take the other time" | Refused in plain words. |
| Group picks the same place and time again | The next yes books it. The desk can confirm a yes that came in between. |

**The rest:**
- An open desk page asks for a reload when the name on the table changed, also after "I've told them".
- A failure reported after sending: the request goes under the new organiser's name, and they are not told the venue has the old one.
- A venue that never got the request gets no closing note, at the hard stop or on withdraw. The screen says it never got it.
- While the desk has a failed request, a new draft or an older draft's send is refused in words. "Ask the organiser" is refused in words while another attempt is open.
- A suspended account, one being deleted, or a person blocked by the leaver or by a member who stays is not made organiser. If nobody is left who may run it, the plan is called off and the others are told.
- The desk's question is kept in `booking_handoffs` only. The log is append-only, so old rows with a question are hidden from friends by the read rule.
- Found on the way: an old request that ended set a plan with a table elsewhere back to "locked". It now leaves it alone.

**Migration:** `20261223140000_pf25_02_one_plan_rule.sql`. The last item needs it. It is later than main's newest (`20261223110000`) and unique on every pushed branch. "_pf25_" stays in the name so the console's scripts apply it after B21. It was applied twice without an error.

**Deploy order:** migration first, then API and notify. The new API fails on bookings without the migration.

## Tests run

Only the files changed and those beside them, on a local database, with made-up data.

Before the fix (new tests, old code):

```
API pxagent-plan-moved:   Test Files  1 failed (1)   Tests  17 failed | 2 passed (19)
API plans-handover:       Test Files  1 failed (1)   Tests  3 failed | 20 passed (23)
notify templates:         Test Files  1 failed (1)   Tests  1 failed | 29 passed (30)
```

The late yes really was confirmed after a re-vote, a new day, a new time and a cancel. The two that passed before are "the same place and time picked again" and "no, and stop, still count": they guard what must keep working. Three tests were added with or after the fix and were not run on the old code: the race, the plan with a table elsewhere, and the "no closing note" test in the booking machine.

After:

```
API pxagent-plan-moved, plans-handover:            Test Files  2 passed (2)   Tests  44 passed (44)
API pf25-booking-handoffs, ps34-booking-trust:     Test Files  2 passed (2)   Tests  44 passed (44)
API pb5-tilly-booking, bookings-self:              Test Files  2 passed (2)   Tests  39 passed (39)
API plans-cancel, going-out, plans-fork (with pxagent): Test Files  4 passed (4)   Tests  65 passed (65)
API approvals-standing, privacy (with pf25):       Test Files  3 passed (3)   Tests  65 passed (65)
API plans-move:                                    Test Files  1 passed (1)   Tests  24 passed (24)
API plans-timers:                                  Test Files  1 passed (1)   Tests  18 passed (18)
API pt37-change-alerts:                            Test Files  1 passed (1)   Tests  4 passed (4)
agents, booking files:                             Test Files  5 passed (5)   Tests  1309 passed (1309)
notify, templates and catalogue:                   Test Files  2 passed (2)   Tests  50 passed (50)
admin, actions, review-fixes, bookings-desk:       Test Files  3 passed (3)   Tests  62 passed (62)
SQL 003, 004, g2, g4:                              Files=4, Tests=285         Result: PASS
```

Type check clean: api, agents, notify, admin. Lint clean on the changed files.

Not run: the full suite, web and phone tests (no file of theirs changed), and no screen checked by eye.

## Older tests changed

- `pf25-booking-handoffs.test.ts`, "ending the failed one leaves a newer request's plan alone": the newer request now goes out before the desk takes the failed one, because it is refused after.
- `apps/admin/test/db/review-fixes.test.ts`: it expected the desk's question on the log row friends can read. It now expects it in the hand-off only.

## Done when

| Line | Met | Where |
| --- | --- | --- |
| Late yes after a re-vote, new day, new time, cancel | Yes, failed first | "a venue's late yes books nothing once the plan has moved" |
| Same rule as the desk, in one place, in the step of the confirm | Yes | `pf25_plan_moved`, `plan-moved.ts`, race test |
| Organiser reads what happened; venue told only what is true | Yes, failed first | same group, and "nothing untrue goes to the venue" |
| Same place and time picked again: a yes can count | Yes | two tests, one passed before |
| Open desk page notices the name changed | Yes, failed first | "a request that failed after sending" |
| Failure after sending tells the new organiser the truth | Yes, failed first | same |
| No "no longer needed" to a venue that never got the request | Yes, failed first | same |
| No second request while the desk holds a failed one | Yes, failed first | "one request at a time" |
| Suspended or blocked member never organiser | Yes, failed first | `plans-handover.test.ts` |
| Desk's question not readable by friends | Yes, failed first | "the desk's question is for the organiser" |
| Type check clean | Yes | above |

## Known limits

- If the plan moved and the venue had said yes, the desk can close the request only with "Venue said no". The organiser then reads that the venue can't take them, which is not quite true. A "plan changed" outcome for the desk would fix it.
- A venue whose yes was kept is not told anything until the organiser withdraws or the hard stop comes. The organiser's screen says to withdraw.
- Any change to the pick, day or time window counts as moved, even a small one (as for the desk).
- If every member left has blocked, or been blocked by, the others, nobody may run the plan and it is called off.
- The phone shows the new line from the server, under its own older wording.

## For pf35b and pt4 (same files)

Changed: `bookings/agent/{store,handover,routes}.ts`, new `bookings/agent/plan-moved.ts`, `bookings/handoff.ts`, `plans/handover.ts`, `services/agents/src/booking/{state-machine,status}.ts`, `services/notify/src/templates.ts`. A later change to `admin_booking_resolve` must start from the new migration, not from pf25's first file.

Lines needed in shared files: none, except STATUS.md:

> ## 23 Dec 2026: the booking agent and a plan that moved (pxagent), built, ready for review
>
> A venue's late yes no longer books a table the plan has moved away from; the desk and the agent use one rule. Also closed: findings 1 to 3 of `.review/pf25-c2.md` and minors 10, 12 and 13 of `.review/pf25-r1.md`. Deploy order: migration `20261223140000`, then API and notify. Demo venues only.
>
> Open: the desk has no "plan changed" way to close a request (see `.handover/pxagent.md`).

## What is left

A review, then landing. Real venues stay off.
