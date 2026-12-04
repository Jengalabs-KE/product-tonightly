Check: 2
Fixed: 2
Still open: 1
Tests: not run
1. [major] apps/api/src/modules/plans/notices.ts:199 (draft, from reading; probes to follow) Round 2 finding 1 is only half fixed. The gathering delay is fixed at 60 s from the FIRST place and does not slide: `enqueue` drops a second place's job under the same key, so the run time never moves. Places added at a normal phone pace (say 0 s, 40 s, 80 s) give one notice for the first two at 60 s, and the third waits for the 30-minute window: two notices. Fix: slide the gathering job (on conflict, move `run_at` to now + delay, capped), and test with places spaced past the minute.

Draft. Probes and tests still to run.
