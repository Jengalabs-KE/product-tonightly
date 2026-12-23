Round: the one check of the last fix
Blockers: 0
Majors: 0
Minors: 3
Tests: fail (1 API test fails, and it fails on main alone in the same way; 1 more failed once from its own timing and then passed 4 of 4). Every database test passes.

Checked: branch `pl2-pu2-onefix-hx09aq` at `c9985eb36`, merged locally with `origin/main` at `40d5c1d1a`. No conflict. The merge was not pushed.
Main then moved to `909259897` (web pages and `STATUS.md` only). That merged clean too, and the web plan pages' tests were run on it.
Report only; no code was changed. "Migration" means `supabase/migrations/20261224020500_pu2_01_source_quality.sql`.
All cases ran on local databases with made-up data.

## What was asked

| Question | Answer |
| --- | --- |
| Is the major of the last check closed? | **Yes** |
| Does `admin_report_decide` keep the idecide-phone lines? | **Yes** |
| Do the database tests pass? | **Yes** |

### 1. The major: a decided plan sent its group to the middle of the city

Closed. Read through the real API (`getPlace`) as the plan's member and as someone outside the plan.

- Tried in six ways: the page switched off first, the vendor switched off first, or the vendor still running; each with "paused" and with "opted out".
- After the purge the member gets 404. With the page back on, still 404. So does the outsider. The last check found the same answer on main.
- When a running source gives a map point, both get the place at that point.
- The web plan page shows its Directions button only when `getPlace` answers, so it shows none here (read, not opened in a browser).
- A place that is only switched off, with no purge, is still kept for its plan at its real point.
- The new test does its job: with the one new line taken out, `Tests  2 failed | 82 passed (84)`; with it back, `Tests  84 passed (84)`.
- The API's other reads of a place's map point were looked through. Only the WhatsApp message, already on main and named in the last check, gives it out without checking the listing.

### 2. `admin_report_decide`

- Compared line by line with main's newest version (`20261224020200`). The only difference is the one added pu2 line.
- The function in the built database holds the version check, the check that a guest's words are not in the reason, the removal of the words, and the log mark.
- `idecide_phone_redaction_test.sql`: `Files=1, Tests=39`, `Result: PASS`. The admin test of the same rule passes with pu2 applied last.
- `db-apply.sh` was run on a built database. This function and `plan_kept_place` were the same before and after.
- The other functions this step copies from main also differ from main's newest only by the pu2 changes. No later step on main replaces any of them.

## Findings

No new fault. Two minors are carried over from the last check; the third is the side effect it worked out, now run.

1. [minor] Migration, `pu2_show_again` and `pu2_place_name_changed`. **After an ordinary listings page is purged, its map point can still be shown.**
   - Seen again: another page gives only the name. The plan's member reads the purged page's point after the purge, and the place goes live there when the other page is back.
   - The pin is in the right spot and no person's data is involved. The point should have gone with the purge.
   - Not touched by this fix, as its brief said.

2. [minor] `apps/admin/scripts/db-unapply.sh`. **The undo script shows purged places without the lost-point check.**
   - Read only. By the last check, the script stops with an error today and undoes everything, so it cannot do harm. Fix both together.

3. [minor] Migration, `plan_kept_place` with `pu2_spot_lost`. **A place that was purged once and came back is not kept for its plan when its new source is switched off.**
   - Seen: the place is back at a good point, then its page is paused. The plan's member gets 404, though the point is right. Other switched-off places are kept.
   - Nothing wrong is shown, and the place returns when the page is switched on.
   - Why: the note that a purge emptied the place is never cleared. Suggested, not tried: clear it when a running source gives a map point.

## Tests

On the merge with main `40d5c1d1a`, unless a line says otherwise.

- `supabase test db`, every file: `Files=70, Tests=5670`, `Result: PASS`. All 144 database steps build from zero.
  (A first run was cut off by this session's own copying of the database. This is the full second run.)
- `apps/admin` database: `Test Files  9 passed (9)`, `Tests  240 passed (240)`. Unit: `Test Files  17 passed (17)`, `Tests  159 passed (159)`
- `apps/api`, every file of its main suite, in three parts on three databases:
  `Test Files  49 passed (49)`, `Tests  593 passed | 1 expected fail (594)`;
  `Test Files  1 failed | 48 passed (49)`, `Tests  2 failed | 635 passed | 9 expected fail (646)`;
  `Test Files  49 passed (49)`, `Tests  670 passed (670)`
- `apps/api` Ask `Tests  124 passed (124)`, WhatsApp `Tests  82 passed (82)`, takes `Tests  143 passed (143)`, advisory `Tests  39 passed (39)`,
  consents `Tests  31 passed (31)`, seen `Tests  20 passed (20)`, freshness `Tests  20 passed (20)`, editorial `Tests  6 passed (6)`
- `services/discovery` with its database: `1813 passed, 1 skipped`
- `services/vendor-import` with its database: `84 passed`. `services/own-import`: `41 passed, 3 skipped` (those three need a database that was not set up)
- Type checks and lint of `apps/api` and `apps/admin`: clean
- Web plan pages (`src/consumer/plan`), on the merge with main `909259897`: `Test Files  22 passed (22)`, `Tests  619 passed (619)`

The two failures, both in `apps/api/test/contract/plans-late-close.test.ts`, which this branch does not change:

- "a vote that lands before the worker's lock look does not put it off": fails every time, 4 of 4 on main alone and 4 of 4 alone on the merge, with the same error. It is main's.
- "locks before it starts: the closing time is at the start": failed once in the full run, then passed 4 of 4 on the merge and 4 of 4 on main. The test reads the clock twice
  and is refused when a millisecond passes between the two. It is the test's own timing.

The nine API tests that failed on both sides in the last check now pass.

Not run: browser tests, `services/notify`, `services/ingest`, `services/warehouse` and `b08-suite.sh`.

## For landing

- Clean on main `909259897`. No two database steps share a number, and this step is the newest.
- Unlanded branches: `20261224020300` (pt5) and `20261224020400` (pxleftshare) have lower numbers but touch none of the same functions, and merge clean with this.
  `20261224020600` (pt3a) comes after. It merges clean if this lands as one new commit; if the branch's history is merged instead, 16 files conflict.
- `STATUS.md` asks for `20261223160000_pxrep_01_reports.sql` to be run once more after the new API is up. If that happens after this step, run `20261224020200` and then this step
  again. Otherwise the old report decision comes back, without the lines that take a guest's words out.
- Land it as one new commit. The branch's older history has author names the repository's rules do not allow.
- As soon as the step runs, it hides places and events whose sources are already off.

Verdict: the major is closed and nothing new is broken. No blocker or major stands in the way of landing.
