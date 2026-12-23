Round: 2 (check of the first fix)
Tests: pass
Blockers: 0
Majors: 0
Minors: 9 (4 new in this round, 5 still open from round 1)

Verdict: clean, ready to land. Both majors of round 1 are closed. The four new minors are rare and can go in a later round.

Reviewed: the first fix branch (`pvwa-fix1`) at `f2222ab84`, merged locally with `origin/main` at `06399e11c` (clean merge, not pushed).
Reviewer: a fresh session that did not write this code.
How: read the diff and the code around it, ran the tests, then ran 24 probes on the merge and on main alone, on scratch databases. "Shown" means a probe showed it. "Read" means it comes from reading the code only.

## The two majors

| Round 1 major | Result |
| --- | --- |
| 1. A stalled worker closes a job nobody handled, so a message or a STOP is lost | **Closed** (shown). A job released and not yet taken again stays in the queue, and the STOP is saved. The same holds when a second worker took it and then died. One rare case is left (finding 1). |
| 2. A START sent before a STOP but delivered after it lifts the STOP | **Closed** in all four places (shown). It holds on both numbers, for a person and for a venue, and after a restart. |

## Both delivery orders

Sent through the real inbox and queue, on the people number and on the venue number. "Main" is main without the branch.

| Sent | Delivered | Here | Main |
| --- | --- | --- | --- |
| START, then STOP | in order | STOP stands | STOP stands |
| START, then STOP | STOP first | STOP stands, START gets no answer | **STOP lifted** |
| STOP, then START | in order | START lifts it | START lifts it |
| STOP, then START | START first | STOP stands (see "A choice to know about") | same |

Also shown right:

- Two STOPs: the later one counts, and its time is in the database after a restart.
- A STOP whose save failed, with a START behind it: the START lifts it only if it was sent later. The person gets one answer to the STOP.
- The same STOP delivered twice, the second time after a START: no effect.
- Same second: the order of arrival decides (the branch's own test).

## Can the fix lose, repeat or wrongly drop something?

| Question | Answer |
| --- | --- |
| Lose a message or a STOP | Only in finding 1, which is rare. |
| Repeat a message | No. A worker that stalled after its work, or in the middle of a send, led to one message to the person (shown). |
| Wrongly drop a message | A START sent earlier than the STOP is dropped, as it should be. One venue answer can be dropped (finding 4). |
| Leave spend uncounted | No new gap. An ignored START sends nothing. A send cut off by a stall keeps its cost row, which main lost (shown). The old gap of round 1, finding 5, is still open. |

## New findings

1. [minor, not on main] `apps/api/src/modules/whatsapp/jobs.ts:455` (`putBack`) with `apps/api/src/worker/worker.ts:78` (`releaseStale`). **On a job's last try, a stalled worker can still lose the message.** If the job is on its 8th and last try when the worker stalls, the release marks it failed. The worker then wakes without the lease, and its hand-back does nothing because the job is no longer running. Shown with a STOP: main saves it, here it is lost. Minor because seven tries must be used up first, and then comes a stall of over 10 minutes. An ordinary failure on the last try loses the message on main too. The staff page counts the failed job.
   Fix: let `putBack` also take a job that was marked failed on this same try. Add a test.

2. [minor, new on the people number; already on main for the venue number] `services/whatsapp/src/flows/venue.ts:641`. **A second STOP can undo "off" on the venue page.** A venue has sent STOP. Its owner then switches booking requests off on the page. If another STOP arrives before the page's command runs, the save writes the reason back to "stop". A later START then switches requests on, though the owner had switched them off. Shown. Minor because the gap is short and the venue itself must send START.
   Fix: when saving a venue, never replace "page" with "stop" in the row for the same number.

3. [minor, new, shared by every worker] `apps/api/src/worker/worker.ts:120` (`runJob`). **A job that always takes over 10 minutes is repeated and then marked failed.** Another worker's release takes it back while it still runs, so its finish no longer counts. Shown with a test job of 3 tries: it ran 3 times and ended as failed; on main it ran once and ended as done. The hand-over names the second run, but not the failed end. Read: no job seems to take that long today, and the notify jobs keep their own record of what was sent.
   Fix: renew the job's lock while it runs. Until then, keep jobs under 10 minutes.

4. [minor, new in this path; main does the same for an ordinary number change] `apps/api/src/modules/whatsapp/jobs.ts:180`. **An open booking request at the old number is left hanging.** When the gateway moves to a new number that sent STOP, a request already sent to the old number stays open. The old number's "Yes" is then not read, and it gets the "venue bookings only" text. On main that "Yes" went to a person on our team. Shown. The old number can also still get messages about that request: the closing one (shown, on main too) and the reminder before it (read), although the new comment says nothing more goes there. The guest waits until the request times out.
   Fix: when a venue's number changes, close its open requests and tell the agents, as a STOP does.

## Round 1 minors

- **Closed:** 6 (START on the wrong number first), 7 (the gateway leaves a number the venue has left, apart from finding 4 above) and 10 (words).
- **Still open:** 3, 4, 5, 8 and 9. They were not in the fix's brief, and the fix does not touch them. They were not tested again. Number 9 needs a small migration.

## A choice to know about

A STOP that arrives late, behind a newer START already handled, still stops the person. Their last word was START, so strictly this is wrong. It is the same on main, and the README now states it (rule 26). The person gets the STOP answer last, and it tells them how to turn messages on again. Not writing is the safe side, so this is not counted as a finding.

## Tests

Run on the local merge. Each database test file had its own copy of a database built from all 132 migrations.

- `apps/api` WhatsApp database tests: order-and-crash `Tests 15 passed (15)`, routes `12 passed (12)`, review-fixes `18 passed (18)`, runtime `10 passed (10)`, webhook `7 passed (7)`, notify-outbox `3 passed (3)`, plan-flow `1 passed (1)`. Total 66 passed.
- `apps/api` worker tests: worker `Tests 18 passed (18)`, refresh-dirty-job `2 passed (2)`, trending-job `8 passed (8)`.
- `apps/api` WhatsApp offline tests with a real Postgres: `Test Files 4 passed (4)`, `Tests 29 passed (29)`.
- `services/whatsapp`, all: `Test Files 28 passed (28)`, `Tests 865 passed (865)`. The `cost-map` failure of round 1 is gone.
- `apps/api`, the whole main suite, because every worker uses the changed `worker.ts`. Run in four parts, each on its own database: `Tests 369 passed | 1 expected fail (370)`, `322 passed | 5 expected fail (327)`, `435 passed | 4 expected fail (439)`, `371 passed (371)`. Total 1,497 passed, 10 expected fails, 0 failed.
- Type check of `apps/api` and `services/whatsapp`: pass. Lint of `services/whatsapp`, the WhatsApp module and the worker folders: pass.
- The new tests on main's code: stop-start-order `11 failed | 8 passed (19)`, order-and-crash `12 failed | 3 passed (15)`, worker `2 failed | 16 passed (18)`. So they catch the old faults.
- My probes: 24 on the merge, all as described above. The 8 strict ones that fail on main all pass here.
- Not run: pgTAP (no migration here), a second full run for flaky tests.
- No personal data, secrets or tool credit in the diff. No migration and no workflow change.
