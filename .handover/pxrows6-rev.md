# pxrows6-rev hand-over: check of pxrows6, round 1 of 1

Status: finished
Model and effort: as the brief set them; named in the session's closing message, not here (this repository is public).

## What changed

Two papers only: `.review/pxrows6-r1.md` and this one. No code, no fix.

Result: 0 blockers, 0 majors, 3 minors. May it land: yes. Finding 1 is a rare case of a message in the quiet hours, behind a setting that is off; its fix was tried. Whoever lands it may want to take it along.

## Tests run

    WhatsApp set, fresh database         Test Files  12 passed (12)   Tests  142 passed (142)
    the four phone files                 Test Files  4 passed (4)     Tests  205 passed (205)
    services/agents, whole               Test Files  61 passed (61)   Tests  2913 passed (2913)
    services/whatsapp, whole             Test Files  30 passed (30)   Tests  917 passed (917)
    services/notify, unit                Test Files  18 passed (18)   Tests  292 passed (292)
    my own, WhatsApp worker              Tests  4 passed (4), 7 passed (7), 4 passed (4)
    my own, finder                       Tests  34 passed (34)
    types: API, phone, agents, notify, services/whatsapp    exit 0
    lint: the ten changed code files                        exit 0

Also: the four phone files with a forced delay, here and on main, and one break in the app at a time. The counts are in the report. No GitHub workflow was run.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database and the working copies are gone.

## Known limits

- Not run: the whole phone app, services/notify on a database, web, console, the rest of the API tests, contracts, the database's own tests.
- Main's night tests were run with a delay of 30 ms only.
- `scripts/db-start.sh` stops at its first step here, on a machine that never had the stack: this Docker version answers with an empty line before "missing". I made the network by hand, then the script worked. Outside this task, not in the rows.

## What is left

- Landing, with the three new rows in `docs/OPEN-ITEMS.md` and a line in `STATUS.md`.
