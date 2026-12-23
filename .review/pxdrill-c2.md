Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 6
Tests: pass
Verdict: ready to land, once the migration has a new number (minor 1).

1. [minor, do at landing] `supabase/migrations/20261223190000_pxdrill_01_takedown_followups.sql`. No other pushed branch uses this number. But main now holds two later ones, `20261223200000` and `20261223210000`. A database that has those can refuse this file as out of order. Fix: give it a number later than the newest on main at that moment. `20261223230000` is taken by another pushed branch. Nothing else in the code names the file. Applied last, after main's `20261223210000`, it works: all 68 database test files pass.
2. [minor, Nilay decides] Only staff see the tag "venue taken down". Nilay's words of 22 Dec 2026 were "Keep it on events" and "but it can have atag or somrething to inform". The first half is done. The first review of pf18 reads the second half as a tag for the people who use the app. The fix's hand-over says so and lists it as left to do. It needs its own row in the plan.
3. [minor, open from round 1, number 9] `apps/mobile/src/features/onboarding/phonePlans.ts:67-75`. A plan the person removes while the clean-up is writing can come back on the phone. The window is very short. The code is the same as in round 1. Fix: read each slot again just before writing it.
4. [minor, by reading] `apps/admin/src/server/data.ts:232`, `:246` and `:363`. The console's event pages, and requests about a place, read the new table. If the console goes live before the migration, they show an error. The hand-over does not give the order. Fix: write "migration first, then the console" in the hand-over and STATUS.md.
5. [minor, main does the same] When the nightly job runs, it takes the place link off an event at a closed venue. That event is then found in search again and can have ticket alerts. The fix does not make this worse, and the runbook now says it. The staff tag stays. Fix, later: let those rules read the tag too.
6. [minor, main's own test] `apps/web/src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links". It fails now and then on a busy machine, with and without this branch. See "Tests that depend on timing".

# pxdrill, check of the first fix

Checked: `origin/claude/pxdrill-fix1-hs0irk` at 8c6a5d47e, merged locally with `origin/main`. The merge was not pushed. Main moved twice during the check, so it was merged three times: at 3892a1512, 108d11856 and 8ff0ca1cf. No conflict each time. Made-up data on throwaway local databases only. No code was changed.

## Are the four majors closed?

Yes, all four. The fix no longer writes to events at all. It only adds a tag with two IDs and a date.

| Major of round 1 | Now | How it was checked |
| --- | --- | --- |
| 1. The venue's name was taken off its events | Closed | 5,000 events before and after the migration: the same checksum, so no column changed. 1,498 should be tagged, and 1,498 are |
| 2. The nightly job stopped updating time and price | Closed | The branch's test, 4 cases. Also a new case of my own: the job runs while the venue is held, the request is rejected, the job runs again. Time, price and link are right each time, the same as on main |
| 3. Older rules lost the link to the venue | Closed | The test that failed in round 1 passes: `pdytb_youtube_counts_test.sql`, 44 ok. Video counts, ticket alerts and search see the closed venue. Feeds and collections: by reading, the link they use is untouched |
| 4. A purge left the source's words in the tag | Closed | The tag has no text column. After a purge the words are not on the event, in its history or in the tag, and the tag is gone |

## Do the database tests that pass on main pass again?

Yes. All 68 files on the newest merge: 5543 ok, 0 not ok.

## Can a drill harm real data?

No.

- The branch does not change the two drill scripts. It adds one line to a test list.
- `scripts/takedown-drill.sh`: the whole database had the same checksum before and after the drill.
- `infra/jobs/takedown-drill.sh`: it builds its own database and drops it. Nothing was left behind.
- Nine unsafe targets were refused before anything connected: five database names and four addresses.

The **migration** runs on the real database when it is deployed. It does not change events or places. It adds tags, and it adds a warning to waiting questions that may be about a removed listing. On 20,000 places, 5,000 events and 2,000 waiting questions it took 1.1 seconds. Round 1 measured 6.2 seconds for the old version, on another data set.

## Did the fix break anything?

Nothing was found.

- **Console queries on a real REST server.** The console's tests do not use one. The new event list, the filter and the list on a takedown request give the right rows.
- **Who reads the tag.** Staff do. A signed-in person gets none, and a visitor is refused.
- **Takedown while the nightly job writes.** The takedown waits for the job and goes through. Main waits for the same time.
- **Deleting an event** deletes its tag.
- **Page sizes.** 63 pages measured, none over 300 KB. The biggest is `/me` at 297.8 KB. Round 1's worry about `/plans/<id>` is gone, because main made that page lighter.

## Minors of round 1

| Number | State |
| --- | --- |
| 5, the number was used twice | Closed, but see minor 1 above |
| 6, 7, 8, 11, 12 | Gone with the old part 6 |
| 9, a removed plan can come back | Open, minor 3 above |
| 10, a kept plan loses a place that is only hidden for a while | Written in the runbook as a known limit |
| 13, a page at the size limit | Closed by main |

## Tests run

On the newest merge (main at 8ff0ca1cf):

    database tests, all 68 files:             5543 ok, 0 not ok
      pxdrill_takedown_followups_test.sql:    66 ok, 0 not ok
      pdytb_youtube_counts_test.sql:          44 ok, 0 not ok
      ps2013_takedown_drill_test.sql:         175 ok, 0 not ok
      005_purge_drill, 010_purge_guard:       72 ok and 25 ok, 0 not ok
    takedown drill, official script:          162 passed in 6.16s
    web, pf27 and pf27fix:                    Test Files 2 passed (2); Tests 72 passed (72)
    web page sizes:                           63 measured, 0 over 300.0 KB
    typecheck web, api, console, phone, agents:         no errors
    lint of the changed files in those five:            no errors

On the merge one step earlier (main at 108d11856):

    discovery, all tests, on Postgres:        1699 passed, 1 skipped
    console, database and unit:               Test Files 23 passed (23); Tests 272 passed (272)
    api, 4 files near the change:             Test Files 4 passed (4); Tests 27 passed (27)
    agents: finder, extract, start:           Test Files 5 passed (5); Tests 180 passed (180)
    phone: onboarding and plan:               Test Files 20 passed (20); Tests 272 passed | 2 skipped (274)

On the first merge (main at 3892a1512):

    older drill script:                       passed: 175 and 72, PASS (without the warehouse step)

### Tests that depend on timing

Two of main's own tests failed at first, while several test jobs ran at once. The branch does not change the code they test.

- **Web**, "a refused refresh clears kept plans and opened links". Under the same extra load it failed in 3 of 9 runs with the branch and 1 of 9 without. It passed every time on a quiet machine. These numbers are too small to say whether the branch makes it more frequent.
- **Phone**, "asks for the terms with no address to say so ... a second Next keeps the list". It failed once. It then passed in 6 runs alone and in 2 full runs.

Both are counted as passed, because they pass on their own and one of them also fails on main.

## Not run

- The other API, web and phone tests, and the warehouse step.
- The console in a real browser, a real phone, and staging.
- The drill image was built without the DuckDB web extension. The drill does not use it.
