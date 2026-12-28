# pxwaminor-rev: check of the small WhatsApp join fixes, round 1

Status: finished
Model and effort: as the brief set them (effort high). The model's name stays out of the repository.

## What changed

- `.review/pxwaminor-r1.md`: the report on `a91b315b7`. **0 blockers, 1 major (old cause), 7 minors. May it land: yes.**
- This note. No product file, no test and no row in `docs/OPEN-ITEMS.md` was changed. The rows are ready in the report.

## Tests

On the join with today's `main` (`27ffd33b4`), which is `a91b315b7` itself:

```
services/whatsapp, all                    Test Files  30 passed (30)   Tests  891 passed (891)
apps/api WhatsApp, database, part 1 of 4  Test Files  3 passed (3)     Tests  27 passed (27)
apps/api WhatsApp, database, part 2 of 4  Test Files  3 passed (3)     Tests  44 passed (44)
apps/api WhatsApp, database, part 3 of 4  Test Files  3 passed (3)     Tests  16 passed (16)
apps/api WhatsApp, database, part 4 of 4  Test Files  3 passed (3)     Tests  29 passed (29)
apps/api WhatsApp, test-offline, with SQL Test Files  6 passed (6)     Tests  53 passed (53)
services/agents, cost map                 Test Files  1 passed (1)     Tests  54 passed (54)
```

Type checks: `services/whatsapp` and `apps/api` clean. Lint of the changed folders: clean.
Trial messages and trial repairs ran in throw-away copies, which are removed.

## Done when

1. Small-letter codes: what is read as a code, what the person reads, what a wrong guess uses, other shapes: **answered**.
2. JOIN on a decided plan: who can read place and time, each kind of person and plan, a failed look at the plan: **answered**.
3. JOIN after "can't come": **answered**. They are in again, which is right. The answer does not say so.
4. Each new test without its repair, the named tests and type checks, with count lines: **done**.
5. Report pushed, no test running any more: **done**. The local database is stopped.

## Known limits

- The full repository suite was not run. No real WhatsApp message.
- The 1:1 plan flow (switched off) was covered only by its own tests.
- The two trial repairs were run against the JOIN and called-off tests only.

## What is left

- Finding 1 before WhatsApp is switched on: one line, tried.
- Findings 2 to 8 can follow. Finding 2 is one line too, tried.
- Copy the rows from the report into `docs/OPEN-ITEMS.md` at the landing.
