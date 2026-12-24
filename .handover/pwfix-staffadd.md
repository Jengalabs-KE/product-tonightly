# pwfix-staffadd

Status: finished

Model and effort: the model named in the brief, medium.
Task: walk faults B3 and M4 (`.review/pwalk15-r1.md`). Started from `origin/main` at `350d3fc`.

## What changed

**B3. The founder adds staff by work email.**
- `/staff` now has "Add someone": work email, first name, role. It replaces the form that asked for an account ID.
- New staff action `staff.add` (founder only), in the console's contract and in the API's copy.
- New database step `20261224070500_pwfix_staffadd_01_add_by_email.sql`: `private.admin_staff_add` makes the account, with
  no password, and gives the role. Its own log row does not hold the address.
- Nobody else gets in: the console, the API and the database each check for the founder. The sign-in page still makes no account.
  The new person still needs the code sent to that inbox, and the second factor where it is on.
- The address already has an account:
  - on staff now: the new role is added and the name stays;
  - was on staff before: same account, with old passwords and sessions removed;
  - never a Plansy account: that sign-in record is deleted and a new account is made;
  - suspended or waiting for deletion: refused.

**M4. Ops sees first names in the activity log.**
- New view `public.admin_staff_names` (same database step): ID and first name of people who are, or were, staff. Ops and
  the founder only, with the second factor where it is on. Nobody who was never staff is in it.
- `/activity` and `/agents` use it, and so do the place and event pages.

Also: the local scripts `db-apply.sh` and `db-unapply.sh`, and the console's README.

## Tests

Failed first, before the fix: `Tests  2 failed (2)` (`test/unit/staff-names.test.tsx`) and `Tests  9 failed (9)`
(`test/db/pwfix-staffadd.test.ts`). The 9 failed because the action and view did not exist yet.

After:

    console unit tests           Test Files  22 passed (22)   Tests  216 passed (216)
    console database tests       Test Files  11 passed (11)   Tests  260 passed (260)
    API, test/admin              Test Files  4 passed (4)     Tests  123 passed (123)
    supabase/tests 001           Tests=1929  PASS
    supabase/tests 002           Tests=71    PASS
    supabase/tests 012           Tests=49    PASS
    supabase/tests pf37a         Tests=37    PASS
    browser, 3-staff-add         1 passed

- All the console's database tests ran because their shared set-up file changed.
- The browser test (new, `e2e/specs/3-staff-add.spec.ts`) used the local sign-in service and its real email: the founder adds
  a person, that person signs in with a curator's rights, ops sees the founder's name in the log, the role is removed again.
  It ran with the console's local stand-in, not the API. The API's side is covered by its own tests.
- Type checks of `apps/admin` and `apps/api`: clean. Lint of `apps/admin` and the API's admin files: clean.
- Not run: the full suite, the other browser specs, the other files in `supabase/tests`.

## Done when

- The founder can add a staff member by work email: yes.
- Only the founder can: yes, tested for curator, moderator, ops, a member and a suspended person.
- Nobody else gets in: yes, tested, including an account made earlier by someone else with the same address.
- Ops sees each staff member's first name in the activity log: yes.
- A test that failed first for each: yes.
- Tests of changed files and neighbours, database tests, type checks: yes, above.
- Database step numbered from 20261224070500, safe to run twice: yes, applied twice on a local database.

## Known limits

- **Second factor.** In production staff need an authenticator app, and the console has no page to set one up (already in
  the README). Until the founder sets one up for the new person with the sign-in service's own tools, that person stops at
  the second step. This was there before and is not part of B3.
- No email is sent when someone is added. The page tells the founder to let them know.
- Any email domain is accepted. The page asks the founder to check the address.
- The Staff page shows names and IDs, not work emails.
- Curators still see short IDs for colleagues on place and event pages; the brief asked for ops.
- Minor faults N21 to N27 of the walk are not touched, except that the wrong-ID message (N27) can no longer come up.

## What is left

Nothing in this task. The merge session runs the full suite on the merged result.
