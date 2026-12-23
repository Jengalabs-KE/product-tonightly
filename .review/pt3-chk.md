Round: first check of pt3
Findings: 8
Blockers: 0
Majors: 2
Minors: 6
Tests: pass

Reviewed: `claude/tester-mark-demo-reset-hb32zt` at 46d4f8697, merged locally with `origin/oracle/stack-1224d` at 7debf0ce3. No conflict. The merge was not pushed. This session did not write the code.

In short: a tester with an account is safe. I could not make the reset change or remove one row of theirs, and no user can set or change a mark. Two things do not hold yet. A tester who opens a demo plan by its link **without an account** is not protected. And the database step can't run twice.

## What was asked, and what I saw

| Asked | Result |
| --- | --- |
| A demo reset never touches a tester's data | **Yes for accounts, no for link guests** (finding 1). I tied a tester to demo people by plan, crew, comments both ways and Takes, then compared every row in six schemas that names the tester, their plan, crew or Take: none changed |
| Demo plans never touch or show a tester's data | **Yes for accounts, no for link guests** (finding 1). A demo plan an account joined is not reused and not shown |
| Seed scripts never touch a tester's data | Yes. All five local seeds refuse a database with a tester or a code in it. The ranking and warehouse loaders already accept only their own databases. The order can still be the other way round (finding 5) |
| Testers never see demo people as real | Yes on every name read from the account. The label can't be taken off a demo person, even by a direct write. Gaps: findings 4 to 6 |
| The mark can't be set or changed by a user | Yes. Signed in and signed out: read, add, change, delete and calling the reset are all refused by the database |
| The database step runs twice | **No** (finding 2) |
| The step works on existing accounts | Yes. Tried on a database one step behind, with old accounts in it: used and cancelled codes are marked tester, demo numbers are marked and labelled, a staff account on a demo number is left alone, an unused code is not marked yet. One gap: finding 4 |

## Majors

1. [major] supabase/migrations/20261224070000_pt3_01_account_marks.sql:121-127 (`demo_reset`, the list of plans to protect), apps/api/scripts/demo-plans.mjs (`existingDemoPlans`), apps/web/src/consumer/viewas/demoPlans.server.ts (`plan.members.every`) **A tester who joins a demo plan by its link, with only a first name, is treated as demo data.**
   - All three places look at members with an account. None looks at `plan_guests`.
   - Seen: a guest "Tamu" joined "Demo: voting" and saved an allergy. "View as" still listed the plan, the demo plans script used it again, and the reset said "removed". The guest's row and their allergy were gone. Nothing in the output said a person was in it.
   - Joining with a first name stays open during the test (`docs/ops/TESTER-CODES.md`, "Still open"), so a tester can do this.
   - The hand-over lists it as a known limit. It is still tester data deleted and shown, which this task was to stop.
   - Smallest fix: treat a plan with any `plan_guests` row as shared, in all three places. "Open as guest" on "View as" makes such guests too, so those plans would then stay after a reset and be replaced by fresh ones. If that is not wanted, the reset can at least list the plan with its number of guests, and leave it unless a second option says so. That choice is Nilay's.

2. [major] supabase/migrations/20261224070000_pt3_01_account_marks.sql:9, :33, :46, :58 **The database step fails when it is run a second time.**
   - Second run: `relation "account_marks" already exists`. Nothing is changed by the failed run.
   - Real harm is low: `deploy.sh` runs each step once, in one transaction, and records it. It is a major only because the brief asks for it by name. Landed steps go both ways: of six I ran again, four passed and two (pt1, pt3a) fail the same way.
   - Smallest fix: `create table if not exists`, and `drop trigger if exists` before each of the three triggers. The rest can already run again.

## Minors

3. [minor] same file, `demo_reset` **A tester who joins a demo plan during the seconds a reset runs can be left in a plan with no organiser.** The plan is kept and the tester's own rows are untouched. But the organiser and one friend are then removed, because the reset does not see the new member. Seen with two connections. Smallest fix: when a plan is kept because the database refused, keep its demo people too, or undo the whole run and ask for another.

4. [minor] same file, `users_demo_label` **"Nobody else can wear the label" is not quite true.**
   - A link guest can: "Plano (demo)" was stored as typed in a tester's own plan.
   - An account already named "... (demo)" before the step keeps it, until the name is next saved.
   - Smallest fix: the same clean-up on `plan_guests.first_name`, and one update in the step for old names.

5. [minor] apps/admin/scripts/seed.ts, apps/mobile/src/features/me/dev/seed.ts, services/notify/scripts/seed-demo.ts **Seed first, testers second is not covered.** The seeds refuse a database that holds testers. But their people have no mark and no label, so if testers come to a seeded database later, they look real and the reset leaves them. Staging should not have been seeded this way; I could not look. Smallest fix: mark the seeded people demo, or have `createTesterCode`'s run sheet say to use a database with no seed.

6. [minor] scripts/takedown-drill-staging/cleanup.sql:18 **A drill venue seeded before this change can no longer be cleaned up.** The clean-up now looks only for "Drill Cafe (demo)". An older "Drill Cafe" stays live with no label, and nothing renames it. The hand-over says such rows are live on staging. Smallest fix: accept both names, or rename the old rows in the step.

7. [minor] same file, `account_marks_guard` **"A mark never changes" holds for a change, not for a delete and a new row.** With the server's own key, and no tester code left, a tester's mark can be deleted and set to demo. No API route does this and no user can. Smallest fix: `revoke delete ... from service_role`; account deletion runs with the owner's rights and does not need it.

8. [minor] docs/legal/19-tester-privacy-check.md **The tester mark is not on the list of what we store.** The builder left it for the page's owner. It should land with this work.

## Tests run on the merge

```
API, 8 files: demo reset, demo plans, all of test/auth
 Test Files  8 passed (8)
      Tests  158 passed (158)
API: people, privacy, no leaks, guest routes, guest place, my data, plan guests, feedback
      Tests  149 passed (149)
Web: view-as, demo plans list, invite and neighbours
 Test Files  6 passed (6)
      Tests  70 passed (70)
Web kit, kit3 and v2        Tests  341 passed (341)
Phone kit, kit3 and v2      Tests  322 passed (322)
Fixtures                    Tests  37 passed (37)
Database tests (pgTAP), every file in supabase/tests: 5814 ok, 0 not ok, every file exit 0
infra/staging/test-staging.sh: 0 FAIL
Type checks: api, web, mobile, admin, fixtures, notify, ui-web, ui-native: exit 0
Lint on the main changed files: no errors printed
```

- One web test failed once: `browserKeys.test.tsx`, "takes all of it", in the first run, beside the API and database tests. It then passed 14 times out of 14, 12 of them under load. This work does not touch that file. I did not catch the cause.
- Speed: a dry run over 11 plans and people took 0.4 seconds with 20,000 places and 2,000 people.
- Not run: browser tests, a real phone, the takedown drill, the seed scripts themselves (their guard was tested through the API tests and by reading), anything on staging.
