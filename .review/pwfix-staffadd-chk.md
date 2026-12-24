# pwfix-staffadd-chk: check of adding staff by work email, and staff names in the activity log

Round: 1
Findings: 4
Blockers: 0
Majors: 0
Minors: 4
Tests: pass

Checked: `claude/pwfix-staffadd-ll18jg` at `d7e95f07c`, merged with `origin/main` at `1c6f4ed8b`.
The merge is on this branch at `bba262770`. No product file was changed after it.
Checker: a fresh session that did not build the branch.

**Verdict: ready to land.** The four minors can follow later. This repository is public, so minor 1 is named here without its details.

## The merge

Two files clashed. In both, main's takedowns fix and this branch had added a line in the same spot. Both sides are kept, takedowns first:

- `apps/admin/scripts/db-apply.sh`: the comment, and the list of database files to apply.
- `apps/admin/test/db/harness.ts`: the function that reads the files, and the line that applies them.

Nothing clashes in meaning: the takedowns fix and this branch touch different functions and views.

## The questions asked

| Question | Answer |
| --- | --- |
| Only the founder can add staff? | **Yes**, in the console, the API and the database. |
| Everyone else and a signed-out caller refused by the server? | **Yes.** Asked of the API's `staff.add`: signed out 401; the founder's own app token 401; ops, curator, moderator, a member, a suspended founder and a founder whose account is waiting for deletion 403. No account was made in any of them. The second-factor rule outside local runs is shared by every action and has its own tests. |
| And by the database? | **Yes.** The same roles, a suspended founder, no caller and an unknown ID are refused. So is a signed-in ops person who names the founder as the actor. The signed-out and signed-in database roles cannot call the function at all. |
| Does anything new give access somebody did not have? | **No.** The function is for the service key only. The view gives two columns, ID and first name, to ops and the founder. Ops could already read account rows, so the names are not new to them. A curator, moderator, member or suspended person gets no rows; a signed-out reader is refused. See minor 1 for a person who comes back to staff. |
| Does ops see only first names in the activity log? | **Yes.** Seen in the browser as ops: "Jabari" on the founder's rows. The work email is on no row and not in the page. `/staff` answers 404 to ops. |
| Database step numbered after main's last? | **Yes.** `20261224080000`; main's last is `20261224070400`. No other file on main has that number. |
| Safe to run twice? | **Yes.** Run three times in all on a copy. The function, the view and their rights were the same after. |
| B3 fixed? | **Yes on a local stack**, through the real sign-in service, its real email and the real API. In production the second factor still has to be set up by hand first (minor 2). |
| M4 fixed? | **Yes**, on `/activity`. `/agents` uses the same names. |

## Blockers

None.

## Majors

None.

## Minors

1. **A person who comes back to staff keeps some old sign-in settings.** `20261224080000_pwfix_staffadd_01_add_by_email.sql:50` says
   the inbox is the only way in again. The step clears the password, the sessions and outside sign-ins, but not everything on the
   sign-in record. It matters only if a work address has passed from one person to another. With the settings in
   `supabase/config.jsonc` I found no way in from it. Production's own settings were not looked at. Fix: clear the rest too, and test it.
2. **The Staff page promises too much for production.** `apps/admin/app/(console)/staff/page.tsx:48` says the person "can then sign in
   here with this email and the code". In production they stop at the second step until the founder sets up their authenticator app
   outside the console. The build's hand-over says so; the page does not. Fix: one sentence on the page. A screen to set one up is separate work.
3. **A wrong reason in one case.** Line 45 of the same database file also refuses an account whose address was never confirmed, and says
   it "is suspended or closed". The refusal is right; the words are not.
4. **No test of its own for a signed-out caller on `staff.add`.** The general tests cover it (`apps/api/test/admin/route.test.ts:81`), and I
   checked it by hand. One line in `console-actions.test.ts` would keep it so.

## Tests

Tests: pass. Local database with all 161 database steps, on the merge.

    console unit tests                 Test Files  24 passed (24)   Tests  228 passed (228)
    console database tests             Test Files  12 passed (12)   Tests  270 passed (270)
    API: admin, auth, privacy,
      weekly, route table              Test Files  16 passed (16)   Tests  341 passed (341)
    supabase/tests, all 75 files       5846 checks passed, 0 failed
      of these: 001 1929, 002 71, 012 49, pf37a 37
    browser, 3-staff-add               1 passed

- Type checks of `apps/admin` and `apps/api`: clean. Lint of `apps/admin` and the API's admin files: clean.
- Secret scan and commit message check: clean.
- The browser test ran through the real API. The build session had run it with the console's local stand-in only.
- `pdrdt_reddit_counts` first stopped on a deadlock, because I ran three files at a time on one database. Alone it passed: 21 of 21.
- My own checks of each role (API, database, browser) were thrown away after the run; no test file was added.
- Not run: the rest of the API's tests, the other browser tests, other packages' tests, the full suite.
