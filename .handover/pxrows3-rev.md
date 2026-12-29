# pxrows3-rev

Status: finished

Model and effort: as set in the brief (effort: high). Not named here, as the repository is public and names no AI tool.
Reviewed `bba0c5f7a` against main at `db6d0bc89`, round 1 of 2.

## Result

Blockers 0, majors 0, minors 8. Verdict: may land, yes. The report is `.review/pxrows3-r1.md`.

Take finding 1 first: after a withdrawal, the stopped question says that Tilly is on a newer question, and there is none. It is one line.

## What changed

Two files on this branch: the report and this hand-over. No code. The fixes that I tried were in throwaway copies and are not committed.

## Tests run

On `bba0c5f7a`, with a local database built from the 169 migrations:

    phone, the whole app, nothing beside it   Test Files  193 passed (193)   Tests  3047 passed | 2 skipped (3049)
    web, the whole app                        Test Files  231 passed (231)   Tests  3060 passed (3060)
    services/agents, all                      Test Files  61 passed (61)     Tests  2897 passed (2897)
    API, ask module                           Test Files  20 passed (20)     Tests  191 passed (191)
    API, consents module                      Test Files  1 passed (1)       Tests  31 passed (31)
    API, neighbours                           Test Files  107 passed (107)   Tests  1477 passed (1477)
    types: api, agents, web, phone            exit 0
    lint: api, agents, web, phone             exit 0

- The branch's new tests on main's code: phone 15 failed | 117 passed, web 3 failed | 19 passed, API 8 failed | 20 passed. As expected: the triggers are still on main.
- Changes taken out one at a time: 20 of 20 red.
- My own cases: a no at each step, eight mixed saves and questions, 690 orders of the saved account (twice), the plan page's cases, the invite page.
- My very first phone run was red, because the shared packages were not built in my copy. The full run above came after it.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database stack that I started is stopped, and my throwaway copies are removed.

## Known limits

- No real phone, simulator or browser. No real model or search host.
- The deep search step is off and was not tried.
- The whole phone app was not run with the tried fixes in it. The plan, ask, session and Tilly tests were.
- Findings 6, 7 and 8 have a fix that was not tried.

## Left

- Round 2, if the builder takes findings.
- The rows for `docs/OPEN-ITEMS.md` are ready at the end of the report. I did not change that file.
- Three things need a real phone. They are in the report.
