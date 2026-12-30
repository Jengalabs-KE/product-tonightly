# pxwaoff2-chk3: check of pxwaoff2-fix2, round 3 of 4

Status: finished

Ran as: opus, effort high (as the brief sets it). Reviewed `ffb4a8eed`. Report only: no product code was changed.

**In short:** it may land: yes. Blockers 0, majors 1, minors 4. The report is `.review/pxwaoff2-r3.md`, with ready rows for OPEN-ITEMS.

- Major 1 and minors 1 to 4 of round 2 are closed.
- The one major is older than this work and is on `main` today: a venue's "off" on its page can be undone by an older message of its own that still waits. Nothing can set it off while WhatsApp is off. It must be repaired before WhatsApp is switched on. The repair is 12 lines and was tried.

## Founder said

(nothing)

## What changed

Only two files: `.review/pxwaoff2-r3.md` and this one.

## Tests run

```
The table of noes, in four parts                  Tests  4 + 4 + 8 + 3 passed (19), 673 lines right, 0 wrong
two-venues, forgotten, random-order, jobs-while-off   Tests  53 passed (53)
WhatsApp set, the other files                     Tests  98 passed (98)   and   Tests  81 passed (81)
Worker, consents, privacy, terms, hand-over       Test Files  12 passed (12)   Tests  224 passed (224)
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  934 passed (934)
```

- Types and lint of api and services/whatsapp: clean.
- New tests on the old source: red, with the builder's own counts.
- Own probe: 20 random starts, 2,880 checks on people and numbers, 3,200 booking requests.
- The tried repairs ran against the tests too; the counts are in the report.
- No GitHub workflow was run.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

See "Not checked" in the report. The main ones: the whole api test set, web and phone, and a real WhatsApp number.

## What is left

- For the one who lands it: put the five ready rows into `docs/OPEN-ITEMS.md`.
- Major 1, before WhatsApp is switched on. Round 4 could take it together with minor 1; both repairs are a few lines and were tried.
