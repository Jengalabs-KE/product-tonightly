# pwfix-staffadd-chk

Status: finished

Model and effort: the model named in the brief, high.
Task: check `claude/pwfix-staffadd-ll18jg` (walk faults B3 and M4), merged with main.

Result: **ready to land. 0 blockers, 0 majors, 4 minors. Tests: pass.** Report: `.review/pwfix-staffadd-chk.md`.

## What changed

- The merge of `claude/pwfix-staffadd-ll18jg` (`d7e95f07c`) with `origin/main` (`1c6f4ed8b`), at `bba262770`.
- Two clashes, both sides kept: `apps/admin/scripts/db-apply.sh` and `apps/admin/test/db/harness.ts`.
- The report, this file and the state line in `STATUS.md`. No product code was changed by this check.

## Tests

    console unit tests                 Test Files  24 passed (24)   Tests  228 passed (228)
    console database tests             Test Files  12 passed (12)   Tests  270 passed (270)
    API: admin, auth, privacy,
      weekly, route table              Test Files  16 passed (16)   Tests  341 passed (341)
    supabase/tests, all 75 files       5846 checks passed, 0 failed
    browser, 3-staff-add               1 passed

Type checks of `apps/admin` and `apps/api`: clean. Lint of `apps/admin` and the API's admin files: clean.

## Done when

- Merged locally with main, pushed to this branch, each clash named: yes.
- Only the founder can add staff; every other account and a signed-out caller refused by the server and the database: yes.
- Nothing new gives anyone access they did not have: yes. Minor 1 is about old sign-in settings of a person who comes back to staff.
- Ops sees only first names in the activity log: yes, seen in the browser.
- Database steps numbered after main's last and safe to run twice: yes.
- Tests of changed files and neighbours, database tests, type checks: yes, above.
- Report written: yes.

## Known limits

- Production's sign-in settings were not looked at. Only the local settings in the repository were.
- The second factor was tested by the existing tests, not in the browser: it is off on a local stack.
- Not run: the rest of the API's tests, the other browser tests, other packages' tests, the full suite.

## What is left

- The orchestrator lands the branch.
- The four minors, in a later fix. Minor 2 matters first: a new person cannot get into production until the founder sets up their
  authenticator app outside the console, and the page does not say so.
