# pxeight-test

Status: finished

Effort: medium. Model: the one set in the brief.

## What changed

Two notes only: this file and `.review/pxeight-test.md`. No code and no test.

## Tests run

On `origin/mac/pxeight-fix1` at `5d8be06a2`.

- API, named files: `Test Files  15 passed (15)`, `Tests  187 passed (187)`
- Takes module: `Test Files  11 passed (11)`, `Tests  154 passed (154)`
- Web: `Test Files  222 passed (222)`, `Tests  2906 passed (2906)`; `First screens: 67 measured, 0 over 300.0 KB`
- Phone: `Test Files  163 passed (163)`, `Tests  2507 passed | 2 skipped (2509)`
- Phone, takes alone: `Test Files  5 passed (5)`, `Tests  57 passed (57)`
- Website: `# tests 38`, `# pass 38`, `# fail 0`
- Backup: `Result: 100 passed, 0 failed`
- Type checks (API, web, phone): exit 0

## Done when

1. API files, Takes module, upload, worker, privacy, kept-photos, type check: done, all passed.
2. Web tests and type check: done, all passed.
3. Phone tests and type check, website tests: done, all passed (2 phone tests are skipped).
4. Backup test: ran here, passed.
5. Report in `.review/pxeight-test.md`: done. No failing test to compare with `origin/main`.

## Known limits

- "Upload tests" was read as the upload cases in `wiring2`, `album`, `place-photos`, `fix1-wire`, `submissions` and the Takes photo tests.
- The database test files and lint were not in the task and were not run here.
- `pnpm db:start` stopped on a missing local network; the network was made by hand (bound to 127.0.0.1) and it then ran.

## Left

Nothing in this task.
