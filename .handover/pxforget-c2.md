# pxforget-c2: round 2 check of the first fix

Status: finished

Ran as: the model the brief named, effort high as the brief set it. The model's name is left out because the repository keeps AI names out.

## What changed

Report only: `.review/pxforget-c2.md` and this file. No code changed. The local merge was not pushed.

Result: 0 blockers, 0 majors, 10 minors. Tests: pass. All five round 1 majors are closed.

Checked: `origin/claude/pxforget-fix1-6ahzhw` at `6f394cccc` with `origin/main` at `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`.

## Tests run

    mobile  all tests           Test Files  128 passed (128)   Tests  2050 passed | 2 skipped (2052)
    web     all tests, run 1    Test Files  1 failed | 147 passed (148)   Tests  1 failed | 2264 passed (2265)
    web     all tests, run 2    Test Files  148 passed (148)   Tests  2265 passed (2265)
    web     all tests, run 3    Test Files  148 passed (148)   Tests  2265 passed (2265)
    web     first screens       First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.4 KB.

Type checks of phone and web: clean. Lint on the changed code: clean. The one failure is most likely a timing weakness in the test (minor 3 of the report).

## Done when

- All five majors closed: yes, each checked with its fix taken out.
- Did the fix break anything: nothing major. Two new timing gaps on the phone (minors 1 and 2).
- Nothing lost from either side in the phone shell: yes.
- All tests of each changed package, type checks, first-screen check: run, above.
- Sha of `main` named: yes.
- No steps to abuse anything: yes.
- Report with counts and the tests line at the top: yes.

## Known limits

- No real phone was used, and no browser or database tests were run.
- The cause of the one web test failure is likely, not proven.

## What is left

- The 10 minors. Minors 1 and 2 first: a 5-second wait when a session has ended, and a late clearing that can touch the next person's home-safe alert.
- Round 1's question for Nilay: clear at once when a session ends by itself, or keep it hidden until the same person signs in?
- For the orchestrator: the fix branch and this branch start with a vendor name, which `CLAUDE.md` does not allow. Rename when landing.
