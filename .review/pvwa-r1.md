Round: 1
Tests: pass
Blockers: 0
Majors: 2
Minors: 8

Verdict: fix needed. Five of the six items do what they say in the cases their tests cover. Item 4's fix opened a new way to lose a message, a STOP included (finding 1). One old way for a STOP to be lifted by an earlier START is still open (finding 2).

Reviewed: the pvwa branch at `19dfb7e71`, merged locally with `origin/main` at `098a9d0b7` (clean merge, not pushed).
Reviewer: a fresh session that did not write this code.
How: read the diff and the code around it, ran the tests, then ran seven small probes and one timing check on the branch and on main alone, each on its own scratch database. "Shown" below means a probe showed it. "Read" means it comes from reading the code only.

"Tests: pass" is about this branch. One test in `services/whatsapp` fails, and it fails the same way on main without the branch (see Tests).

## The two musts

| Must | Result |
| --- | --- |
| A STOP is lifted only by that person asking for it | **Not fully met.** A venue claim no longer lifts it (shown). An earlier START that is delivered late still does (finding 2, also on main). A STOP can also be lost before it is saved (finding 1, new). |
| No change makes a message send twice | **Met.** No change in the diff adds a second send. One old case of two replies to one message is still there (finding 4). |
| No change makes spend go uncounted | **Met.** The branch only counts more than main did. One gap is left (finding 5). |

## The six items

1. **Job retries and order: mostly fixed.** Later messages wait, others do not, a STOP goes first, and an earlier START still waiting is dropped. Order follows arrival here, not the time the person sent the message (finding 2).
2. **Double agent events: fixed, with a side effect.** Events are saved with the unit. One event type is now lost where it used to be written once (finding 3).
3. **Cost and status rows after a failed save: fixed.** Gap when the lease moves mid-send (finding 5).
4. **Crash repeating a hand-back: fixed, but it can now lose the job** (finding 1).
5. **Gateway save between a number change and its command: fixed.** One case is left where the command does not bring the gateway to the new number (finding 7).
6. **Venue claim lifting a STOP: fixed.** Holds for a claim code and a booking-number code, in memory, in the database and after a restart. One wrong turn for the venue afterwards (finding 6).

## Findings

1. [major, new on this branch] `apps/api/src/modules/whatsapp/jobs.ts:450` (`putBack`) with `apps/api/src/worker/worker.ts:106`. **A message can be lost for good, a STOP included.** `putBack` now does nothing when the job is no longer this worker's. That is right. But the handler then returns normally, and `runJob` marks the job done by its id alone, without checking who holds it. If a worker stalls for more than 10 minutes and its job was released but not yet taken again, the job ends as done and nobody ever handles the message. The inbox row stays unhandled and nothing reports it. Shown with a STOP: main saves it, this branch does not. Read: the same happens if the second worker has taken the job and then dies. The timing is rare, but the person asked us to stop and we keep writing to them. Before this branch the copy was always made, so nothing was lost.
   Fix: let `runJob` finish or requeue a job only while it is still its own (`state = 'running' and attempts = <its own>`), in both the success and the failure update. This is a shared file, so name it in the hand-over. Add a test for "released, not yet taken again" that ends with the STOP saved.

2. [major, also on main] `services/whatsapp/src/flows/user.ts:235`, `services/whatsapp/src/flows/venue.ts:108` and `:450`, `services/whatsapp/src/gateway.ts:271`; `apps/api/src/modules/whatsapp/jobs.ts:408`. **A START sent before a STOP still lifts it when it is delivered after it.** Order is judged by inbox id, which is the order of arrival. The provider does not promise order and delivers again after a failure, and we accept events up to 7 days old. So after an outage on our side an old START can arrive behind a newer STOP. Shown on both: the STOP is gone and consent is on again, though STOP was the person's last word. The branch closed this for our own retries only. Rated major because it breaks the must.
   Fix: keep the time the person sent the STOP, and let a START lift it only if it was sent at the same time or later. Do it in all four places. When both carry the same second, use the order of arrival. Test both orders of delivery.

3. [minor, new on this branch] `services/whatsapp/src/flows/user.ts:187`. **The "joined" event is lost when the save fails after a join.** The join itself is saved by the plan code in its own transaction. The retry then finds the person already in and sends no event, and the first attempt's event went with the failed save. Shown: 1 event on main, 0 here. The hand-over says events are written once; this one is written never. Minor because nothing reads the event yet and the plan itself has the member.
   Fix: write the event when this message made the join, also on its retry, or save the event with the join.

4. [minor, also on main] `services/whatsapp/src/flows/user.ts:198`. **One JOIN can get two replies.** After the same failed save, the retry takes the "already in" path, which has its own send key. Shown on both: the person gets "you're in" and then "you're already in". The hand-over's "sends stay at most once in every crash test" is true of the tests, not of this case. Read: other replies whose key names the answer can do the same if the plan changes between the tries.
   Fix: one key per incoming message for its reply.

5. [minor, better than main] `apps/api/src/modules/whatsapp/runtime.ts:201`. **Spend is not in the day's total when the lease moves mid-send.** The old holder saves the cost row, but the new holder loaded its state before that. Shown: the row is in the database (main lost it), yet the new holder's spend and `budget_days` leave it out until the next reload. The daily cap is too loose by that amount, and a late delivery report for that message is ignored.
   Fix: work out the day's spend from the rows when saving `budget_days`, or have the new holder pick up cost rows it does not know.

6. [minor, new on this branch] `services/whatsapp/src/flows/venue.ts:447` with `registerStoppedVenue`. **A venue that sends START to the wrong number gets stuck.** After a claim from a stopped number, a START on the people number lifts the STOP but leaves booking requests off. A START on the venue number then answers "switched off on your venue page", which is not true: the owner never switched them off. Shown: state "off" here, "on" on main. The venue can still switch requests on from its page. Nothing unwanted is sent.
   Fix: when requests are off because of a STOP (`revokedBy` is `stop`), let START on the venue number turn them on even if the STOP itself is already lifted.

7. [minor, also on main] `apps/api/src/modules/whatsapp/jobs.ts:178`. **The gateway can keep using a booking number the venue has left.** If the new number sends STOP before the command runs, the command is refused and the gateway stays on the old number, still opted in, until a restart. Shown on both. Booking requests, with a guest's name and party size, would go to the old number. README rule 25 says the command brings the gateway to the new number; here it does not.
   Fix: when the row names a different number and that number sent STOP, record the venue as stopped on the new number.

8. [minor, also on main] `services/whatsapp/src/flows/venue.ts:401`. **The venue and our records can hold different booking codes.** The code is made at random on each try. If the save fails after the venue was told, the retry makes a new code and sends nothing. Shown on both: the venue has one code, the saved booking another. On main the agents saw both codes; here they see only the one the venue does not know.
   Fix: derive the code from the booking id, or save it before the first send.

9. [minor, new on this branch] `apps/api/src/modules/whatsapp/jobs.ts:408` (`earlierFromSender`). **Slow when many messages wait.** Each message opens every earlier waiting message from everyone, and looks up each one's job without an index. Shown: with 1,000 waiting and 21,000 old jobs, the newest message took 2.65 s here and 0.03 s on main. Handling in normal order is not much slower (20 messages: 0.67 s against 0.56 s). It matters after an outage, when many messages wait for a retry, and it slows a STOP too.
   Fix: store the sender's hash on the inbox row and filter on it. This needs a small migration.

10. [minor, words only] `apps/api/src/modules/whatsapp/routes.ts:260` tells staff a venue can lift its STOP from the venue page. Since this branch it cannot; only START does. The first line of `order-and-crash.test.ts` says every test failed before its fix; 2 of the 10 pass on main ("failed for good" and "unreadable message"), which is fine as they guard the new wait.

## Checked and found right

- Every place that lifts a STOP was listed. A claim code, a booking-number code, staff, the venue page and app settings do not. Only START does.
- A STOP that waits for its own retry holds back a later START, so the START still wins, in the right order.
- An outbox left over from a failed unit is never written by the next one.
- The cost rows are saved in a savepoint, so a failure there still marks the key as sent. The retry does not count the message again, also after a restart.
- `putBack` is one statement. It keeps priority, time and the limit of tries.
- The sealed text is cleared when a START is dropped.
- No real personal data, secrets or tool credit in the diff. No migration and no workflow change.

## Tests

Run on the local merge. Each database test file had its own copy of a database built from all 132 migrations.

- `apps/api` WhatsApp database tests: order-and-crash `Tests 10 passed (10)`, routes `12 passed (12)`, review-fixes `18 passed (18)`, runtime `10 passed (10)`, webhook `7 passed (7)`, notify-outbox `3 passed (3)`, plan-flow `1 passed (1)`. Total 61 passed.
- `apps/api` WhatsApp offline tests with a real Postgres: `Test Files 4 passed (4)`, `Tests 29 passed (29)`.
- `services/whatsapp`, all: `Test Files 1 failed | 26 passed (27)`, `Tests 1 failed | 845 passed (846)`. The one failure is `cost-map.test.ts`: `services/gmaps/tonightly_gmaps/reader.py` is not in the cost map's list. It came with `098a9d0b7` and fails the same way on main alone. **For the orchestrator: main needs that one-line fix.**
- Type check of `apps/api` and `services/whatsapp`: pass. Lint of both WhatsApp folders: pass.
- The new tests on main's code: order-and-crash `8 failed | 2 passed (10)`, go-live `3 failed | 21 passed (24)`. So they do catch the old faults.
- Not run: the rest of `apps/api`, pgTAP (no migration here), a second full run for flaky tests.
