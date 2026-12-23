# pxcalledoff-chk: first review of the called-off plan link

Status: finished

Model and effort: as set in the brief. The names are left out because the repository rules keep them out of files.

## Result

Report: `.review/pxcalledoff-r1.md`. **0 blockers, 2 majors, 5 minors. Tests: fail. Not ready to land.**

- The behaviour is right on web and phone, and shows no new personal data.
- **Major 1:** `main` moved to `ce15cfbc1` during the check. pxclosed added its own called-off page there. The branch now conflicts in 8 files, and settling only the marked lines loses the name of who called it off.
- **Major 2:** the branch's new test file fails its run about half the time (5 of 10), with every test green.
- Both fixes are small and were tried on this machine. They work.

## What changed

Only this file and the report. No product code. Both merges were local and are deleted.

## Tests run

Full counts are in the report. In short:

- On `main` at `f58ce8595` with the branch:
  - API `603 passed | 1 expected fail (604)` with `1 error`, `1 failed | 636 passed | 9 expected fail (646)`, `670 passed (670)`
  - All nine API modules passed.
  - Web `2496 passed (2496)`, phone `1 failed | 2111 passed | 2 skipped (2114)`, contracts `357 passed (357)`
- On `main` at `ce15cfbc1` with the branch, conflicts settled here:
  - API `603 passed | 1 expected fail (604)`, `1 failed | 648 passed | 9 expected fail (658)`, `673 passed (673)`
  - All nine API modules passed.
  - Web `2512 passed (2512)`, phone `3 failed | 2109 passed | 2 skipped (2114)`, contracts `357 passed (357)`, engine `273 passed (273)`
- Type checks clean on both. First-screen check: 0 over 300 KB on both.
- The API failure and one phone failure are old and fail on `main` too. The other two phone failures came and went.

## Done when

- Merged locally with `origin/main`, not pushed: **done**, with both mains.
- A guest or friend sees that it is off and by whom, web and phone: **checked, yes**.
- No personal data beyond what the link showed before: **checked, yes**.
- Tests of each changed package, all API module tests, type checks, first-screen check: **done**.
- The sha of main: **`f58ce8595`**, then **`ce15cfbc1`**.
- Report with counts and the tests line at the top: **done**.

## Known limits

- The browser walk was on the first merge only.
- No real phone and no live server.

## What is left

- The builder merges `main` and fixes the two majors, then a short check.
- The two old failing tests need their own fix.
