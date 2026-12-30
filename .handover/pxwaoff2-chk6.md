# pxwaoff2-chk6: short check of the last repair

Status: finished

Ran as: the model and the effort the brief sets (effort high). Branch: `claude/product-tonightly-review-n1nqmm`. WhatsApp stayed off; the pretend host only, with made-up people, venues and numbers.

**In short:** `c4b5bb05c` may land: yes. The major of round 5 is closed, and so are its minors 1, 3 and 4. Minor 2 is closed in the code; its SQL half has its row. The repair broke and opened nothing that was found. Two older, narrow majors came up, both on `main` too. They need rows and a repair before WhatsApp is switched on.

The report: `.review/pxwaoff2-r6.md`.

## Founder said

(nothing)

## What changed

Two files are new: the report and this hand-over. No code, no test, no settings. `docs/OPEN-ITEMS.md` is not changed; the ready rows are in the report.

## Tests run

All on `c4b5bb05c`, each part on its own copy of a fresh database from all 171 migrations.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  952 passed (952)
API, WhatsApp: all 21 test files, in parts        Tests  19 + 56 + 39 + 74 + 7 + 19 + 86 + 67 passed (367)
The checker's random orders                       Tests  96 passed (96)
```

Types and lint of `services/whatsapp` and of the WhatsApp part of `api`: clean (types: the whole `api`). The counts file by file, the runs on the older source and the runs with the tried fixes are in the report.

Not run: the rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests, the bundle. The report has the whole list.

## Done when

| Asked | Now |
| --- | --- |
| 1. The major and each minor called closed, by its own trigger | Yes. Minor 2's SQL half is open, as the builder says |
| 2. Did the repair break or open anything | No |
| At least 80 random orders, half at noon, half at the true time | Yes: 96, 48 and 48 |
| The report is pushed | Yes |
| No test runs any more | Yes. The local database and the service it ran on are stopped |

## Known limits

1. The two majors go by the measure of the brief ("a message after a no"). Both need a job that waits or is tried again at the wrong moment.
2. The fix for major 1 was tried and holds. The fix for major 2 was not tried.
3. `main` has moved to `f0d22ad67` since. The join has one conflict, in `STATUS.md`. No test ran on that join.

## Left

- Land `c4b5bb05c`, with the conflict in `STATUS.md` settled.
- Put the three ready rows into `docs/OPEN-ITEMS.md`.
- Repair both majors before WhatsApp is switched on.
