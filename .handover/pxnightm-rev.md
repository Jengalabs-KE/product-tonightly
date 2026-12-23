# PXNIGHTM review 1

Status: finished

Model and effort: the model the brief named, at high effort. The name is left out because the repository keeps AI names out.

Result: **not ready to land.** 0 blockers, 2 majors, 5 minors. The report is `.review/pxnightm-r1.md`.

## What changed

Only two files: the report and this hand-over. No app code was changed, and the test merges were not pushed.

## The two majors

1. When the server ends the session, which a weak connection can cause, a waiting "I'm home" is deleted. Only one screen says so. On `main` it was kept and sent when the same person signed in again.
2. The type check of `apps/mobile` fails with 7 errors, and one test file against the real API no longer loads. Both work on `main`. Moving two calls from `shell/prefs.ts` to `shell/Shell.tsx` fixed both in a trial.

## Tests run

On the build branch merged with `origin/main` at `028f64882`, every test folder under `apps/mobile/src`, in five parts:

    Test Files  9 passed (9)      Tests  195 passed (195)
    Test Files  17 passed (17)    Tests  325 passed (325)
    Test Files  19 passed (19)    Tests  232 passed | 2 skipped (234)
    Test Files  38 passed (38)    Tests  703 passed (703)
    Test Files  39 passed (39)    Tests  481 passed (481)

Type check of `apps/mobile`: fails, exit code 2 (`main`: exit code 0). ESLint on the changed files: clean.

`main` moved to `8ff0ca1cf` during the review. The changed areas ran again on that merge, and the type check fails the same way:

    Test Files  6 passed (6)      Tests  157 passed (157)
    Test Files  13 passed (13)    Tests  214 passed | 2 skipped (216)

## Done when

- All three majors closed: yes, each checked. The fix for the first one causes major 1 above.
- No safety message lost: **no**, see major 1.
- No message sent as another person: yes for every safety message. A question to Tilly and a booking request keep a narrow gap (minor 4).
- Nothing of one person left for the next on a shared phone: yes for the night. The next person is shown nothing. A picked area and a few answers stay stored under the first person's account (minor 6), and push messages need a fix before push is switched on (minor 7).
- Diff tests and type checks run: yes. Tests pass, the type check fails.
- No steps to abuse anything: yes.
- Report only, with counts and the tests line at the top: yes.

## Known limits

- No Docker here, so the tests against a real API and database were not run.
- Minors 4, 5 and 7 were read from the code, not tried.
- Real-phone checks are listed at the end of the report.

## Left

- Fix majors 1 and 2, then a second review of those fixes.
- The assigned branch names start with a vendor name, which `CLAUDE.md` does not allow. Rename them when landing.
