# pxwalk1-rev: check of pxwalk1, round 1 of 2

Status: finished

Model and effort: the model the brief assigned, at high effort. Its name is not written here, because this repository is public and its rules keep vendor and product names out of files.

Reviewed commit: 81cf3b786, against main at e3e7d0d6f.

## Result

- Blockers 0, majors 1, minors 6. **May it land: no**, until major 1 is mended.
- Major 1: on Search and the map, later pages of a list can give wrong numbers ("34+ results", then "Results 49 to 87"). They can also say "There are no more results." when there are more. The fix is about five lines in one file and was tried.
- The table is true: all five earlier majors are closed, the mended minors are mended, and every finding left has its row.

## What changed

Two files, both papers: `.review/pxwalk1-r1.md` and this one. No code was changed.

## Tests run

The whole website app once, with the size check, alone:

```
 Test Files  236 passed (236)
      Tests  3144 passed (3144)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Type check and lint of the website app, once each: exit 0.
- The new tests on main's code: `Tests  24 failed | 2 passed (26)`. The two test a new piece main does not have.
- Two database tests, for M2 and M4: `Tests  8 passed (8)` and `Tests  1 passed (1)`.
- Search tests with the fix for major 1 tried: `Tests  1 failed | 44 passed (45)`. The one names the old wording.

## Done when

- The report is pushed: yes, `.review/pxwalk1-r1.md`.
- No test runs any more: yes. The servers and the local database started for this check are stopped.

## Known limits

- No real phone and no real screen reader. Map pictures did not load here; pins were counted.
- The empty page in major 1 was made with 170 added made-up club nights. The wrong numbers show without them.

## What is left

- Mend major 1, best with minors 1 to 4 in the same fix, then round 2.
- Rows for `docs/OPEN-ITEMS.md` are ready at the end of the report. That file was not changed.
- The branch names do not follow repo rule 8. Land the work so that they do not reach main.
