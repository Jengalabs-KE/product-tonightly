# pxname-rev: first review of the way out of the name step

Status: finished
Model and effort: the model set in the brief, effort high.
Branch reviewed: `origin/claude/pxname-fix-745ml6` at `e89bc1de1`, merged locally with `origin/main` at `bb73ac4fc`. The merge was not pushed.

## Founder said

Nothing typed in this session.

## Result

Verdict: **fix needed**. 7 findings: 0 blockers, 2 majors, 5 minors. The report is `.review/pxname-r1.md`.

1. Phone: someone who leaves the name step and signs in again with the same number lands on Tonight with no name, and through Sign in also without accepting the terms.
2. Web: with a second tab open on a slow line, the sign-in can come back after the page said "signed out".

Both have a small fix in the report. I tried them on a scratch copy, and both faults were gone. For finding 2 I tried only the first of its two parts.

## What changed

Only `.review/pxname-r1.md` and this file. No product code.

## Tests run

- Web: `Test Files  25 passed (25)`, `Tests  379 passed (379)`
- Phone: `Test Files  25 passed (25)`, `Tests  340 passed (340)`
- API `test/auth`: `Test Files  4 passed (4)`, `Tests  83 passed (83)`
- Type check: `Tasks:    9 successful, 9 total`. Lint on the changed files: clean.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

## Done when

- Hand-over and task of pxname read: yes. The task was read from the builder's hand-over; I found no separate brief file.
- Branch reviewed merged with main, merge not pushed: yes.
- A person can leave on web and phone: checked, met.
- Leaving is clean: checked, met on the phone, not met on the web with a second tab (finding 2).
- No way in without what sign-up requires: checked, not met on the phone (finding 1).
- Diff tests, type checks and web first-screen check run: yes, all pass.
- No steps to abuse anything in the report: yes.
- Report with counts and "Tests:" at the top: yes.

## Known limits

- No real phone. The phone was tested through its screens and real services on a stand-in API.
- The API tests ran on a throwaway Postgres 16 with stand-ins, because the project's database image could not be downloaded here.
- Not run: the full suite and the repository's own browser tests.

## Left

- A fix round for findings 1 and 2, each with a test. Findings 3 to 7 can go with it or be accepted.
- Finding 2's fix is in `SessionProvider.tsx`, which belongs to pxforget. Agree who makes it. The plan page has no room left in the 300 KB limit.
- `STATUS.md` was not edited. Line to add: `pxname review 1: fix needed, 2 majors (phone: coming back with the same number skips the name step; web: a second tab can undo the sign-out).`
- Nothing was left running, and the scratch copy and database are removed.
