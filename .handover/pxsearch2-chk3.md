# pxsearch2-chk3: short check of pxsearch2-fix2, the last

Status: finished

Model and effort: as the brief's head line asks, effort high. No helpers. The exact model name is left out, as this repository names none.

Result: **it may land: yes.** 0 blockers, 0 majors, 3 minors. The report is `.review/pxsearch2-r3.md`.

**For the orchestrator:**
- The builder could not find Nilay's yes to list 169 on record. Please check it before you land this.
- One row is a major by this check's rule, but it is on main and in a file this change does not touch: on a place's Takes, a late failure of one tab is said under the other.

## What changed

Only two files: the report and this hand-over. No code. The ready rows for `docs/OPEN-ITEMS.md` are in the report; they were not put in.

## Tests run

At `e5a71710a`:

```
Phone: search, Explore, Takes, Seen, Activity
 Test Files  52 passed (52)
      Tests  534 passed (534)
Phone: Me, thing, place
 Test Files  23 passed (23)
      Tests  411 passed (411)
Server: activities, advisories, under 18, route table, coverage, cost map
 Test Files  6 passed (6)
      Tests  61 passed (61)
Website: search, Explore, activities
 Test Files  14 passed (14)
      Tests  284 passed (284)
Contracts
 Test Files  30 passed (30)
      Tests  379 passed (379)
```

The checker's own random orders: Search 140, Explore 110, Takes 140. 390 in all, 0 red.

New tests on the code before the change, all red as they should be:

```
Phone              Tests  9 failed | 24 passed (33)
Phone, random      Tests  3 failed (3)
Website            Tests  1 failed | 26 passed (27)
Server             Tests  1 failed | 11 passed (12)
```

Types and lint of what changed: no error.

## Done when

- 1, majors 1 to 3 and row A, their triggers and three near forms each: done, all right.
- 2, at least 300 random orders over Search, Explore and both tabs of Takes: done, 390.
- 3, the API: done. An old app is served as before; the field is right at 47, 48, 49 and with a hidden area.
- 4, new tests red without their change: done.
- The report is pushed: done, with this commit.
- No test runs any more: done. The throw-away database and the copies of the code are gone.

## Known limits

- No real phone or browser. Other gaps are under "Not checked" in the report.
- 2 of the first 140 Search orders were red by a fault in the checker's driver. It was put right and all 140 were run again.

## What is left

- Nilay's yes to list 169, if it is not on record.
- The five ready rows, for the orchestrator to put in.
