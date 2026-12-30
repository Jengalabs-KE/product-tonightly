# pxU1-rev: check of pxU1, round 1

Status: finished
Run as: model opus, effort high.
Branch: the one this session was given. Nothing on main, no pull request, no workflow started.

## What changed

Two files: `.review/pxU1-r1.md` (the report) and this one. No code was changed.

Result: blockers 0, majors 6 (five new, one on main too), minors 15. May it land: no.

## Tests run

All on the reviewed commit 7dc144644, unless it says otherwise.

The whole web app, once:

```
 Test Files  252 passed (252)
      Tests  3357 passed (3357)
```

Its size check, once:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /plans at 298.4 KB.
```

The five new test files on the starting point 1b59547b0, to see them red:

```
 Test Files  5 failed (5)
      Tests  24 failed | 6 passed (30)
```

In a throwaway copy, with the tried repairs: the tests of the plan and night folders and the types. The types are clean. The tests that ask for the words as they are now went red, as expected.

By hand and by script in a real browser: both builds side by side, with a local database and made-up people.

## Done when

- The report is pushed: yes, `.review/pxU1-r1.md`.
- No test runs any more: yes. The sites, the API, the worker and the database I started are stopped.

## Known limits

- "Not checked" in the report lists what I did not look at.
- The safety points are in the report by page and severity only. The detail is in the closing message.
- `origin/main` was at ac1681562 when I looked. The starting point of the piece was not on it yet.

## What is left

- The repair of majors 1 to 5, then round 2.
- The rows at the end of the report, for docs/OPEN-ITEMS.md.
