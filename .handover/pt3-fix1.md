# pt3-fix1: testers' data, data loss

Status: finished. Not checked by a reviewer yet.
Ran as: the model the brief set, effort medium.
Branch: the one this session was given (ends `tester-data-loss-fixes-l2xcpq`). It holds all of pt3 (`46d4f8697`) plus these fixes. Main was at `43482c62a`.
Migration: none new. The pt3 step `20261224070000_pt3_01_account_marks.sql` was changed in place, as it has not landed. Staging was not touched.

## What changed

**1. A demo plan with any guest in it is now a shared plan.** A guest is someone who joined by the link with a first name and no account. Let in or not, answered or not, they count.

- **Demo reset** (`private.demo_reset`): keeps the plan, everything the guest saved, and the demo people in it.
- **Demo plans script** (`existingDemoPlans`): never uses the plan again; makes a fresh one.
- **"View as"** (`demoPlans.server.ts`): does not list it. It asks the API for the plan's guests as the organiser, one more read per plan.

**2. The database step can run again.** The table is made only if it is missing, and each of the three triggers is dropped before it is made. A second run changes no mark, name, right or trigger.

`docs/ops/DEMO-PLANS.md` says the new rule. The old limit in `.handover/pt3.md` is marked fixed.

## Tests run

Only the changed files and those beside them, not the full suite.

Both new API tests and the web test failed on the old code first:

```
API, old code:  × can run again: relation "account_marks" already exists
                × keeps a demo plan that a guest with no account has joined: "voting: expected true to be false" (the script used it again)
                Tests  2 failed | 9 passed (11)
                With that check left out, the old reset deleted the guest's row and their allergy.
Web, old code:  Tests  1 failed (1)   (the guest's plans were listed)
```

With the fix:

```
API: demo reset, demo plans              Test Files  2 passed (2)   Tests  25 passed (25)
API: tester codes, seeded sign-in        Test Files  2 passed (2)   Tests  49 passed (49)
Web: demo plans list, invite, view-as    Test Files  3 passed (3)   Tests  35 passed (35)
pgTAP, on a fresh database with the step run twice (second run exit 0):
  001 1921 ok, 004 58, 006 70, 008 25, 012 49, pf37a 37, pt3a 23, pfgdel 29, pxleftshare 23; 0 not ok
Type checks: API, web                    exit 0
Lint on the changed files                exit 0
```

## Done when

- **A plan with any guest row counts as shared in all three places:** yes, tested in each. The reset test compares every row on the plans before and after.
- **Never deleted, never listed as demo:** yes, with one gap in timing, under known limits.
- **The database step is safe to run twice:** yes. Run three times in the API test and twice by hand, each in one transaction.
- **A test that failed first:** yes, above.
- **Tests of changed files, database tests, type checks:** pass.

## Known limits

- "Open as guest" on "View as" makes a guest too, once the reviewer joins. We can't tell them from a tester. That plan then leaves "View as" and stays after a reset. The demo plans script makes a fresh one. Over time old demo plans can pile up; removing the guest, as the organiser, lets the reset clear them.
- While such a plan stays, its demo people stay too, with their label.
- Someone who joins a demo plan in the seconds a reset runs is minor 3 of the check. It was not in this task and was not tested here for guests.
- Not run: browser tests, a real phone, anything on staging.

## What is left

- A reviewer's check, then landing.
- The six minors of `.review/pt3-chk.md` (3 to 8) are untouched. The privacy line (8) should land with this work.

## Founder said

Nothing.
