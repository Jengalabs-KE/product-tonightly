# pxwalk1-chk3: short check of the one extra repair

Status: finished

Model and effort: the model the brief assigned, at the effort it set (high). Its name is not written here: this repository is public and its rules keep vendor and tool names out of files.

Reviewed: `f0f71e8a6` against `3faccf587` and `origin/main` at `d9959bbac`. Report: `.review/pxwalk1-r3.md`.

## Result

- Majors A and B are closed by their own triggers.
- One major is open. Main has it too, and worse; this repair did not cause it. In a big city, a list with "Can book", a price or a rating leaves out most matches and gives a whole number. A fix was tried and works; it needs a database migration.
- Two minors, both also on main.
- May it land: yes, with the row for that major added to `docs/OPEN-ITEMS.md`. The owner may decide otherwise.

## What changed

Only two files: this one and the report. No code was changed. `STATUS.md` was not changed: the brief asked for a report only.

## Tests run

The whole web app, with the size check:

```
 Test Files  243 passed (243)
      Tests  3188 passed (3188)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Two earlier starts of that run failed because the shared packages were not built yet on this machine (`165 failed | 78 passed (243)` and `162 failed | 81 passed (243)` test files). This was set-up, not the code.
- Search and page tests with the change: `Test Files  3 passed (3)`, `Tests  72 passed (72)`.
- The same without the change: `Test Files  2 failed | 1 passed (3)`, `Tests  12 failed | 60 passed (72)`.
- Type check and lint of the web app: both exit 0.
- Walks: 466 lists, twice (as the made-up city comes; with made-up ratings, tags and 170 club nights). Then smaller sets with late club nights and with 6,000 more places. Eight lists in a browser at 393 and 1440.
- Not run: the repository's database tests, browser test suite, other packages' tests.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The web and API servers, the local database and its host service were stopped.

## Known limits

- The open major was tried with made-up places. That the real city is big enough is from the counts in `STATUS.md`.
- `main` moved to `62f5eddc1` during the check. It merges without a conflict and touches no search file; the merged result was not tested.
- No real phone and no screen reader.

## What is left

- Landing, and the three ready rows at the end of the report.
- A task for the open major (a new migration and its test).
- The assigned branch names do not follow repository rule 8; land the work so that they do not reach main.
