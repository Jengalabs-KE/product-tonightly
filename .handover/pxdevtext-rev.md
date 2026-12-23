# pxdevtext-rev: first review of PXDEVTEXT

Status: finished

Model and effort: the model the brief assigned, effort high. The model is not named here, because the brief says no AI tool is named in any file.

## Result

Blockers 0, majors 0, minors 1. Tests: pass. All three musts are met. The report is `.review/pxdevtext-r1.md`.

## What changed

Only two files: the report and this hand-over. No product code changed. The local merge was not pushed.

## Tests run

```
web, part 1:        Tests  1097 passed (1097)
web, part 2:        Tests  1061 passed (1061)
API sign-in, db:    Tests  90 passed (90)
new file, old code: Tests  7 failed | 2 passed (9)
```

- Type check of web and API: exit 0. Lint of the changed files: exit 0.
- First screens: `62 measured, 0 over 300.0 KB; biggest /plans/... at 299.9 KB.`
- Web part 2 first gave `1 failed | 1060 passed (1061)`, on a busy machine. The test is older and waits a fixed short time. It passed on every later run.
- 7 of the 90 API tests were my own scratch checks. They were deleted after the run.
- An early round of web and API runs does not count: the shared packages were not built yet.

## Done when

The brief has no "Done when" list. Its task, line by line:

- Read the hand-over and the task: done. The task is described only in the builder's hand-over.
- Reviewed as merged with main, merge not pushed: done.
- No shared sign-in limit when storage is blocked: met, shown.
- The limit holds against one person trying many times: met, shown.
- Nothing more that identifies a device is kept: met, shown.
- Diff tests and type checks: done, pass.
- No steps to abuse anything: none written.
- Report with the counts at the top: done.

## Known limits

- The database was Postgres with small stand-ins for the parts the full stack adds. The sign-in limits use none of them.
- The real browser check was in Chromium only.
- The rest of the API database tests were not run, because no API file changed.

## What is left

- Optional: the one API test in finding 1.
- Rename the branches at merge (decision 146).
