# pwfix-chk-f hand-over

Status: finished

Model and effort: as set in the brief. The exact name is in the final answer to the orchestrator, not in the repository.
Report: `.review/pwfix-chk-f.md`

Checked: `origin/claude/pwfix-savelink-tx2nth` (`f9836487c`) and `origin/claude/pwfix-askneeds-dtedf1` (`d944736cc`), merged on this machine with `origin/main` (`d08d1609e`). The merge was not pushed.

| Fix | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pwfix-savelink | 0 | 1 | 1 |
| pwfix-askneeds | 0 | 0 | 2 |

Tests: fail (one test, from pwfix-savelink)

## What changed

Only this file and the report. No product code.

## Tests run

```
services/agents, finder and neighbours:       Test Files 14 passed (14)             Tests 327 passed (327)
services/agents, guard tests:                 Test Files 4 passed (4)               Tests 52 passed (52)
apps/mobile, src/features/ask:                Test Files 16 passed (16)             Tests 367 passed (367)
apps/mobile, tests that read the whole code:  Test Files 1 failed | 10 passed (11)  Tests 1 failed | 268 passed (269)   (fails on main too)
apps/api, Ask module (database):              Test Files 16 passed (16)             Tests 125 passed (125)
apps/api, guest Ask and neighbours:           Test Files 4 passed (4)               Tests 37 passed (37)
apps/api, advisory with Tilly:                Test Files 1 passed (1)               Tests 22 passed (22)
apps/web, save-link, Ask, session, privacy:   Test Files 1 failed | 6 passed (7)    Tests 1 failed | 98 passed (99)     (timing; passed 24 of 24 after)
apps/web, consumer and whole-code tests:      Test Files 1 failed | 35 passed (36)  Tests 1 failed | 802 passed (803)   (pwfix-savelink)
First screens: 63 measured, 0 over 300.0 KB; biggest /plans/[planId] at 297.0 KB.
```

Type checks for agents, web, phone and API: pass. Lint on the changed files: clean.

## Done when

- Both hand-overs read, both merged locally with `origin/main`, not pushed: done.
- A saved link survives sign-in with nothing private in an address: yes, walked in a browser as a new and a returning person. The old "Sign in" at the top still copies a shared page's address (minor).
- Ask says when a member's own food need left no result: yes, walked.
- Nobody else in a group or shared thread can learn anyone's need: no way found. Walked with a guest on a plan; WhatsApp by code and tests.
- Breaks nothing: **no for pwfix-savelink**, one test. Yes for pwfix-askneeds.
- Tests of changed files and neighbours, type checks, first-screen check: run.
- One report with the counts apart and the test line: done.

## Known limits

- The phone app was tested, not walked. No model and no live web search was used. The full suites were not run.
- `pnpm db:start` fails here until the local network is made by hand, as pwalk2 also found.
- The assigned branch name goes against decision 146. It was kept because the brief allows pushes to the assigned branch only.

## What is left

- pwfix-savelink: add `"tn.savelink": "goes",` to `KEYS` in `apps/web/src/consumer/test/browserKeys.test.tsx`, then land it. Tried here: 7 of 7 pass.
- pwfix-askneeds: can land now.
- Next, as their own tasks: the web food needs form says "Saved" and changes nothing when all needs are unpicked; "No pork" is saved but Ask does not use it.
