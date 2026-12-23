# pvwa-c2: round 2 check of the first WhatsApp fix (PVWA)

Status: finished
Model and effort I ran as: opus, high (as the brief set)
Reviewed: the first fix branch at `f2222ab84`, merged locally with origin/main at `06399e11c`. The merge was not pushed.

## Result

Report: `.review/pvwa-c2.md`. 0 blockers, 0 majors, 9 minors (4 new, 5 still open from round 1). Tests: pass. Verdict: clean, ready to land.

Both majors of round 1 are closed. A stalled worker no longer closes a job it does not hold. A START sent before a STOP no longer lifts it, whichever arrives first.

The four new minors:

1. A worker that stalls on a job's 8th and last try can still lose the message, a STOP included. Main did not lose it.
2. A second STOP that arrives before the venue page's "off" is read can undo that "off", so a later START switches requests on.
3. A job that always takes over 10 minutes now repeats and ends as failed. This is in the shared `worker.ts`. No job seems to take that long today.
4. When the gateway moves to a new number that sent STOP, an open request at the old number is left hanging and its "Yes" is not read.

## What changed

Only `.review/pvwa-c2.md` and this file. No code.

## Tests run

- `apps/api` WhatsApp database tests, 7 files: 15, 12, 18, 10, 7, 3 and 1 passed; 66 passed, 0 failed
- `apps/api` worker tests: "Tests 18 passed (18)", "2 passed (2)", "8 passed (8)"
- `apps/api` WhatsApp offline tests: "Test Files 4 passed (4)", "Tests 29 passed (29)"
- `services/whatsapp`, all: "Test Files 28 passed (28)", "Tests 865 passed (865)"
- `apps/api`, the whole main suite in four parts: "Tests 369 passed | 1 expected fail (370)", "322 passed | 5 expected fail (327)", "435 passed | 4 expected fail (439)", "371 passed (371)"
- Type check of `apps/api` and `services/whatsapp`, lint of the changed folders: clean
- The fix's new tests against main's code: "11 failed | 8 passed (19)", "12 failed | 3 passed (15)", "2 failed | 16 passed (18)", so they catch the old faults

## Done when

- Fix branch merged locally with origin/main and reviewed: yes. The merge was not pushed.
- Said whether both majors are closed: yes, both are.
- Both delivery orders tested by me: yes, through the real inbox and queue, on both numbers, for a person and a venue, also after a restart, and compared with main.
- Said whether the fix can lose, repeat or wrongly drop a message or a STOP: yes. It repeats none. It can lose one only in minor 1. It drops one venue answer in minor 4.
- Said whether spend can go uncounted: yes. The fix adds no gap. The old gap (round 1, minor 5) is still open.
- Faults described without steps to abuse them: yes.
- Report only, with counts and "Tests:" at the top: yes.

## Known limits

- The 24 probes ran on scratch databases and are not in the repository. The report says for each point whether it was shown or only read.
- The five open minors of round 1 were not tested again. The fix does not touch them.
- Not run: pgTAP (no migration).

## What is left

- Landing, by the orchestrator.
- A later round for the four new minors and for round 1's minors 3, 4, 5, 8 and 9. Number 9 needs a small migration.
- STATUS.md line to add when it lands: `pvwa: both round 1 majors closed and checked in round 2 (0 blockers, 0 majors). Open: 9 minors, see .review/pvwa-c2.md.`

## Founder said

nothing
