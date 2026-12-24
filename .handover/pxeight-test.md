# pxeight-test

Status: finished

Model: sonnet. Effort: medium.

## What changed

Two files added: this one and `.review/pxeight-test.md`. No code and no test.

## Tests run

On `origin/mac/pxeight-fix1` at `5d8be06a27e0bb0cef88912b86a48a61b9b8acda`. Count lines as printed:

```
API (18 files)   Test Files  18 passed (18)     Tests  266 passed (266)
Takes module     Test Files  11 passed (11)     Tests  154 passed (154)
Web              Test Files  222 passed (222)   Tests  2906 passed (2906)
Phone            Test Files  163 passed (163)   Tests  2507 passed | 2 skipped (2509)
Website          # tests 38   # pass 38   # fail 0
Backup           Result: 100 passed, 0 failed
```

Type checks for API, web and phone exited 0.

## Done when

1. API files, Takes module with `social`, upload, worker, privacy and kept-photos tests, type check: run, passed.
2. Web, all tests and type check: run, passed.
3. Phone, all tests and type check; website, all tests with `app-privacy`: run, passed (2 phone tests skipped, see the report).
4. Backup test: ran here, passed.
5. Counts in `.review/pxeight-test.md`: done. No failing test, so no comparison with `origin/main`.

## Known limits

- The database package's own test files were not run; the task did not name them.
- Website type check and lint were not run.
- The assigned branch name does not follow the repository's branch naming rule.

## What is left

Nothing for this task.
