# pxsearch2-fix1

Status: finished
Model and effort: the model named in the brief's head line, effort medium. No helpers. The exact model name is left out, as this repository names none.

## What changed

Start: `bba86359d` joined with main `f6747b16b`. One clash, `docs/OPEN-ITEMS.md`: main's rows stay, with this piece's words in "pxwalk1 round 2, C" and its new row on Explore's map. Its older row "pxwalk1 round 2, A" was dropped, as main closed it under "pxsearch1 round 1".

Phone app only:

- Major 1: when 48 things to do come back, the count has its "+" and the cut words stand under the things list.
- Major 2: the Takes feed's "Yours" goes on by the server's marker ("More Takes", and near the end), and keeps its place when the screen comes back.
- Major 3: "Show more" keeps its state by search. A new list starts clean, also when an old page fails late. A late page of an old search no longer replaces the new list's later pages.
- Minor 1: a slow page of old words no longer holds up the new list on Explore.
- Minor 2: the loop past empty pages stops once the search has changed.
- Minor 5: the cut words now say "This list goes no further." The website is unchanged.
- Minor 7: the test name in `search/__tests__/model.test.ts`.
- Minors 3, 4 and 6: rows in `docs/OPEN-ITEMS.md`.
- Closed there: "pxsearch1 round 2, major 1" and "pxsearch1 round 2, minor 2".

## Tests run

Search, Explore and Takes tests:

```
 Test Files  44 passed (44)
      Tests  484 passed (484)
```

The whole phone app, in halves:

```
 Test Files  104 passed (104)
      Tests  1476 passed (1476)

 Test Files  103 passed (103)
      Tests  1962 passed | 2 skipped (1964)
```

The new tests with the four source files as on `bba86359d` (only the new constant added, so the tests load):

```
 Test Files  3 failed (3)
      Tests  7 failed | 17 passed (24)
```

The 7 failures are the new tests. The eighth new test ("one short of a full answer is the whole list") is a control and passes both ways. No older test was weakened.

Cost-map test (`node scripts/cost-map-check.mjs`):

```
 Test Files  1 passed (1)
      Tests  54 passed (54)
```

`typecheck` and `lint` for the phone app: no error. Not run: server, package and website tests (nothing there changed). No GitHub Actions. No test is still running.

## Done when

- 1 to 4 are done: yes. One part of minor 7 is left, see below.
- The counts are in this file: yes.
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- The head comment of `apps/api/test/search-phone-pages.test.ts` still says that the phone skips by the rows it holds. It is a server file, and this task allows none.
- Things to do past 48 still cannot be reached: the server's list cannot skip rows.
- Not tried on a real phone or in a browser.
- The assigned branch name does not follow the repository's rule for branch names. It was used as assigned.

## What is left

- Landing by the orchestrator.
- The one comment above, with the next change to the server's tests.
