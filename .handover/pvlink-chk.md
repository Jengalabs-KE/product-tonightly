# pvlink-chk

Status: finished

23 Dec 2026. Ran as: the model and effort (high) set in the brief. The model name is left out of committed files, as the repository rules ask; it is in the session's reply. No helpers were started.

## Result

| Branch | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pvlink | 0 | 0 | 7 |
| pfw5m | 0 | 0 | 1 |

Tests: pass. Both are ready to land. The report is `.review/pvlink-chk.md`.

## What changed

Two files only: the report and this hand-over. No product code was changed. The two merges were local and not pushed.

## Tests run

```
stack + pvlink   mobile, part 1       Test Files  30 passed (30)    Tests  395 passed (395)
stack + pvlink   mobile, part 2       Test Files  29 passed (29)    Tests  525 passed | 2 skipped (527)
stack + pvlink   typecheck, eslint    exit 0, exit 0
stack + pfw5m    guest tests          Test Files  35 passed (35)    Tests  380 passed (380)
stack + pfw5m    typecheck, eslint    exit 0, exit 0
stack + pfw5m    web build            exit 0
stack + pfw5m    guest browser tests  phone 40 passed (40.1s)    desktop 40 passed (40.4s)
```

Mobile part 2 failed once, on one press-animation test, while two test runs shared the machine. It passed alone, on the stack without pvlink, and in the full rerun above.

## Done when, line by line

- Both hand-overs read: done.
- Each branch merged locally with `oracle/stack-1224d` (`7debf0ce3`), not pushed: done, no conflicts.
- pvlink, links and taps do not skip first open or onboarding: holds, but for a link that arrives while the app is still starting (minor 3).
- pvlink, an invite returns after sign-in: holds.
- pvlink, the session does not survive an uninstall on iOS: holds in tests, but for a phone that refuses a read or write at that moment (minor 1).
- pvlink, no link opens anything for the wrong account: holds. A plan page left open can show for a moment on a shared phone (minor 5).
- pfw5m, findings 1 to 3 closed: yes, all three.
- Tests of changed files and neighbours, and type checks: done, pass.
- One report, counted apart, with a "Tests" line: done.

## Known limits

- No real phone. Links, taps and reinstall were checked by tests and by reading.
- Not run: the full suites, database and API integration tests, the first-screen size check.
- This branch is named as assigned, not `cloud/tonightly-<task>` as the repository rules ask.

## What is left

- Land both. The eight minors can go to the open list.
- Before an iPhone build goes to anyone who already has one, read pvlink minor 2.
- The iPhone check listed at the end of the report.
