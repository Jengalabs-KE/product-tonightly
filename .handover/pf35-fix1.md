# pf35-fix1: whole-journey tests, fix round

Status: finished

Model: as named in the brief. Effort: medium. Started from the pf35 build branch with `origin/main` (e6318315) merged in.

## For the orchestrator

- **Landing.** The assigned branch does not follow the naming rule, and the merge commits carry its name. As pf35 asked: do not fast-forward; cherry-pick the `pf35:` commits, then the `pf35-fix1` commits, oldest first, and leave the merge commits out.
- **One change differs from the brief (the old-name test).** Line 71 of `apps/web/scripts/first-screen-replies.json` is not a visible string. It is the key of the rating field the API sends, and `toRatings` in `apps/web/app/(consumer)/_lib/takes.ts` reads exactly that name. Renaming it would drop the ratings from the place page that the first-screen check measures, so it would measure a lighter page than people get. I kept the key and allowed it for that one file in `tests/unit/visible-name.test.ts`.

## How each finding was closed

1. **F2 is fixed on main.** Its case is deleted. `groups.journey.ts` now taps "Booked it? Save it here" and checks it lands on the booking page. F2 is out of the README and `.handover/pf35.md`.
2. **Table size.** Before typing over it, the journey checks that the WhatsApp message and "How many" both show `goingCount(plan.id).accounts`. A comment says this becomes `going` when guests are counted.
3. **Lost guest votes.** `guestVotes` waits for each `/vote` reply, checks it is OK, then saves the name, reloads and checks every mark.
4. **Servers left behind.** Each of the two servers writes its process id. A trap in `run.sh` stops those two only, and only while the id is still one of ours.
5. **Ports.** `run.sh` checks 5186 and 5188 before the database and the build.
6. **Model settings.** The config sets every `TILLY_*` setting found in the caller's shell to blank for the API.
7. **Browser path.** The config takes `PW_CHROMIUM`, as the guest browser tests do.
8. **`.next`.** The README says the run writes its own build into `apps/web/.next`.
9. **Longer waits.** Expect 30 s, action 40 s, page load 60 s, one test 360 s, server start 120 s, sign-in code 30 s, fault checks 10 s. The brief did not give figures; these are my choice.

## Checks that the new checks catch failures

Each break was temporary and is not committed.

- Guest vote route answering 500: the group of 3 failed with "Akinyi's In on Journey Acacia was saved".
- "How many" with one account holder left out: the group of 3 failed, `Expected: "2"`, `Received: "1"`.
- Something listening on 5188: the run stopped at once with "Port 5188 is in use".
- Test runner killed with `kill -9` mid-run: both servers stopped and both ports were free.

## Tests run

The journey on the final code, fresh database and web build:

```
Built tonightly_journey_test from 128 migrations.
Running 16 tests using 4 workers
  16 passed (1.7m)
```

"16 passed" is the 6 journeys passing and the 10 fault cases failing as expected.

The `tests` package: type check and lint clean. Its unit tests:

```
 Test Files  26 passed (26)
      Tests  394 passed | 4 expected fail | 48 todo (446)
```

The web first-screen check:

```
First screens: 58 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000/booking at 299.3 KB.
```

No other tests were run.

## Done when

- **Findings 1 to 3 (major):** closed, above.
- **Minors 4 to 9:** closed, above.
- **Old-name test passes on this branch:** yes, by the allowance described above, not by renaming.
- **Journey run once and the tests package:** yes.

## Known limits

- The review itself was not in the repository; I worked from the brief's summary of it.
- The booking page's first screen is 299.3 KB against a limit of 300 KB.
- `guestPicks` (Simply decide) still trusts the marked state; the brief named `guestVotes` only.
- The trap cannot help if `run.sh` itself is killed with `kill -9`.
- In this container the local database needed its Docker network made by hand, as in pf35. `scripts/db-start.sh` is not changed.

## What is left

Nothing for this round. The product faults F1 and F3 to F9 are not fixed.
