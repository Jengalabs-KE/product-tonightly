# pwfix-chk-m

Status: finished

Model and effort: the model the brief set, effort high. (The model's name is left out: this repository's files do not name AI tools.) No helpers were used.

## Result

Report: `.review/pwfix-chk-m.md`. **Blockers 0, majors 2, minors 3. Tests: fail.**

- The food-needs blocker is closed on web and phone. Every major given to these branches is closed on the web.
- **Before landing:** six API tests in two files fail because of the party branch. The product is right; the tests need a small change. The report gives the fix for both.
- **Needs an owner:** the phone still has the privacy fault that was fixed on the web's new Take page. No branch was asked to fix it.

## What changed

- The four branches are merged with `origin/main` (`232fbb6a3`) on this branch, at `63915acb5`. There were no clashes.
- Added: the report and this file. No product code or test was changed.

## Tests run

- API, whole suite on a database, three parts: `Tests  732 passed | 1 expected fail (733)`; `Tests  1 failed | 751 passed | 9 expected fail (761)`; `Tests  5 failed | 722 passed (727)`
- API, Takes and Seen: `Tests  143 passed (143)`; `Tests  20 passed (20)`
- Notices: on a database `Tests  117 passed (117)`; without `Tests  287 passed (287)`
- Contracts: `Tests  364 passed (364)`
- Web: `Test Files  85 passed (85)`, `Tests  1044 passed (1044)`
- Phone: `Test Files  47 passed (47)`, `Tests  683 passed (683)`
- Website: `# pass 27`, `# fail 0`
- Type checks and lint on changed files: clean.
- `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`

## Done when

- Merged with main, clashes named, pushed to this branch: done, no clashes.
- The blocker, on web and phone: closed on both. The phone was not tried on a real device.
- Every major listed for these branches: closed on the web. The party ones are closed off by the setting, not repaired.
- A friends-only Take and its photo, for the writer and friends and nobody else: yes, in a browser with a real photo and on the API.
- Parties off: no page leads in, the server refuses every party route, plans behave as before: yes.
- The privacy fault without details, what a new Take shares and with whom: checked. Right on the web, still open on the phone.
- Tests of changed files and neighbours, database tests, type checks, first-screen check: run. Six API tests fail.
- Report with counts per branch and the tests line: done.

## Known limits

- No real phone, no 1440 px, no dark theme. The rest of the web and phone suites was not run.
- `scripts/db-start.sh` stops on this machine's Docker version when its network does not exist yet. I made the network by hand, on 127.0.0.1 only. The script was not changed.
- `STATUS.md` was not touched; it is written at the landing. This branch's name does not follow the naming rule in `CLAUDE.md`; it is the one assigned.

## What is left

- Fix the two test files, then run them again.
- Give the phone's new Take page, and its Seen words, to someone.
- The walker confirms, in private, that the web fix covers the fault they held back.
