# pf35fm-rev: first review of pf35fm (lock lines)

Status: finished

Model: as named in the brief. Effort: high.
Reviewed: the pf35fm branch (`guest-link-lock-messages-gbnt6m`) at `a85283041`, merged locally with `main` at `ce05c6e89`, then its commit again on `main` at `ff1ab6e55`. Neither merge was pushed.

## Result

Not ready: 0 blockers, 1 major, 7 minors. The full report is `.review/pf35fm-r1.md`.

- Link page: closed. It is right when the timer locks (seen in a browser).
- "Nobody voted" when people did: closed for a place ruled out by a limit or a Can't. Still said after "Not this one" in "Simply decide", after a turned-down place and a limit together, and after a friend takes their place back.
- Privacy: nothing names whose limit it was, or what kind.

## What changed

Only two files: `.review/pf35fm-r1.md` and this one. No code. The trial fix, the test probes and the journey helper edit stayed in local copies and were not committed.

## Tests run

On `ff1ab6e55` with the pf35fm commit:

```
Web, whole package
 Test Files  145 passed (145)
      Tests  2241 passed (2241)
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
API, whole package, in 3 parts
      Tests  2 failed | 653 passed (655)
      Tests  2 failed | 539 passed | 9 expected fail (550)
      Tests  1 failed | 544 passed | 1 expected fail (546)
```

On `ce05c6e89` merged with the branch:

```
API, whole package, in 3 parts
      Tests  531 passed | 1 expected fail (532)
      Tests  540 passed | 9 expected fail (549)
      Tests  2 failed | 624 passed (626)
Phone, whole package
      Tests  1959 passed | 2 skipped (1961)
Tests package
      Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
Journey, with the helper edit
  18 passed (2.1m)
```

No failure comes from this branch. 5 tests and the `tests` type check fail the same way on `main` alone. The others passed when run again alone or on a fresh database. The report names each one.
Type checks: api, web and mobile clean.

## Done when

- Both faults closed: the first yes, the second partly (major 1).
- Every lock line true on web, phone and the link page: no. Link page yes; web and phone no (major 1, minors 2 and 3).
- Nothing reveals whose limit ruled a place out: yes. In a plan of two it can be worked out (minor 4).
- All tests of each changed package, type checks and the web first-screen check run: yes.
- Report only, in `.review/pf35fm-r1.md`, with the counts and "Tests:" at the top: yes.

## Known limits

- No real phone. Phone results are from its screen tests.
- "Not this one" was sent as the button's own request, not tapped.

## What is left

- A fix for major 1. The report has a small one that I tried: it gives the right line in every case.
- Landing: `main` already holds pf35f, so pick only `a85283041`. Merging the whole branch conflicts.
- For whoever owns them: the 5 tests and the type check that fail on `main`, and the journey's sign-up helper.
