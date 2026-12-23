# pf35b-rev: first review of the organiser booking flow

Status: finished

Run as: the model named on the brief's Model line, effort high (model names are not written into repo files). No helpers or sub-sessions.

## In short

Not ready to land: 0 blockers, 1 major, 6 minors. The report is `.review/pf35b-r1.md`.

The major: when a tap on the booking page saves nothing, the reason shows above the screen, so the organiser sees nothing happen. `main` does not have this. A two-line fix was tried on a local copy and works; it is described in the report and is not on any branch.

## What changed

Two files: `.review/pf35b-r1.md` and this one. No product code. The local merge was not pushed.

## Tests run

On the merge with `origin/main` `1a34c5bd4`:

```
Web            Tests  2534 passed (2534)
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.
Agents         Tests  2377 passed (2377)
Tests package  Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
Journey        17 passed (1.4m)
API, 4 parts   Tests  504 passed | 1 expected fail (505)
               Tests  370 passed | 5 expected fail (375)
               Tests  1 failed | 503 passed | 4 expected fail (508)
               Tests  508 passed (508)
API modules    ask 118, takes 143, whatsapp 82, advisory 39, consents 31, editorial 6, freshness 20, seen 20: all passed
               whatsapp offline: 29 passed (29) with a scratch database
```

Type checks of web, API, agents and tests: clean. Both failures are the same on `main` alone.

`main` moved to `f8a1fbb11`. There: merge clean, web `Tests  2534 passed (2534)`, web type check clean, first screens 0 over. The API suite was not run again.

## Done when

- **Hand-over and the task it names read:** yes. The brief itself is not in the repository; I used the build's hand-over and the fault list in `.handover/pf35.md`.
- **Merged locally with `origin/main`, not pushed:** yes, `1a34c5bd438a3c882160a0659b633ad677c3f336`.
- **All tests of each changed package:** yes (web, agents, tests, and the browser journey).
- **All API module tests with their own settings:** yes, all nine, and the API's main suite.
- **Type checks and the first-screen check:** yes.
- **Report only, with counts and "Tests:" at the top:** yes.

## Known limits

- Not tried on a real phone. Screen positions are from a browser at phone and laptop sizes.
- The API suite ran on `1a34c5bd4`, not on the newest `main`.

## What is left

A fix round for finding 1 (and finding 2, which is small), then a second check.
