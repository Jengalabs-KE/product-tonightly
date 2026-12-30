# pxsearch2-chk2

Status: finished
Model and effort: the model named in the brief's head line, effort high as the brief set. No helpers. The exact model name is left out, as this repository names none.

## Result

May it land: **no**. Blockers 0, majors 3, minors 1. The report is `.review/pxsearch2-r2.md`.

- The three majors of round 1 are mended by their own triggers.
- New with this change: Search can lose a page of rows in the middle when a late page comes in after the list was left and opened again, and the count then reads as whole.
- New with this change: a failed page of "Yours" is said under "Friends".
- On main too, and only the server can mend it: the "+" on things to do is lost when one of the first 48 is in a hidden area. It can stay a row if the orchestrator agrees.
- The first two have a fix of a few lines each. Both were tried in a scratch copy with the checker's probes, and are described in the report. Nothing of them is on this branch.
- One more fault, in the Friends feed, is on main too and not touched by this change: a ready row.

## What changed

Only `.review/pxsearch2-r2.md` and this file. Report only: no code.

## Tests run

Search, Explore, Takes, Seen and Activity at `22a8a321b`, in two halves:

```
 Test Files  24 passed (24)
      Tests  231 passed (231)

 Test Files  23 passed (23)
      Tests  283 passed (283)
```

The three changed test files with the sources of `bba86359d` (7 new tests red, as they should be):

```
 Test Files  3 failed (3)
      Tests  7 failed | 17 passed (24)
```

`tsc --noEmit` for the phone app and `eslint` on the changed parts: no error.

The checker's own probes: the sizes asked for, and 100 random orders each for Search, Explore and Takes, with 100 more for Search weighted to late pages. Their results are in the report.

## Done when

- Point 1, the three majors by their own triggers: done.
- Point 2, the lists by size (things to do 0, 1, 48, 49, 120; Takes 30, 31, 75): done.
- Point 3, 100 random orders: done, on each of the three screens.
- Point 4, new tests red without their change, older ones none weaker: done.
- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- Stand-in answers in the test environment. No real phone, browser, server or database.
- The random orders did not meet the first major by themselves; it was found by reading and then tried.
- The 44 lists of round 1 were not walked again on a database.
- The assigned branch name does not follow the repository's rule for branch names. It was used as assigned.

## What is left

- Mend majors 1 and 2, each with its own test.
- Decide whether major 3 stays a row.
- Add the ready rows to `docs/OPEN-ITEMS.md`.
