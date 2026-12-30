# pxwalk1-chk2: check round 2 of 2 of the repair

Status: finished

Model and effort: the model the brief assigned, at the effort it set (high). Its name is not written here: this repository is public and its rules keep vendor and product names out of files.

Reviewed: `3faccf587`, against `81cf3b786` and `origin/main` at `31dbdfcc9`. Report: `.review/pxwalk1-r2.md`.

## Answer

May it land: **no**, until two majors are mended. Blockers 0, majors 2, minors 3 (2 that main has too).

- **Major A:** with "Can book on Plansy", a price, a rating or a tag chip, the list ends after page 1 while most places were never shown (36 of 151 with the first). On some it says "There are no more results." The first check missed it.
- **Major B:** an empty page can say "There are more results." when only left-out bars and clubs are behind it. The words are new in the repair.
- The rest of round 1 is closed. The walks of the other lists showed no row twice and lost none.
- Fixes for both majors were tried and work: one changed line and one new line in `search/model.ts`, and a few words in `SearchView.tsx`. No code was pushed.

## What changed

Only two files: this one and `.review/pxwalk1-r2.md`.

## Tests run

The whole website app once, with the size check, with nothing beside it (`pnpm test` in `apps/web`):

```
 Test Files  236 passed (236)
      Tests  3155 passed (3155)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Type check and lint of `apps/web`: both exit 0.
- Search and page tests with the four source files put back: `Tests  12 failed | 56 passed (68)`, as they should.
- Search and page tests with both fixes tried: `Tests  6 failed | 61 passed (67)`. The six name the old words.
- Ranking tests without a database, with the root fix tried: `Tests  380 passed (380)`.
- Not run: database tests, the browser test suite, other packages, any workflow.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The servers, the database and its host service that this check started were stopped, and the trial copies removed.

## Known limits

- No real phone or screen reader. Map pictures did not load here; pins were counted.
- Tags, ratings, things to do and three live pages of places closed for good were added to the throwaway database by hand, because the made-up city has none.

## What is left

- This was the last round. The orchestrator decides: mend majors A and B (small, tried) and look at those two points again, or land with the ready rows in the report.
- The root of major A is in the search service and is on main too. It needs its own row even if the site is mended.
- The assigned branch names do not follow repo rule 8. Land the work so that the names do not reach main.
