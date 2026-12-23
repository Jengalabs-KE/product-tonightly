# pxrep2-dbtest

Status: finished
Ran as: sonnet, effort medium.

## What changed

Only `.review/pxrep2-dbtest.md` and this file. No product code. The merge with main was local and is not pushed.

## Tests

On `oracle/pxrep2` (5f9024355) merged with main (d08d1609e), database built from 148 migrations:

```
listings, parties, route-table      Test Files  3 passed (3)    Tests  72 passed (72)
takes: moderation, text-hold,
  trust, social                     Test Files  4 passed (4)    Tests  81 passed (81)
```

Type check: exit 0. Lint: exit 0. Per-file lines are in the review.

## Done when

- **Start from oracle/pxrep2 and merge main locally, merge not pushed: yes** (no conflicts).
- **listings, parties, Takes moderation, text-hold, trust, social and route-table with a database: yes, all pass.**
- **Type check and lint: yes, both exit 0.**
- **Review file with both shas, count lines and failures: yes.**
- **Each failure checked on plain main: yes.** The one failure (text-hold on a used database) happens on main too.

## Known limits

- The text-hold test depends on what is already in the database. Not fixed: this run changes no code.
- The assigned branch name names a vendor; land these two files under a neutral name (decision 146).

## What is left

Landing pxrep2. Optional small follow-ups: make the text-hold test independent of leftover rows, and let `scripts/db-start.sh` cope with a missing network.
