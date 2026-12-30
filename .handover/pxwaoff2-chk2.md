# pxwaoff2-chk2: check of the repair, round 2

Status: finished

Ran as: opus, effort high.

## Founder said

(nothing)

## What changed

- Written: `.review/pxwaoff2-r2.md`, and this file. No code was changed. Report only.
- Reviewed: `b7a6ba3cc` against `3251e3940` and `origin/main` `08a821019`.

## Result

0 blockers, 1 major, 4 minors. May it land: **no, not yet**.

- **Repair first, minor 1:** with WhatsApp off, each deletion request leaves a job that nobody takes, and the health check then shows a late queue for good. It is new with this work. The fix is a few lines and was tried.
- **Major 1:** two venues on one number, one of them off. It is on `main` too, and nothing can set it off today. The fix was tried and fits in the same go, or it lands as a row.
- Majors 1 to 5 and minor 1 of round 1 are closed.

## Tests run

Only what the points of this check need. Local PostgreSQL 17 in Docker, databases built from all 169 migrations. No GitHub workflow was run.

```
The table, 410 lines                              Test Files  1 passed (1)     Tests  18 passed (18)
WhatsApp set, first half                          Test Files  7 passed (7)     Tests  104 passed (104)
WhatsApp set, second half                         Test Files  7 passed (7)     Tests  75 passed (75)
Worker, consents, clean-up, terms, hand-over,
privacy and deletion                              Test Files  11 passed (11)   Tests  135 passed (135)
services/whatsapp, whole                          Test Files  30 passed (30)   Tests  924 passed (924)
1:1 plan flow, with its SQL on a database         Test Files  6 passed (6)     Tests  53 passed (53)
```

The new tests on the old source were red. Ten guards taken out one at a time were each noticed. Counts are in the report.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

- The pretend host only. Tries of many hours were brought forward, not waited for.
- The web and phone Settings pages were read, not opened.
- The random-order probe ran with the 1:1 plan flow off.
- The health check was read, not run.

## Left

- Repair of minor 1, best together with major 1. Then a short check round.
- The ready rows for `docs/OPEN-ITEMS.md` are at the end of the report.
