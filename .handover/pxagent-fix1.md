# pxagent-fix1 hand-over

Status: finished

Kind: build-plus. Model: the one the brief set (opus). Effort: the session ran at a low effort setting; the brief asked for medium.
Branch: the one assigned to this session (its name does not follow decision 146: please rename it when you land it).
Base: the pxagent build (`e257a1ebc`) merged with `origin/main` at `d826d8c9c`. No conflicts.
Review answered: `.review/pxagent-r1.md`, copied into this branch.

## In short

On a plan made on the "New plan" screen, a booking request now always ends by itself, and a venue that has the request is told. Before, opening the vote again stopped the clock that ends it. Demo venues only; no switch was changed.

## What changed

| Case in finding 1 | Now |
| --- | --- |
| Vote opened again (with or without a yes) | The request keeps its hard stop, 2 hours before the table. It ends then, and the venue gets one "no longer needed" note. |
| Another place picked | The same. |
| Same place picked again after the yes | The same, and the organiser is told: the venue said yes, our desk did not confirm it, call them. This also closes minor 3. |
| Desk takes over, before or after the re-vote, and forgets it | The same. |
| Plan called off | The request closes at once, also while the desk has it. The venue gets the note, once. If the request never reached the venue, no note goes out. |

**Where:**
- `plans/close.ts`: opening the vote again leaves the booking agent's timers alone. Calling off closes the agent's open requests with `bookingsLeftBehind`.
- `bookings/agent/jobs.ts` and `services/agents/src/booking/state-machine.ts`: found on the way. If the venue had asked something first ("Under what name?") and then said yes to a plan that had moved, the hard stop told it nothing. Now it is told. `DESIGN.md` says so.
- Migration `20261223140000` (this branch's own, not landed yet), new part 4: the desk's take-over puts back a hard stop that was lost, and open requests that already lost theirs get it back when the migration runs. If its time has passed, the request ends at the worker's next round.

**Migration number:** `20261223140000` is on no other pushed branch (checked 23 Dec 2026). No new file was added.

**Deploy order:** as before. Migration, then API, worker and notify.

## Tests run

Only the files changed and those beside them. Local database, made-up data.

The 11 new tests are in `pxagent-plan-moved.test.ts`, "a group-loop plan: a request always ends by itself, and the venue is told". They make the plan, vote, lock and open the vote again through the real routes.

Before the fix, old code and old migration:

```
Test Files  1 failed (1)   Tests  11 failed | 21 skipped (32)
```

In that run "another place picked" failed on a mistake in the test itself. I corrected it and ran it again on the old code with the new migration. It then failed for the right reason. The two tests where the desk takes over last pass there, because the migration alone fixes them:

```
Test Files  1 failed (1)   Tests  9 failed | 2 passed | 21 skipped (32)
```

After the fix:

```
API pxagent-plan-moved, pf25-booking-handoffs:                    Test Files  2 passed (2)  Tests  70 passed (70)
API plans-cancel, -restore, -handover, -i-decide:                 Test Files  4 passed (4)  Tests  83 passed (83)
API ps34-booking-trust, pb5-tilly-booking, bookings-self:         Test Files  4 passed (4)  Tests  65 passed (65)
agents, src/booking:                                              Test Files  3 passed (3)  Tests  1231 passed (1231)
admin database: actions, review-fixes, queue, rights:             Test Files  4 passed (4)  Tests  116 passed (116)
SQL 003, 004, g2 holds, g2 fixes, g4 (run one by one with psql):  97 + 58 + 88 + 21 + 42 = 306 ok, 0 not ok
```

Again after merging the newest main:

```
API pxagent-plan-moved, plans-cancel:                             Test Files  2 passed (2)  Tests  52 passed (52)
```

- The migration was run twice over a database with 8 requests that had lost their hard stop: 0 left after the first run, no doubles after the second. This was a check by hand, not a test in the branch.
- The new booking machine test ("a venue that had answered is told only when...") was written after the fix and was not run on the old code.
- Type check clean: API, agents. Lint clean on the changed files.
- Not run: the full suite, web and phone tests, and no screen was checked by eye.

## Done when

| Line | Met | Where |
| --- | --- | --- |
| Start from the pxagent build, with current main | Yes | merge commits |
| Review copied into the branch | Yes | `.review/pxagent-r1.md` |
| Vote opened again | Yes, failed first | "the vote opened again" (two tests) |
| Another place picked | Yes, failed first | "another place picked" |
| Same place picked again | Yes, failed first | "the same place picked again after the yes" |
| Desk takes over | Yes, failed first | "the desk takes it over...", "the desk had it before..." |
| Plan called off | Yes, failed first | three "called off" tests |
| Each on a group-loop plan | Yes | `loopNight` in the test file |
| Minors only where small and in the same lines | Minor 3 only | "the same place picked again after the yes" |
| Migration number unused elsewhere | Yes | above |

## Known limits

- An older plan that is called off still waits for the venue's next word or the hard stop, as before. It does end, and the venue is told. A cancel there leaves bookings alone on purpose, so "Bring it back" finds them.
- "Bring it back" after calling off a group-loop plan does not bring the request back: the venue already has the note. The booking screen says it was withdrawn; the plan's own line does not mention it.
- If the desk held the request and the plan had moved on, the organiser still gets the desk's usual note at the hard stop ("call them before you go" or "didn't confirm"), which fits less well. Not changed here.
- A venue that only asked a question, got its answer and then went quiet gets no note at the hard stop, as `plan/03` 8.3 says. Only a yes that was kept changes this.

## What is left

- A short second review of this fix, then landing.
- Minors 2, 4, 5, 6, 7 and 8 of the review are open. The review asks for 2 and 8 before any real venue is switched on.
- `STATUS.md` was not changed. The entry to add is in `.handover/pxagent.md`; add "first fix: a request on a group-loop plan always ends and the venue is told".
