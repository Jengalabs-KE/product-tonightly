# pxrows4: small open rows of the last checks, and test repairs

Status: finished
Started from `origin/main` `00cdd2d45`. Not merged, no pull request.

## What changed

**Search answers (the only app code).** `services/agents/src/finder/router.ts`: an answer is no longer kept for others when a limit of one person's own (today's web searches, or the month) left a step out, or when they left before a deep search that is switched on. The company's own budget stop is as it was. The deep search stays off. No words changed.

**Test repairs, each with its cause.**

| Row | Cause | Mend |
| --- | --- | --- |
| Seven first taps, `screens.test.tsx` (6) and `takenBack.test.tsx` (1) | A button is drawn as free one step before it takes a tap | `wired()`, the project's own helper, after the existing wait |
| pxneeds round 2 #5, `pf27fix.test.tsx` | The same, on a second tap | `wired()` |
| Used database: `order-and-crash`, `consent-race` | The tests counted rows of the whole database; waiting jobs of earlier runs failed and dropped the gateway mid-test; the pretend host numbers its messages from 1 in every file, so a new message was written over an old one | Own job names and rows; `waEnv` clears waiting WhatsApp jobs and starts the message numbers from the clock |

No expectation was changed, taken out or made weaker. No wait was made longer.

**Closed already, taken out, not built again.**

| Row | Why |
| --- | --- |
| pxthatsme check #2 | The dinner is made at a set hour (`dinnerToday`) |
| pxtworeds read | `olderPlan` reads the clock once |
| merge seat, 23 Dec joined run | The test already waits for the trip line |
| walk, staff console B3, M2, M4 | "Add someone" by work email, the swap and the staff names are on the pages, with tests that pass |

`STATUS.md`: "Five second taps" is now six.

## Changed words, for the owner

None. No app or web words changed.

## Tests run

New agents tests, each red without its change:

    router as on main          Tests  4 failed | 28 passed (32)
    deep search's look removed Tests  1 failed | 31 passed (32)
    with the change            Tests  32 passed (32)

Phone repairs: with React's after-drawing work run late (temporary files, not committed), the composer taps were red (6, with 30 ms), `takenBack` red (120 ms), `pf27fix` red (30 and 100 ms). All green after the mend at the same delay.

At the end:

    whole phone app, once      Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
    services/agents, whole     Test Files  61 passed (61)     Tests  2907 passed (2907)
    types: phone, agents, API  exit 0
    lint: phone, agents, API   exit 0

API, on a local database. The made-up hour is the city's clock moved in the test database (and the offset in `plans-late-close`, not committed):

    WhatsApp set, fresh database            Tests  127 passed (127)
    WhatsApp set, used database, 6 in a row Tests  127 passed (127) each time
    WhatsApp set at 17:00                   Tests  2 failed | 125 passed (127)
    WhatsApp set at 23:00                   Tests  1 failed | 126 passed (127)
    the same two hours without this work    the same 2 and 1 failed
    plans-late-close at 17, 18, 19, 23      Tests  37 passed (37) each time
    plans-late-close with the old dinner, at 18   Tests  10 failed | 27 passed (37)
    console: staff-names (unit)             Tests  2 passed (2)
    console: pwfix-staffadd, takedowns (db) Tests  19 passed (19)

The red ones at 17:00 and 23:00 are in `notify-outbox.test.ts` and `plan-flow.test.ts`, which this work did not edit.

Not run: web, the rest of the API tests, contracts, database (pgTAP) tests. No GitHub workflow.

## Done when

- Every row is closed with its test, or named as left: yes.
- The counts are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- One composer test ("Visited") is still red with a lag of 120 ms or more, four times what showed the rows. It reads the page straight after a tap; it is not a first tap. Green at 30 and 60 ms. Not mended.
- The forced delays and the moved clock are not in the repository.
- Put right at the landing: the two kinds of search answer are kept apart. The true limit is row #2 of the check, before the deep search is switched on.

## What is left

- Landing.
- Put right at the landing: the row on WhatsApp tests by the hour is out. They were red only because the city's time zone alone was moved (check, finding 4).
