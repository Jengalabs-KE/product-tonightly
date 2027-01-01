# pxU5-chk3: check of pxU5-fix2

Status: finished
Ran as: the model and effort named in the brief (effort: high). No helpers.

## What changed

Only two files: this one and the report, `.review/pxU5-r3.md`. No code.

Result: 0 blockers, 0 majors, 4 minors (1 from the change, with a row already; 3 older). May it land: **yes**.

## Tests

```
web: sign-in, Ask, consent, privacy, search, top bar
 Test Files  32 passed (32)
      Tests  555 passed (555)
api: the two changed files
 Test Files  2 passed (2)
      Tests  25 passed (25)
site: the app's privacy page
 tests 30, pass 30, fail 0
this check's own tests, thrown away afterwards
 sign-in      Tests  32 passed (32)
 labels       Tests  1 passed (1)
```

Without the change, web:

```
 Test Files  2 failed (2)
      Tests  18 failed | 57 passed (75)
```

Types: clean on web and API. Lint: clean for the changed files.

## Done when

- The report is pushed: yes, in the same commit as this file.
- No test runs any more: yes.

## Known limits

- Made-up pages and reading only: no browser, no phone, no database.
- The whole web and phone suites were not run again.
- Minors 3 and 4 are by reading, not tried.
- The two API files ran with a plain test setup, without the shared database start, which needs Docker. They do not use a database.

## What is left

Landing, by the orchestrator. Three ready rows stand at the end of the report.
