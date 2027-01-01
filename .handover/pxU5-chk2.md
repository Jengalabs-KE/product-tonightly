# pxU5-chk2: check of pxU5-fix1, round 2 of 2

Status: finished
Model and effort: opus, high
Branch: claude/product-tonightly-review-8brtc0. Report: `.review/pxU5-r2.md`.

**May 5b8743b0f land: yes.** Blockers 0, majors 1 (on main too, not from this change), minors 3.

## What changed

Only this file and the report. No code. Trials were made in throw-away copies, now removed.

## Tests run

The changed tests and their neighbours, types and lint of the changed files, and two probes of our own (the card lines with the server's own functions; the code page with a refused, slow, repeated and mixed new code).

```
web    Test Files  14 passed (14)   Tests  373 passed (373)
phone  Test Files  2 passed (2)     Tests  35 passed (35)
site   tests 30, pass 30, fail 0
without the change
web    Test Files  5 failed | 1 passed (6)   Tests  21 failed | 154 passed (175)
phone  Test Files  2 failed (2)              Tests  2 failed | 33 passed (35)
with the tried fix of major 1
web    Test Files  13 passed (13)   Tests  278 passed (278)
```

Our probe of the code page: 9 of 11 passed. The two red ones are minor 1 of the report (an answer without words shows as "HTTP 502").

## Done when

- Point 1, majors 1 and 2 with their near forms: done, both closed. One near form in the other button is major 1 of this round.
- Point 2, the minors called closed: done, all five are.
- Point 3, the join and the privacy page: done, right.
- Point 4, nothing else changed, tests: done.
- The report is pushed: yes, with this file.
- No test runs any more: yes.

## Known limits

No browser, no phone, no real server or database. The whole suites were not run again. See "Not checked" in the report.

## What is left

- The four rows at the end of the report go into `docs/OPEN-ITEMS.md`; they are not put there by this check.
- Landing this commit lands pxL2 and its database step too, as main does not have it yet.
