# pxagent review, round 2: check of the first fix

Round: 2
Blockers: 0
Majors: 0
Minors: 4 (new; 6 from round 1 are also still open)
Tests: pass

Reviewed: `claude/pxagent-booking-fixes-vi28u6` at `25726f456`, merged locally with `origin/main` (not pushed). Main moved during the review, so I merged at `d826d8c9c` and again at `e75d7fa89`. No conflicts. Report only; nothing was fixed.

**Verdict: ready to land, once the migration gets a new number (see Landing).** Fix minors 1, 2 and 4 before any real venue is switched on.

"Seen" means I ran it on a local database through the real routes, worker and desk functions, with made-up data. "Read" means from the code only.

## What the brief asked

| Question | Answer |
| --- | --- |
| Is the major closed in every case it lists, on a group-loop plan? | Yes, all of them. Table below. |
| Can a request still stay open with no end? | I found no way. |
| Can a venue still hear nothing? | Yes, in rarer cases: minors 1 and 4. |
| Did the fix break anything? | No. All tests pass, and I found nothing that worked before and fails now. |
| Is the migration number unused elsewhere? | Yes. But main now has newer ones, so it must change. |

## The major, case by case (all Seen, on group-loop plans)

| Case from round 1 | Now |
| --- | --- |
| Vote opened again, the venue says yes | Ends at the hard stop. The venue gets one closing note. |
| Vote opened again, the venue says nothing | The same. |
| Another place picked after the yes | The same. The organiser heard of the yes when it came. |
| Same place picked again after the yes | The same, and the organiser is told to call the venue. Closes round 1 minor 3. |
| Desk takes it over, before or after the re-vote, and forgets it | The same. |
| Plan called off after the kept yes | Closed at once, one note to the venue. A later yes books nothing and sends no second note. |

The 11 new tests all fail on main and pass on the branch.

## Minors

**1. minor. At the hard stop, some venues are still told nothing. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:66` and `plan-moved.ts:67`. The note goes to a venue that had answered before only if its very last message was a yes.
- Case: the venue asks "Under what name?" and gets the answer. The group opens the vote again. Then one of these:
  - The venue says yes, then sends one more question. It said yes, and hears nothing.
  - The venue offers another time. It may hold that time, and hears nothing.
  - The venue goes quiet. It has the name and the request, and hears nothing. The hand-over lists this one as a known limit.
- It is minor because the request does end, the venue must have asked something first, and the organiser was told of any reply that came after the re-vote and can withdraw. Calling the plan off does tell the venue.
- Smallest fix: at the hard stop, if the plan has moved, send the closing note to any venue that has the request.

**2. minor. A second message from the venue hides its yes. (Seen)**
- Where: `plan-moved.ts:64-67`, which looks at the last message only.
- Case: the vote is opened again, the venue says yes and then asks a question, and the group picks the same place again.
- Result: the organiser's screen says "No answer from the venue yet". At the hard stop the request ends, the venue is told the table is not needed, and the organiser gets no notice. The group loses a table the venue had agreed to. It does stay in the desk queue until then.
- The desk's own check (`repliedYes` in `jobs.ts`) already looks for the last clear yes or no. While the desk holds the booking, this case works.
- Smallest fix: use the same rule here.

**3. minor. "Call them before you go" leaves out that we just let the table go. (Seen)**
- Where: `services/notify/src/templates.ts:247`, sent from `jobs.ts:80`.
- Case: the same place is picked again after the yes, and nobody on the desk acts. In the same step the venue is told the table is no longer needed and the organiser is told "replied yes, but our desk did not confirm it in time. Call them before you go."
- The organiser may think the table is still kept. If the plan moved elsewhere while the desk held the request, they get the same words about a place they no longer want (a known limit in the hand-over).
- Smallest fix: say the table was let go, and to call if they still want it.

**4. minor, older than this branch. Booking a table yourself drops the agent's request without telling the venue. (Seen, on main too)**
- Where: `apps/api/src/modules/bookings/self/routes.ts:253`. The branch does not touch this file.
- Case: the agent's request is with the venue, and the organiser records their own booking.
- Result: the request is marked withdrawn. No note goes out. A later yes from the venue is not stored and nobody is told of it.
- It is minor because the web hides that link while a request is open, so it takes an old page or a direct link, and I found no call to this route in the phone app. On this branch the booking screen says "The venue has not been told". On main it wrongly says the venue was told.
- Smallest fix: withdraw through the agent, as calling off now does. Leave the note out when the own booking is at the same venue.

**Still open from round 1:** 2, 4, 5, 6, 7 and 8. The fix does not touch them. Round 1 asks for 2 and 8 before any real venue is switched on.

## What else held (all Seen)

| Tried | Result |
| --- | --- |
| Call off at the same moment as a yes, or as the hard stop; re-vote at the same moment as the hard stop (4 rounds each) | One end, one note, no failed job |
| Vote opened twice | One hard stop, not two |
| Organiser leaves after the kept yes | The new organiser takes over; it still ends and the venue is told |
| Everyone leaves | Closed at once, one note |
| Plan moved to another day by the real route | Ends at the first table's hard stop, one note |
| Own booking elsewhere after a kept yes | Old request ends, one note, the new table stays booked |
| Called off, brought back, asked again | The new request books; the old one stays closed |
| A failed request | Ends or closes, and no note goes to a venue that never got it |
| Desk says no, or organiser withdraws, after the re-vote | No timer left behind |
| Call off or re-vote while the venue is still being asked | Refused as before; the hard stop stays |
| A friend who is not the organiser tries to call off or re-vote | Refused, nothing changes |
| The migration on requests that had lost their hard stop, run twice | Each gets one back, also on a plan already called off. Ended requests are left alone |

## Landing

- **Renumber the migration.** `20261223140000` is used only by this branch and the build it starts from. But main now holds `20261223160000` and `20261223170000`. A database that already has those can refuse an older number. Give it a number after `20261223170000` that no pushed branch uses. Keep `_pf25_` in the name, because the desk scripts look for it. No code names the old number, only notes do.
- I applied the file again after `20261223170000`: no error.
- **Deploy order:** migration, then API, worker and notify, as the hand-over says.
- **`STATUS.md`:** not changed by the branch. The entry to add is in `.handover/pxagent.md` and `.handover/pxagent-fix1.md`.

## Tests

On the merge with `d826d8c9c`, on databases built from zero (134 migrations):

```
API pxagent-plan-moved:                                        Test Files  1 passed (1)  Tests  32 passed (32)
API pf25-booking-handoffs, plans-cancel:                       Test Files  2 passed (2)  Tests  58 passed (58)
API plans-restore, -handover, -i-decide:                       Test Files  3 passed (3)  Tests  63 passed (63)
API pb5-tilly-booking, ps34-booking-trust, bookings-self:      Test Files  4 passed (4)  Tests  65 passed (65)
API plans-move, -fork:                                         Test Files  2 passed (2)  Tests  41 passed (41)
API plans-lifecycle, -repick-asks:                             Test Files  2 passed (2)  Tests  46 passed (46)
API plans-happened, -timers, -alone, privacy:                  Test Files  4 passed (4)  Tests  64 passed (64)
agents, src/booking:                                           Test Files  3 passed (3)  Tests  1231 passed (1231)
notify, templates:                                             Test Files  1 passed (1)  Tests  30 passed (30)
admin database, actions and review-fixes:                      Test Files  2 passed (2)  Tests  59 passed (59)
admin database, queue and rights:                              Test Files  2 passed (2)  Tests  57 passed (57)
SQL 003, 004, 009, 012, 015, g2 (3 files), g4, pb5, pf37a:     593 ok, 0 not ok
```

Again on the merge with `e75d7fa89` (136 migrations):

```
API pxagent-plan-moved:                                        Test Files  1 passed (1)  Tests  32 passed (32)
API pf25-booking-handoffs, plans-cancel:                       Test Files  2 passed (2)  Tests  58 passed (58)
API plans-handover, -restore, pb5-tilly-booking, ps34-booking-trust: Test Files  4 passed (4)  Tests  55 passed (55)
admin database, 4 files:                                       Test Files  4 passed (4)  Tests  118 passed (118)
```

The 11 new tests on main's code: `Tests  11 failed | 21 skipped (32)`.

Type check passes for API, agents, notify and admin on both merges. Lint passes on the changed API files. I also ran my own throw-away checks for the tables above; they are not in the branch.

My first runs failed for reasons of my own set-up: two shared packages were not built, and parallel runs shared one fake-phone counter. The counts above are from clean databases after that.

Not run: the full API suite, the other SQL files, and web and phone tests (the branch changes no file of theirs). No screen was checked by eye.
