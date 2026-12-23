# pvwa hand-over: WhatsApp open minors

Status: finished
Model and effort I ran as: opus, medium (as the brief set)
Branch: `claude/pvwa-venue-claim-stops-dd4v9q`, from origin/main at f4032ee60. One commit per item.

## What changed

All six findings were still true on main. Each has a test that failed before its fix.
The worker's tests are in `apps/api/src/modules/whatsapp/test/order-and-crash.test.ts` (new); the claim tests are also in `services/whatsapp/test/go-live.test.ts`.
Five of the six could only be fixed in the worker that runs the gateway (`apps/api/src/modules/whatsapp`), so most changes are there.

1. **A venue claim never lifts a STOP** (231fa40e7). The claim still counts. The STOP stays for plan messages and booking requests, and no consent is recorded. The reply says the number sent STOP and how to send START. Only START lifts it. `registerVenueOptIn` now refuses the claim flow for a stopped number, as it already did for staff.
2. **Agent events are written once** (3806fff82). They are saved in the same transaction as the unit of work. The "Book" hand-off row works the same way.
3. **Cost and delivery rows survive a failed save** (751abfcfc). They are saved together with the send key, right after Meta accepts the message. The month's count of free replies is kept too.
4. **A job handed back runs once** (5f83f0bfa). The copy and the end of the original are one SQL statement. A slow worker can no longer hand back a job someone else took over.
5. **The old number's hash is not written back** (dd2c2f263). If the number in the table changed since the gateway last read it, the save leaves the row alone and the waiting command brings the gateway to the new number.
6. **One person's messages keep their order** (7e617e9f0). A later message waits, without spending a try, while an earlier one waits for its retry. Other people do not wait. A STOP never waits.
   Found on the way, and fixed here: an earlier START retried late lifted a STOP sent after it. That START is now dropped.

`src/people/` and `src/send/` in services/whatsapp: not touched, and nothing needed there.
Shared files: none changed. No migration.

## Tests run

Only the changed files' tests and those beside them. Database tests ran on a local Supabase database, each file on its own copy.

- `apps/api/src/modules/whatsapp/test`: order-and-crash "Tests 10 passed (10)", routes "12 passed (12)", review-fixes "18 passed (18)", runtime "10 passed (10)", plan-flow "1 passed (1)", webhook "7 passed (7)", notify-outbox "3 passed (3)"
- `apps/api/src/modules/whatsapp/test-offline`, with a real Postgres: "Test Files 4 passed (4)", "Tests 29 passed (29)"
- `services/whatsapp`: go-live, review-fixes, venue-flows, gateway, privacy, cost, sender, webhook: "Test Files 8 passed (8)", "Tests 175 passed (175)"
- Before any change, once as a baseline: all of services/whatsapp, "Tests 843 passed (843)"
- Type check of apps/api and services/whatsapp, and lint of both WhatsApp folders: clean
- Not run: the full suite, pgTAP

## Done when

- Each has its test: yes, seen failing first, then passing.
- Sends stay at most once in every crash test: yes. The failed-save tests count the messages sent (one each), and the existing crash tests in `runtime`, `review-fixes` and `notify-outbox` still pass.
- A venue claim never lifts a STOP: yes, for a claim code and a booking-number code, in the gateway and in the database, also after a restart.

## Known limits

- A person's later messages can wait up to about 21 minutes while an earlier one uses all its tries, or 10 minutes if a worker died holding it. STOP is the exception.
- A vote or JOIN still waiting when the STOP is handled is then ignored, because after STOP only START and a claim code get an answer.
- A crash after Meta accepts a message but before its key is marked sent still loses that message's cost row. The message is not sent again; it shows as a stale claim, as before.
- Not in the brief, not changed: if the page switches the same number back on, a gateway save in the same short gap can still write the old "off" over it.

## For the orchestrator

- The reply to a claim from a stopped number is new copy (`claimStillStopped`, `optInCodeRight` in `src/templates/copy.ts`). It needs no Meta template.
- Seen, not changed: `apps/api/src/modules/whatsapp/people.migration.sql` is still not in `supabase/migrations`, so the database refuses rows of kind `peopleSession`. The 1:1 plan flow cannot save a plan until it is moved. The flow is off in staging and production by default.
- STATUS.md line to add:
  `pvwa: six WhatsApp minors closed (message order on retry, agent events once, cost rows kept after a failed save, hand-back once, number change not undone, a venue claim never lifts a STOP); also a late START no longer lifts a later STOP. 10 new database tests and 3 gateway tests.`
- STATUS.md: these can leave the two "Minors left open" lists (B22 rounds 1 and 3).

## What is left

Nothing from the brief.

## Founder said

nothing
