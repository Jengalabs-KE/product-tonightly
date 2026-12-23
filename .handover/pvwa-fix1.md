# pvwa-fix1 hand-over: first fix after review round 1

Status: finished
Model and effort I ran as: opus, medium (as the brief set)
Branch: `claude/pvwa-fix1-37jlcp`, from `claude/pvwa-venue-claim-stops-dd4v9q` (19dfb7e71) with origin/main (80aeea1) merged in, no conflicts.
Review: `.review/pvwa-r1.md`, copied in unchanged.

## What changed

**Major 1: a message could be lost when a worker stalled.** `runJob` now finishes or requeues a job only while it is still its own: running, and on the same try. This holds for success and for failure. A job released meanwhile stays as it is and the next worker takes it. The late worker reports `lost` and logs a warning.

**Major 2: an old START could lift a newer STOP.** The opt-out row now holds the time the person sent the STOP; the latest STOP counts. A START lifts it only if it was sent in the same second or later. An older one is ignored: no consent, no answer.
- All four places use the same check (`OptOutList.lift`): a person on the people number, a number on the venue line, a venue's START, and a venue whose requests are off on its page.
- `registerVenueOptIn` no longer lifts a STOP at all, whatever method is given. Only the START handlers do.
- When a STOP is handled, an earlier START still waiting is dropped only if the person did not send it after the STOP.

**Minor 6: a venue that sent START to the wrong number is no longer stuck.** START on the venue number now switches requests on when they were off because of a STOP. A START older than that STOP still does nothing.

**Minor 7: the gateway leaves a number the venue has left.** If the new number sent STOP before the command ran, the gateway moves to the new number with requests off. That number's START switches them on.

**Minor 10: words.** Staff are no longer told that the venue page lifts a STOP. The first lines of `order-and-crash.test.ts` are now right.

**Shared file changed: `apps/api/src/worker/worker.ts`.** Every worker uses it, not only WhatsApp. One effect to know: if a job runs longer than 10 minutes and is released before it ends, it now runs again. Before, the late finish could close it. A second run was already possible once another worker had taken the job.

No migration: `whatsapp_optouts.since` already existed. Its meaning is now "when the STOP was sent" (README rules 26 and 27).

## Tests run

Database tests ran on a local Supabase database built from all 132 migrations, each file on its own copy.

- `apps/api/src/modules/whatsapp/test`: order-and-crash "Tests 15 passed (15)" (5 new), routes "12 passed (12)", review-fixes "18 passed (18)", runtime "10 passed (10)", webhook "7 passed (7)", notify-outbox "3 passed (3)", plan-flow "1 passed (1)"
- `apps/api/test/worker`: worker "Tests 18 passed (18)" (2 new), refresh-dirty-job "2 passed (2)", trending-job "8 passed (8)"
- `apps/api/src/modules/whatsapp/test-offline`, with a real Postgres: "Test Files 4 passed (4)", "Tests 29 passed (29)"
- `services/whatsapp`, new `stop-start-order.test.ts`: "Tests 19 passed (19)"
- `services/whatsapp`, go-live, review-fixes, venue-flows, user-flows, gateway, privacy, http, sender, webhook, `test/venue`, `test/people`: "Test Files 18 passed (18)", "Tests 748 passed (748)"
- The new tests on the old code: stop-start-order "11 failed | 8 passed (19)", order-and-crash "5 failed | 10 passed (15)", worker "2 failed | 16 passed (18)". So they catch the faults.
- Type check of apps/api and services/whatsapp: clean. Lint of services/whatsapp, the WhatsApp module and the worker folders: clean.
- Not run: the full suite, pgTAP (no migration).

## Done when

- A job is finished or requeued only while still its own: yes, for success and failure. Tested for "released, not yet taken again" and "taken by a second worker that then dies"; both end with the STOP saved.
- A START lifts a STOP only if sent at the same time or later, in all four places: yes.
- Tests for both delivery orders: yes, in the gateway for all four places, and in the database for a person on the people number, also after a restart.
- Minors 6, 7 and 10: done, 6 and 7 with tests.
- Migration only if needed: none.
- Faults described without steps to abuse them: yes.

## Known limits

- A STOP that is delivered late, behind a newer START already handled, still stops the person. We do not store when a START was sent, and not writing is the safe side. Their next START lifts it.
- Opt-out rows saved before this change hold the time we handled the STOP. A START sent between the sending and the handling of such a STOP is ignored; a new START works.

## What is left

- Minors 3, 4, 5, 8 and 9 of the review are open. They were not in this brief. Number 9 needs a small migration.
- For the orchestrator, STATUS.md line to add:
  `pvwa-fix1: both majors of review round 1 closed (a stalled worker never closes a job it no longer holds; a START lifts a STOP only when sent no earlier), and minors 6, 7 and 10. Open: minors 3, 4, 5, 8, 9.`
- Please have the review look at `worker.ts` once more, as every worker uses it.

## Founder said

nothing
