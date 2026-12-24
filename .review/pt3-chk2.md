Round: second and last check of pt3
Findings: 7
Blockers: 0
Majors: 1
Minors: 6
Tests: pass

Reviewed: the branch ending `tester-data-loss-fixes-l2xcpq` at 715a644c4, merged locally with `origin/main` at 232fbb6a3. No conflict, and no file changed on both sides. The merge was not pushed. This session did not write the code.

In short: **both majors of the first check are closed.** I could not get a plan with a tester or a guest in it deleted, changed or listed as demo, and the database step runs again cleanly. But the fix for the first one **broke the "View as" page**: it now shows an error instead of any demo plan. No tester data is at risk from that. "Tests: pass" is true of the tests in the repository; none of them covers this, and my own check of the page fails.

## The two majors of the first check

| Major | Closed? | What I saw |
| --- | --- | --- |
| 1. A guest with no account was treated as demo data | **Yes** | 62 demo plans, at all eight stages, each with a guest or a tester in it. Guests: joined by link or named by the organiser; in, out, or waiting. Testers: in, out, invited, or not let in yet. After a real reset every row that names one of those plans was the same as before. The demo plans script used none of them again. "View as" listed none (with finding 1 worked around, or it lists nothing at all) |
| 2. The database step failed on a second run | **Yes** | On a new database with all 153 steps: runs 2 and 3 exit 0, one in a transaction and one without. The structure before and after is identical (46,748 lines compared). The API test runs it twice more with testers and demo people in place: no mark, name, right or trigger changes |

**Joining while a reset runs,** which the builder had not tested for guests. With two connections:

- They join after the reset has begun: the plan, the guest and their allergy are kept. The same for a tester with an account, and for a plan with only the organiser in it.
- They join while the removal waits to be saved: they are told the link is gone (404), and nothing of theirs is stored.

## Majors

1. [major, new in this fix] apps/web/src/consumer/viewas/demoPlans.server.ts:44 **The "View as" page can't load once the demo plans exist.**
   - The new line asks the API for each plan's guests. The API answers 400, "Guests are for group-loop Plans only", for a plan of the older kind. The demo "gathering" and "cancelled" plans are that kind: the script makes them with no mode. One 400 stops the whole list, so the page says "Could not load the demo plans from the API".
   - Seen with the real page loader against the real API, on eight fresh demo plans with nobody else in them. Before this fix: all 8 listed. With it: an error, every time.
   - Why the tests missed it: the web test uses a made-up API that answers the guests question for every plan.
   - Harm: staging only, and no data is lost or shown. But the page is of no use until this is fixed.
   - Smallest fix: read that one 400 as "no guests". Such a plan can't have any: joining one as a guest answers 404. I tried this and all 8 were listed again. Any other error should still stop the page. Add a test with a plan that answers 400.

## Minors

2. [minor, new] apps/api/scripts/demo-plans.mjs, `booking` and `booked` **One guest on the "booked" demo plan stops the demo plans script.**
   - The kept plan still holds a table, and a person can hold two at most. So making fresh ones ends in 409, "You already hold 2 tables on other plans". The script stops there, and any stage after it that is missing is not made.
   - Seen with one guest on "booked", both straight away and after a reset. After the reset, "happened", "cancelled" and "expired" were not made either.
   - `docs/ops/DEMO-PLANS.md` says a fresh one is made. By reading, a tester with an account causes the same.
   - Smallest fix: skip that stage with a reason and go on.

3. [minor, was 3, still open] `demo_reset` **A plan that somebody joins during a reset can lose its organiser.** Now seen for guests too. The person's own data stays.

4. [minor, was 4, still open] A guest can still type "(demo)" after their name, and an old account name ending that way stays until it is next saved.

5. [minor, was 5 and 6, still open] Local seeds run before testers arrive leave people with no mark. The takedown drill clean-up misses a "Drill Cafe" made before this change.

6. [minor, was 7, still open] With the server's own key, a mark can be deleted and set again.

7. [minor, was 8, still open] docs/legal/19-tester-privacy-check.md does not list the tester mark. It should land with this work.

Findings 4 to 7 were checked by reading that nothing changed, not run again.

## Tests run on the merge

```
API: demo reset, demo plans, all of test/auth
 Test Files  8 passed (8)
      Tests  160 passed (160)
API neighbours: guests, people, privacy, no leaks, my data, deletion
 Test Files  17 passed (17)
      Tests  235 passed (235)
Web: demo plans list, invite, browser keys, view-as
 Test Files  4 passed (4)
      Tests  42 passed (42)
Web kit3        Tests  29 passed (29)
Phone kit3      Tests  25 passed (25)
Fixtures        Tests  37 passed (37)
Database tests (pgTAP), all 73 files, on databases where the step had run three times:
  5815 ok, 0 not ok, every file exit 0
Type checks: api, web, mobile, admin, fixtures, notify, ui-web, ui-native: exit 0
Lint on the fix's API and web files: exit 0
```

My own checks (not kept in the repository): plans with every kind of guest and tester, the four cases of joining after a reset began, and joining before it was saved: all pass. The page loader against the real API: fails (finding 1). The script after a guest joins "booked": stops (finding 2).

Not run: browser tests, a real phone, the full suites, `infra/staging/test-staging.sh`, anything on staging.
