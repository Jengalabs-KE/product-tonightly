# Review: hrsfix, round 1

Branch `oracle/hrsfix` at 7d45c0a3b, compared with the task's base edefa82f2. (The local `main` in this checkout is
far behind, so `git diff main...` shows the whole product; the base commit gives the 16 files of this task.)

Round: 1
Findings: 5
Blockers: 0
Majors: 1
1. [major] services/venue-crawl/src/venue_crawl/load.py:203 A weekly read can now wipe opening times we already had, without asking a person. The rule compares only how many days were read, and a closed day now counts. Suggested fix: also hold the read for a person when any day that is known in the stored week is null in the new one; change the first half of `test_a_closed_day_counts_as_read_and_an_unread_day_does_not` (tests/test_load.py:231), which today asserts the overwrite.
2. [minor] services/venue-crawl/src/venue_crawl/facts.py:258 A closed line about one date or one part of the venue is stored as the weekly answer: "Friday 25 December: closed" and "Sunday kitchen closed" both give that weekday `[]`. If the weekday's own line was not read, the app says "Closed" where "Not known" is right. Suggested fix: do not take "closed" from a line with a date, or with other words between the day and "closed".
3. [minor] apps/api/src/modules/venue/rules.ts:232 The venue's hours editor shows an unread day as Closed. "Still right", or saving only a holiday, then stores Closed as the venue's own answer, which outranks every other source. Suggested fix: tell the editor which days are not known and ask for them before saving.
4. [minor] services/venue-crawl/src/venue_crawl/facts.py:205 "Daily 10am-10pm, Sunday closed" gives Sunday 10:00-22:00, so the app says open on a day the site says is closed. The result is the same as before this change. Suggested fix: a closed day named on its own beats an every-day or range line.
5. [low] .handover/hrsfix-p1.md "Still treats an unread day as not open" leaves out services/trust (src/location.ts:81): a "Visited" Take is refused as "closed" on an unread day. Same as before. Suggested fix: add it to the list and to OPEN-ITEMS.md.
Tests: pass
Verdict: fix needed

## Finding 1 in detail

Two weekly reads of a made-up hours page, through the page reader and the writer with the tests' fake database:

| First read | Next read | Before this change | Now |
|---|---|---|---|
| Thu-Sun 6pm-2am | Mon-Wed closed; Thu 6pm-2am; "Fri-Sun 6-2" (cannot be read) | held for a person | written: Friday, Saturday and Sunday become `null` |
| Mon-Sat 10am-10pm | Mon-Fri 10am-10pm; "Sat 10-late" (cannot be read); Sunday closed | held for a person | written: Saturday becomes `null` |

- **What people see:** the app shows "Not known" for those days, and search stops treating the place as open then.
- **Why major:** the old code sent these cases to a person, and the review brief says a later read must not replace
  better hours.
- **What limits it:** the site must add a closed line and break another line in the same edit. The `venue_site` source
  is paused, so no live data is affected today. The old value also stays in `place_field_values`.
- The count-only rule already had a smaller gap: a stored Mon-Fri week is replaced by a Tue-Sat one. The suggested fix
  closes both.

## Was round 1 earned?

Yes. The brief has a "Done when" with tests. The hand-over lists the tests, typecheck and lint with counts (a summary,
not the raw output), the choices to check and the known limits.

## What was checked and is right

- **`parse_hours`:** 25 texts tried. Plain times, two spans, past midnight, "; Su off" and a later rule with days read
  correctly. "PH off" (before or after), "24/7" mixed with other rules, plain times after a rule with days, "off" alone,
  stray commas and empty text are all refused. No rule is wiped.
- **Database functions:** on a private database, `ranking.week_ranges` and the day-parts function give the same answer
  for a `null` day as for a missing day, with no error. `recompute_place_fields` and the hours review publish pass in
  `test_db.py`.
- **Other readers, by reading the code:** venue `weekOf`, the plan engine, table status, Ask's catalogue and the trust
  check all skip a `null` day without an error. The admin queue shows the value as it is.
- **Web and phone:** 12 moments compared, including Monday's late night running into an unread Tuesday, 5:59am and
  6:00am after an unread day, and a week with no open day. Both give the same line at every Nairobi time and in London.
  They differ for Los Angeles only because the phone's city table does not list that zone. That is older than this
  change, and both screens call the function with Nairobi time.
- **Rules:** no secrets, no test site address, no AI vendor named, no migration, no workflow change. The only web
  addresses added are `.example` and `.test` ones in tests.

## The builder's "left as before" items

| Item | Unchanged? |
|---|---|
| Search, feeds, plan engine, Tilly | Yes: an unread day counts as not open, as a missing day did |
| Venue's hours editor | The stored result is unchanged, but it now turns a day shown as "Not known" into "Closed" (finding 3) |
| Phone build made before this change | Yes: it reads `null` as "Closed" |
| "Fewer days" rule | No: it is weaker in the cases in finding 1 |

## Tests run

Through the heavy gate, on the branch as it is. Database tests used a private database built from the migrations,
which was dropped afterwards.

- Ingest `test_osm.py`, `test_hours.py`: 26 passed.
- Venue crawl `test_facts.py`, `test_load.py`, `test_db.py`: 113 passed. An earlier run had 6 failures caused by this
  review's read-only mount (those tests write a cache folder); they passed once that folder was writable.
- Web `lib.test.ts`: 24 passed. Phone `words.test.ts`: 23 passed.
- New tests against the old source: ingest 2 failed and venue crawl 8 failed, as the builder says. The web and phone
  ones were not run on the old source.
- Not run: lint, typecheck, a browser or phone screen walk.
