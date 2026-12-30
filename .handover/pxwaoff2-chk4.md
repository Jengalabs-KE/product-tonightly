# pxwaoff2-chk4: check of pxwaoff2-fix3, round 4, the last

Status: finished

Ran as: opus, effort high (as the brief sets it). Report only. WhatsApp stayed off; the pretend host, made-up data and local throw-away databases only.

**In short:** `.review/pxwaoff2-r4.md`. It may land: **yes**. 0 blockers, 2 majors, 3 minors. Both majors are on `main` today and can not act while WhatsApp is off. They must be repaired before it is switched on. A repair for both was tried, about 8 lines.

## Founder said

(nothing)

## What changed

- `.review/pxwaoff2-r4.md`: the report, with ready rows for `docs/OPEN-ITEMS.md`.
- This hand-over. No code, no test and no other document was touched.

## Tests run

Only what the points of this check need. No GitHub workflow was run.

```
The table of noes, people (4 parts)               Tests  4 passed | 15 skipped (19), each
The table of noes, venues                         Tests  3 passed | 16 skipped (19)
WhatsApp set, the other files, 4 parts            Tests  53, 69, 48 and 79 passed, none failed
random-order, two other starts                    Tests  2 passed (2), each
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  935 passed (935)
New tests on round 3's code (red, as they should) Tests  14 failed | 35 passed (49); 2 failed | 2 passed (4);
                                                         2 failed | 1 passed | 16 skipped (19); 1 failed | 9 passed (10)
```

Own probe: 48 random starts, 6,000 requests to venues, 3,000 checks of people. Nothing went out after a no. Types and lint are clean for what changed.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local databases are stopped.

The four points of the brief:

1. Major 1 and minors 1, 2 and 4 of round 3: closed, by their triggers, with one venue, two on a number, and a person's own number.
2. The probe with random orders: 48 starts, nothing sent after a no, none lost, no yes made up, no false "off", no request twice or lost, no job left.
3. What acts while WhatsApp is off: nothing of these last changes.
4. New tests red without their change: yes. Older ones weaker: none. Switches off, no database step, nothing more deleted: yes.

## Known limits

- The random orders do not reach the two majors. They were found by reading and tried one by one.
- See "Not checked" in the report: no real phone or host, and not the whole api test set.

## Left

- The orchestrator: land `8e0cdfa37`, and put the five rows of the report into `docs/OPEN-ITEMS.md`.
- Repair majors 1 and 2 before WhatsApp is switched on, and major 1 before the venue terms are final.
