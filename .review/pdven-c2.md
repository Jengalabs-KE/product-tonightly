Check: 2
Fixed: 3
Still open: 0
Tests: pass

# pdven check 2: fix2 against round 2's three majors

Scope: `git diff 7fc58bcd 22914df3 -- services/ supabase/` only (fix2 and its tests), against majors 1, 2 and 3 of
`.review/pdven-r2.md`. Findings 4 to 8 of round 2 were left on purpose and are not counted again.
Reviewer: a fresh session that did not write this code.

## Major 1: bare-hour ranges read as overnight (`facts.py`): fixed

How I know: a probe script ran `facts.hours_from_line` on every line from the brief and my own mixed forms, on
this branch and on the pre-fix code (a scratch worktree at 7fc58bcd).

The seven lines that must give no hours now give `{}`. Before the fix they gave the overnight misreads:

| Line | 7fc58bcd | 22914df3 |
|---|---|---|
| Sat 10-4 | Sat 10:00-04:00 | {} |
| Sun 12-6 | Sun 12:00-06:00 | {} |
| Mon-Fri 11-4 | Mon-Fri 11:00-04:00 | {} |
| Sat 10 to 2 | Sat 10:00-02:00 | {} |
| Sat 9 - 1 | Sat 09:00-01:00 | {} |
| Sun 1-6 | Sun 01:00-06:00 | {} |
| Lunch Mon-Fri 11am - 3 | Mon-Fri 11:00-03:00 | {} |

The lines that must still read, read the same as before:
- "6pm-2am" gives 18:00-02:00.
- "18:00-02:00" gives 18:00-02:00.
- "10am-2am" gives 10:00-02:00.
- "Lunch 11 - 3pm Mon-Fri" gives Mon-Fri 11:00-15:00.
- "9-17" gives 09:00-17:00.
- "Mon-Thu 10am-10pm, Fri-Sat 10am-2am, Sun closed" gives Mon-Thu 10:00-22:00 and Fri-Sat 10:00-02:00, with no Sunday.
- "We're open 8am - 10pm every day" gives 08:00-22:00 on all seven days.

My own probes:
- These read right:
  - "Sat 10-4pm" gives 10:00-16:00.
  - "Sat 9 - 5pm" gives 09:00-17:00.
  - "Sat 1 - 6pm" gives 13:00-18:00.
  - "Sat 12 - 6pm" gives 12:00-18:00.
  - "Sat 11:30 - 3pm" gives 11:30-15:00.
  - "Sat 6:30 - 11pm" gives 18:30-23:00.
  - "Mon-Fri 9-17:30" gives 09:00-17:30.
  - "Mon-Fri 8am-17:00" gives 08:00-17:00.
  - "Sat 1000-1600" gives 10:00-16:00.
  - "Sat 22:00-04:00" gives 22:00-04:00.
  - "Sat 09:00-01:00" gives 09:00-01:00.
- Noon and midnight read right:
  - "Sat 12pm-12am" gives 12:00-00:00.
  - "Sat 12am-12pm" gives 00:00-12:00.
  - "Sat 11am-12am" gives 11:00-00:00.
  - "Sat 12-24" gives 12:00-24:00.
  - "Sat 0-24" gives 00:00-24:00.
  - "Sat noon-midnight" gives {}. The words are not read, so the line gives no guess.
- These give no hours. That is right: no guess is better than a wrong one.
  - "Sat 10am-4"
  - "Mon-Fri 9:30-5:30"
  - "Mon-Fri 11:30-3"
  - "Mon-Fri 9-5:30"
  - "Mon-Fri 9:00-5"
  - "Sat 10:00-4:00"
  - "Sun 12:00-6:00"
  - "Sat 12-6"
  - "Sat 18-2"
  - "Sat 10-12"
  - "Sat 12pm - 3"
  - "Sat 9am - 5"
  - "Fri 5pm-12"
- A misread remains. "Sun 1:00-6:00" gives 01:00-06:00, and "Sun 2:30-5:30", "Sun 3:00-11:00" and "Sun 2.00-6.00"
  read the same way. The code before the fix gave the same results. This form has minutes, so it is outside major
  1's rule (no am/pm and no minutes). See new finding 1.
- Some overnight lines are no longer read: "Fri 6-2am", "Fri 6pm-2", "Sat 8 - 1am", "Sat 10:30-2am",
  "Sat 18:00-2:00" and "Sat 11 - 12am". Before the fix, "Fri 6-2am" read correctly as 18:00-02:00. See new finding 3.

Tests: the 8 new lines in `test_hours_lines` fail on 7fc58bcd and pass here.

## Major 2: a `venue_site_hours` review could never be published, and was queued again every week: fixed

How I know: I read `load.py` and the new migration against the schema in `supabase/migrations/`. I compared the
function bodies line by line, and ran the new `test_load.py` tests on the code before and after the fix. The
database tests did not run (see Tests).

**The candidate carries what publish needs.**
- `_hours_decision` queues `{"type": "venue_site_hours", "place_id", "new_hours", "current_hours"}`, plus `url`,
  `venue` and `kind`.
- `test_load.py::test_an_hours_page_with_fewer_days_goes_to_a_person_and_changes_nothing` checks `place_id` and
  checks that `place` is gone. It fails on 7fc58bcd with KeyError 'place_id'.

**Publish writes the hours and recomputes the place.**
- The new branch is the first one in the type list. It runs only for `kind = 'venue_change'` with
  `fields.type = 'venue_site_hours'`. It checks the stored fields `f`, not `m`, so an edit cannot switch it on or
  off.
- It refuses any edit (22023). `admin_queue_decide` already refuses edits on a plain `publish`. Together, these
  mean the console's edit-and-publish is refused, and plain publish works.
- It needs `place_id` and a non-empty `new_hours` object (22023). The place must exist (P0002).
- It inserts a `place_field_values` row:
  - field `hours`, value `new_hours`
  - `source_id` and `licence_class` from the `venue_site` source row (`public_page`)
  - `fetched_at` set to the candidate's fetch time
  - confidence `coalesce(candidate, 0.7)`
  - `is_current` false
- Then it calls `private.recompute_place_fields(place, '{}', false)`. That call matches the only definition
  (b08_09: `uuid, text[], boolean`) and is the same call `admin_merge_candidate` makes.
- The insert fits the table (b08_03 line 128):
  - every column exists
  - `licence_class` passes its check
  - no unique index applies except one-current-per-field, and the row goes in with `is_current` false
  - the source switch trigger refuses the insert when the source is paused (55000), which is the kill switch
    working
  - the provenance trigger on `places` does nothing during the recompute (`tonightly.recompute = on`)
- The published value wins:
  - The candidate's confidence is NULL, so publish uses 0.7, the same as the job's own rows.
  - `recompute_place_fields` ranks by licence class, then confidence, then newest `fetched_at`.
  - The candidate was made in a later transaction than the stored week. The job commits once per page, and the
    database fills the candidate's `fetched_at` with `now()`.
  - So the published row wins among `venue_site` values, and `LAST_SITE_HOURS` returns it.
  - A venue claim or our own check still ranks above it.

**The next run queues nothing.**
- After publish, the stored value has the same number of days as the page.
- `len(new) >= len(current)`, so the hours are written and nothing is queued.

**A rejected item with the same hours is not queued again; changed hours are.**
- `DECIDED_NO` matches on source, type, URL and `new_hours` (jsonb equality, which ignores key order), with
  `q.state = 'decided'` and `q.decision in ('reject', 'hold')`. Those column values match the queue table's checks
  (b08_08 line 51).
- `test_load.py::test_hours_a_person_rejected_are_not_queued_again_but_changed_hours_are` fails on 7fc58bcd and
  passes here.
- Held items are only stopped for about 7 days (new finding 2).

**Edits are refused.** Checked in the SQL above.

**Removed or taken-down places are refused.**
- The unchanged check at the top of the function uses `m ->> 'place_id'`. The candidate now has `place_id`, so the
  check applies (55000) before the new branch.

**The function is otherwise unchanged (Look for 3).**
- I diffed lines 338 to 448 of `20261202170000_b21_01_admin_actions.sql` against lines 12 to 140 of the new
  migration. The only difference is the new branch, with `if p_cand.kind = 'place'` changed to `elsif`.
- The header line is unchanged: `language plpgsql security definer set search_path = ''`.
- No other migration redefines this function, and nothing grants it to anyone. `create or replace` keeps the
  owner and privileges, and the closing revoke matches b21_01 line 1741.
- The other candidate kinds behave as before: place, event, deal, and `venue_change` types other than
  `venue_site_hours`.
- Editing another venue change's type to `venue_site_hours` still goes to the old branch, and the
  `venue_changes.type` check refuses it (23514). That is right.

## Major 3: a lower-case URL opt-out did not block a path with capital letters (`fetching.py`, `cli.py`): fixed

How I know: I read `CaseBlindOptOutList`, `cmd_run` and `discovery.fetch.PoliteFetcher`, and ran the new
`test_cli.py` test on the code before and after the fix.

- `CaseBlindOptOutList.url_blocked` keeps the parent check, which covers domains with subdomains, URLs and social
  handles. It also compares `norm_url(url).lower()` with each stored URL in lower case, by exact match or as a
  path prefix.
- `OptOutList.load` builds `cls(...)`, so `cmd_run` gets the subclass. The database opt-outs are then added to that
  same object.
- `PoliteFetcher.get` sends the first request and every redirect hop through `_get_one`. `_get_one` asks
  `optout.url_blocked(url)` before it reads robots.txt and before the transport. So no request goes to a blocked
  page or a blocked hop.
- The final URL is the last hop, so it is checked the same way.
- `cmd_run` is the only place that builds a fetcher. `cmd_takedown` still uses the plain `OptOutList`, but it only
  writes the file and never fetches.
- Domain and venue opt-outs still work:
  - Domains go through the parent check.
  - Venues are checked in `job.py` line 86, through `fetcher.optout.venue_blocked`, which the subclass inherits.
  - `test_a_host_opted_out_only_in_the_database_is_not_fetched` and `test_source_optouts_scope_names_map_to_kinds`
    still pass.
- `test_a_url_opt_out_stored_in_lower_case_blocks_a_page_with_capitals_and_a_redirect_to_one` fails on 7fc58bcd.
  There, `/Menu-Page` and `/Old-Menu.pdf` were both requested. It passes here: the page gets no request, and
  neither does the redirect target.

## New findings

1. [minor] services/venue-crawl/src/venue_crawl/facts.py:181 Single-digit hours with minutes and no am/pm still read
   as early morning. "Sun 1:00-6:00" gives Sun 01:00-06:00, and "Sun 2:30-5:30", "Sun 3:00-11:00" and
   "Sun 2.00-6.00" read the same way. This is the same family as "Sun 1-6". The rule that only a 24-hour style end
   is certain is skipped as soon as either side has minutes. The fix did not cause it (7fc58bcd gives the same), and
   the usual forms (am/pm, or two-digit 24-hour times) read right, so I count it as an edge case.
   Suggested fix: change the test to `if not (strong(h1, m1, ap1) or strong(h2, m2, ap2)) and int(h2) < 13: return
   None`. Then "1:00-6:00" needs an end of 13 or more, the way "1-6" does, and "01:00-06:00" and "9-17:30" still
   read. Add the four lines to `test_hours_lines`.

2. [minor] services/venue-crawl/src/venue_crawl/load.py:148 A "hold" stops the same hours from being queued again
   for only about 7 days.
   - The retention sweep deletes candidates with `decision = 'held'` after 7 days
     (`20261208123000_pbp41b_01_good_for.sql:948`). The queue row then keeps a null `candidate_id`.
   - `DECIDED_NO` joins through `candidates`, so it stops seeing the hold. The next weekly run queues the same
     hours again.
   - Rejected candidates are kept for 12 months, so reject, the main "no" path, works as the brief asks. Hold is
     documented as "dropped after 7 days unless a second source lifts it", so asking again may be acceptable. But
     the fix hand-over and README say a hold also stops the same hours from being queued again.
   - Suggested fix: say in the README that a hold means "ask again in a week". If a hold must stop it for longer,
     record the decided hours somewhere that outlives the candidate (for example the queue row's `edit_diff`, or a
     small table keyed by page URL and hours).

3. [low] services/venue-crawl/src/venue_crawl/facts.py:184 Overnight ranges with am/pm on one side only are now
   left out.
   - "Fri 6-2am" was read correctly as 18:00-02:00 before the fix. "Fri 6pm-2", "Sat 8 - 1am", "Sat 10:30-2am",
     "Sat 18:00-2:00" and "Sat 11 - 12am" now give no hours.
   - This is safe (no hours rather than wrong hours), but a bar that writes "6 - 2am" gets no hours from that line.
   - Suggested fix, if wanted: when the end says "am" and the start, read as pm, gives a stretch within
     `MAX_OPEN_HOURS`, read it as overnight. That would also change the new test case "Sat 10 - 2am" to give
     22:00-02:00.

4. [low] services/venue-crawl/tests/test_db.py:199 The publish test depends on the wall clock.
   - The stored week is written with `fetched_at = NOW` (2026-12-09 06:00 UTC). The candidate takes the database's
     `now()`, and the published row wins only while the real clock is later than NOW.
   - Suggested fix: write the week at `NOW - timedelta(days=7)`, or set the candidate's `fetched_at` explicitly.

5. [low] services/venue-crawl/tests/test_db.py:207 Two cases have no test.
   - The "removed or taken down" test covers removed only, not a takedown hold (`admin_takedown_hold`).
   - No test checks that an edit on a `venue_site_hours` item is refused (22023).
   - Suggested fix: add both cases.

No other issue found:
- No secrets, no personal data (made-up `jiko.example` host and fixture names only), no hard-coded paths.
- No AI vendor name in the diff.
- No `main` change, and no workflow touched.

## Tests

Ran, in `services/venue-crawl`:
- `timeout 900 uv run pytest -q tests/test_facts.py tests/test_load.py tests/test_cli.py` printed two lines of dots
  (106 tests) and no failures. The project's `addopts = "-q"` together with `-q` hides the count line. The same
  run with `-o addopts=` printed: `106 passed in 0.58s`.
- To check the new tests catch the bugs, I ran the same three files from 22914df3 against the source at 7fc58bcd,
  in a scratch worktree: `11 failed, 95 passed in 1.93s`. The 11 that failed:
  - the 8 new `test_hours_lines` cases
  - `test_an_hours_page_with_fewer_days_goes_to_a_person_and_changes_nothing` (KeyError 'place_id')
  - `test_hours_a_person_rejected_are_not_queued_again_but_changed_hours_are`
  - `test_a_url_opt_out_stored_in_lower_case_blocks_a_page_with_capitals_and_a_redirect_to_one`

Not run:
- `tests/test_db.py`. This session has Postgres 16 binaries but no PostGIS, and `places.location` needs it, so a
  database cannot be built from `supabase/migrations` without installing packages or starting a container. I read
  the four new tests and the SQL against the schema. Apart from the two test gaps above, they should run:
  - the column names match
  - `psycopg.errors.ObjectNotInPrerequisiteState` is the 55000 class
  - `private.admin_publish_candidate(c, NULL, NULL)` takes a `candidates` row
  - the `staff` source exists for `admin_write_place_values`
- These are owed to the server gate:
  - `test_db_publishing_a_hours_review_writes_the_hours_and_the_next_run_queues_nothing`
  - `test_db_publishing_a_hours_review_for_a_removed_or_taken_down_place_is_refused`
  - `test_db_a_rejected_hours_review_is_not_queued_again_until_the_hours_change`
  - `test_db_other_venue_changes_still_publish_as_before`
- Command: `VENUE_CRAWL_TEST_DATABASE_URL=<db> uv run pytest -q tests/test_db.py`.
- No full suite was run, and no GitHub Actions.

Verdict: all three majors are fixed and the fix adds no blocker or major. Two minor and three low findings are left
for the open items, and the database tests are owed to the server gate.
