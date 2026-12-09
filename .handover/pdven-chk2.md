# Hand-over: pdven check 2

Status: finished
Model: opus, effort: high

## What I did

I checked fix2 (`git diff 7fc58bcd 22914df3 -- services/ supabase/`) against majors 1 to 3 of
`.review/pdven-r2.md`. The report is in `.review/pdven-c2.md`.

## Result

- Major 1 (bare-hour ranges read as overnight): fixed. All seven named lines now give no hours, and all seven lines
  that must still read do. I checked this with a probe on the code before and after the fix.
- Major 2 (an hours review could not be published, and was queued again every week): fixed.
  - The candidate now carries `place_id`.
  - The new migration's function matches the b21_01 body line by line, plus one branch. Its security settings,
    `search_path` and revoke are unchanged.
  - Publish writes the hours as the `venue_site` value and wins the recompute. The next run queues nothing.
  - A rejected item with the same hours is not queued again.
- Major 3 (a lower-case URL opt-out did not block a path with capitals): fixed. The page, every redirect hop and the
  final URL are checked before any request, and domain and venue opt-outs still work.
- New findings, none blocker or major:
  - minor: "Sun 1:00-6:00" still reads as 01:00-06:00. This was there before the fix.
  - minor: a "hold" stops the same hours from being queued again for only about 7 days, because the retention
    sweep deletes held candidates.
  - low: some overnight lines with am/pm on one side only, such as "Fri 6-2am", are no longer read.
  - low: the publish database test depends on the wall clock.
  - low: no database test covers a takedown hold or a refused edit.
- Tests:
  - The three targeted files pass (106).
  - The same tests on the pre-fix source: 11 failed, so the new tests catch the bugs.
  - `tests/test_db.py` did not run, because there is no PostGIS here. Its four new tests are owed to the server
    gate.

Nothing is left open from the three majors.

## Founder said

(nothing)
