# pwfix-needs-chk2

Status: finished

Ran as: the model set in the brief, effort high. The model is not named here, because no AI vendor or tool may be named in a file.

## What changed

Only two files: this one and the report, `.review/pwfix-needs-chk2.md`. No app code changed.

Result: 0 blockers, 3 majors, 4 new minors. Tests: pass.

- The phone fault between two people in turn is fixed.
- Sign-up is not clean yet. Major 1 is on the phone and the web. Majors 2 and 3 are on the web and are older than this work.

## Tests

On `claude/pwfix-needs-fix1-qbecl5` at `0559055ae`:

- Phone, sign-up and age question: `Test Files  11 passed (11)`, `Tests  144 passed (144)`
- Phone, Me: `Test Files  4 passed (4)`, `Tests  153 passed (153)`
- Phone, settings and app shell: `Test Files  27 passed (27)`, `Tests  346 passed (346)`
- Web, sign-in and neighbours: `Test Files  6 passed (6)`, `Tests  148 passed (148)`
- Type check of the phone app: clean.
- The fix's own tests on the code before it: `Tests  9 failed | 1 passed (10)`, as its hand-over says.

One Me test failed once while several runs shared the machine, and passed both times it was run again. The report says why.

## Done when

The brief has no "Done when" list, so these are its asks:

- Both earlier reports read: yes.
- The held-back major hunted for: yes. A fault that fits was found on the old code, and it is fixed. Whether it is the same one cannot be told from here.
- Said whether any privacy fault remains in sign-up: yes, three majors.
- Two people in turn, signed out then in, consent refused or taken back, offline, a failed save tried again: tried in tests on the phone. On the web, all but consent taken back.
- App closed between steps: by reading only.
- Only tests of changed files and neighbours, and type checks: yes.
- Report with blockers, majors, minors and the tests line: yes.
- No steps to abuse anything: yes. The report names what is wrong and where to fix it.

## Known limits

- No real phone, no browser walk, and no tests against the real server code.
- The extra checks were local and are not committed, because they show how to bring the faults about.

## What is left

- Fix major 1 before sign-up is called clean. It is small.
- Fix majors 2 and 3 on the web, copying what the phone now does. Minor 1 goes with major 3.
- The four minors of the first check are still open. Do not run the consent clean-up with `--delete` until its minor 3 is fixed.
- `STATUS.md` was not touched, to keep the merge clean.
