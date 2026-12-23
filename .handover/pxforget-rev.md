# pxforget-rev: first review of what stays on a phone or browser

Status: finished

Effort: high, as the brief set it. The model is the one the brief named; it is left out here because the repository keeps AI names out.

## What changed

- New: `.review/pxforget-r1.md`, the report. Nothing else but this file. No product code was touched.
- Result: 0 blockers, 5 majors, 7 minors. Tests: pass. The branch is not clean yet: it needs a fix round.
- Reviewed `claude/pxforget-build-jb6x0b` at `27b8579e1`, merged locally with main at `b6934a8d4`. The merge was not pushed.

## The majors, in short

1. Web, older: a sign-in made on a plan link outlives Sign out in Me.
2. Web, older: the night card, usual spend, start areas and account IDs stay in the browser.
3. Phone: if stopping pushes fails at sign-out, it is not tried again, and the last person's alerts can keep coming.
4. Phone, new: the same person signing in again gets no push alerts for plans they already have, and nothing says so.
5. Phone, new: a session that ends by itself silently switches off the home-safe check.

## Tests run

    mobile  all tests           Test Files  125 passed (125)   Tests  2001 passed | 2 skipped (2003)
    web     all tests, run 2    Test Files  145 passed (145)   Tests  2244 passed (2244)
    web     all tests, run 1    Test Files  1 failed | 144 passed (145)   Tests  1 failed | 2243 passed (2244)
    web     first screens       First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.

- Web run 1 failed one test (`test/ask-signed-in.test.tsx`) under load. It passed alone and in run 2.
- Type checks (mobile's two, and web) and lint on the changed files: clean.

## Done when

- Read the pxforget hand-over and its task: yes. The task's own brief is not in the repository, so the hand-over and this session's brief were used.
- Reviewed the branch merged locally with main, merge not pushed: yes.
- All tests of each changed package, type checks and the first-screen check: yes, above.
- No steps to abuse anything: yes. The report gives the fault and the fix only.
- Report only, with counts and "Tests: pass/fail" at the top: yes.

## Known limits

- No real iPhone or Android phone was used. What finding 3 says about Android comes from the notification library's source.
- The small tests behind the findings were local and are not committed. The fix round should write its own.
- The failing web test was not run on main alone.

## What is left

- A fix round for the 5 majors. Findings 1 and 2 are older than the branch and could be their own task.
- One question for Nilay is in the report: what the phone should do when a session ends by itself.
