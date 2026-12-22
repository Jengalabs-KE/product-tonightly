# pl3-fix3-chk: independent check of the partner file importer

Status: finished

Ran as: sonnet, effort medium.

## What changed

- Added `.review/pl3-fix3-c1.md` (the check) and this hand-over. No code changed.

## Tests run (services/discovery, local merge of origin/main 94c1f241 and the fix branch 8eb3bb2d)

    whole suite, offline:                 1460 passed, 129 skipped in 23.15s
    whole suite, with local Postgres:     1588 passed, 1 skipped in 47.51s
    partner, partner feeds, adapters:     110 passed, 1 skipped in 0.77s

## Done when

- Blocker checked: yes, fixed.
- Major checked: yes, partly fixed (finding 1: a shared booking link still merges two events).
- Made-up partner file through a real city config to stored listing: yes, on a copy of `nairobi.toml`.
- Cases: two venues, no id column, changed start time, line break in a title, bad row, agreement missing or expired, two partner names: all tried. "Expired" cannot be recorded at all (finding 5).
- Source off in every city config: yes.
- Discovery tests on a local merge: yes, pass.
- Review written with the asked report lines: yes. 0 blockers, 2 majors, 4 minors.

## Known limits

- The Postgres server used stand-ins for sign-in, storage, realtime and vault. It is not the real stack.
- Ticket pages were treated as loading. No feed was read from a web address.
- Lint and types were not judged.
- The repo asks for `cloud/tonightly-<task>` branch names without a vendor name. The branch assigned to this session does not follow that; it was used as assigned.
- Test packages (PostGIS, pgvector) and the Postgres package source were installed in this container only.

## What is left

- Fix the two majors, then check again, before any partner source is switched on.
