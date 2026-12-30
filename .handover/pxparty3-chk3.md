# pxparty3-chk3: hand-over

Status: finished

Ran as: opus, effort high, as set in the brief. Kind: review, report only. Reviewed: the second repair of the parties at 2fa1ccec5, against 513256350 and main at c4c1100f9.

## Result

May it land: **yes**. Blockers 0, majors 0, minors 1. The report is `.review/pxparty3-r3.md`.

## What changed

Two files: this one and the report. No code.

## Tests run

| What | Count line |
| --- | --- |
| API, `parties/held-news` (with its 300 random orders) | `Tests  15 passed (15)` |
| API, `parties/places-stay`, `off` | `Tests  40 passed (40)` |
| API, `parties/parties`, `let-in`, `privacy` | `Tests  57 passed (57)` |
| API, `parties/f8-flow` | `Tests  2 passed (2)` |
| API, `contract/pxblock-places`, `contract/privacy`, `test/privacy` | `Tests  86 passed (86)` |
| API, `contract/plsblock` | `Tests  20 passed (20)` |
| API, `takes/test/moderation`, `test/admin` | `Tests  126 passed (126)` |
| Notices, without a database | `Tests  325 passed (325)` |
| Own near forms | `Tests  15 passed (15)` |
| Own privacy pairs and time | `Tests  33 passed (33)` |
| Own reports of what a guest wrote | `Tests  2 passed (2)` |
| Own random orders | 490 orders: 0 too many let in, 0 wrong beliefs, 0 seen or heard too much |

Types and lint of the API: passed.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. The database and the copies used here are stopped and removed.
- Question 1, findings 1 to 4 by their own trigger and three near forms: yes, all closed.
- Question 2, at least 300 random orders: yes, 490.

## Known limits

- No browser or phone was opened. The web and phone tests were not run, as the repair changes none of their files.
- The random orders and the near forms are not in the repository.
- List 141, the owner's yes to this repair, is not in the repository, so it was not checked.
- The branch this session was assigned does not follow the repository's naming rule. It was used as assigned.

## What is left

- The one row for docs/OPEN-ITEMS.md, ready in the report.
- Landing, by the orchestrator.
