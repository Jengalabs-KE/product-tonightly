Round: last
Findings: 3
Blockers: 0
Majors: 1
Minors: 2
Tests: fail (9 tests fail, and the same 9 fail on main; none fails only with this branch)

Checked: branch `product-tonightly-review-fixes-4yfwxr` at `774e1709d`, merged locally with `origin/main` at `936f6ee3e`. No conflict; the merge was not pushed.
Main moved during the check. The first half ran on the branch with main `90af6932a`, which it already contains. "Tests" says which run is which.
Report only; nothing in the code was changed. "Migration" means `supabase/migrations/20261224010000_pu2_01_source_quality.sql`.
Every case was run on local databases with made-up data, one with main's steps and one with the branch's, unless it says "read only".

## The major from the last check

**A purged place going live at the middle of the city: closed for the map, search and everyone outside the plan. Still open for the members of a plan that chose the place (finding 1).**

- Closed in all three orders (page paused first, vendor paused first, vendor still running), for a vendor, for our own scraper, when only the map
  point was the purged source's, and when "opted out" is used in place of "paused".
- Closed for a name added later by a running source. A map point added later, by a source or by staff, brings the place back at that point.
- A place that staff hid or merged away stays hidden when a map point arrives.
- Its minor (members see "Listing removed" at the middle of the city) is still open. It is part of finding 1.

## Findings

1. [major] Migration, `private.plan_kept_place`. **After a purge, a decided plan sends its group to the middle of the city.**
   - How to trigger: a plan has chosen a place. A vendor gave its name and map point; a listings page gave the name only. The page is paused, the
     vendor is purged, the page is switched on.
   - Seen through the real API (`getPlace`): the plan's member gets the right name with the point -1.305, 36.875, the middle of Nairobi's box. The real
     point is -1.29, 36.78. Someone outside the plan gets 404. While the page is still off, the member gets "Listing removed" at the same wrong point.
   - On main the member gets 404 at both steps.
   - Why it matters: the web plan page builds its "Directions" button from this point (`apps/web/src/consumer/plan/Decided.tsx:201`). The web and phone
     night screens load the place with the same call. The name looks right, so nobody would notice. (Screens: read only.)
   - It lasts until a running source gives a map point. Before the last fix the name was also right and the point wrong, for everyone.
     So the fix closed this for everyone else and left it for these members.
   - The last check counted the "Listing removed" half as a minor and said it had not looked at what the app shows. The right name and the Directions button make it a major.
   - Smallest fix: in `plan_kept_place`, inside the first `exists`, add `and not private.pu2_spot_lost(p)`. Tried on a scratch copy: the member gets
     404 at both steps, as on main, and `sourcequality` gives `Tests  82 passed (82)`. It needs one new test for the member's read.
   - Side effect of that fix: a place that was purged once and has since come back is no longer kept for its plan if the source of its new map point is switched off (worked out, not run).

2. [minor] Migration, `pu2_show_again` and `pu2_place_name_changed`. **A purged page's map point can be shown again.**
   - How to trigger: as above, but the purged source is an ordinary listings page or an open data set, not a vendor or our own scraper. The other
     page gives only a name.
   - Seen: the place is `live` at the purged page's exact point, with no stored value behind it. The address is cleared. On main the place stays hidden.
   - Why: main replaces the point only for vendors and our own scrapers. For other sources it stays in the hidden row, and the new check looks only for
     the replaced point.
   - Counted as a minor: the pin is in the right spot, another source names the place, and no person's data is involved. But the point should have gone with the purge.
   - It was there before the last fix and no earlier check reported it. Suggested fix, not tried: note at the purge that the place lost its map point, and have `pu2_spot_lost` read that note.

3. [minor] `apps/admin/scripts/db-unapply.sh`, the "show again" step. **The undo script would put such a purged place live at the middle of the city.**
   - It shows every place on the switch's list without the new check. Its statement was run alone: hidden before, `live` at the middle of the city after.
   - It cannot happen today, because the script stops with an error and undoes everything (see below). It is a local tool. Fix it with the same condition before anyone repairs or copies the script.

## Already on main, not counted

- A purged place that a running source still names by name only can be put live again at the middle of the city by any job that writes `live`
  (the statement a rejected takedown uses was run; discovery's next write is read only). Same result on main and on the branch.
- The WhatsApp message with a directions link reads the chosen place without checking that it is listed (`apps/api/src/modules/whatsapp/jobs.ts`, `winnerSlot`; read only).
- `db-unapply.sh` fails on main with the same error (a trigger from pf18 needs a function it drops). For the same reason the "without" half of
  `b08-suite.sh` runs no checks, so that script now proves only that nothing fails with the branch.
- Nine API module tests fail on main and on the branch alike: 1 of Ask (`level1.test.ts`, "with every free host at its limit") and 8 of WhatsApp. On the
  older main only 2 of those WhatsApp tests failed, so the newest main change may have added 6. The cause was not looked for.

## Near the fix, tried and held

- Functions, triggers and read rules on both databases were compared. The six functions this step copies from main differ from main's only by the pu2 lines,
  `admin_report_decide` and its version check included.
- Pausing and resuming with no purge: hidden, then live at the same point.
- 1,000 places loaded, their source paused and resumed: no slower than main.
- A purged place that came back, then lost the source of its new point, stays hidden when only the name's source is back. Cautious, not wrong.

## For landing

- **Main merged: `936f6ee3e`.** Clean. No two database steps share a number. Main's newest is `20261224000100`; this one is `20261224010000`.
- **Clash with an unlanded branch.** Branch `idecide-phone-redaction-hw1s13` also replaces `admin_report_decide`, in step `20261224000300`. Its number is lower, so on a
  fresh database this step would remove its handling of private details in a reported suggestion. On a database that already has this step, that one would remove the pu2 line. Whichever
  lands second needs a higher number and both changes in that function. The two branches also conflict in `db-apply.sh`, the admin test harness and `STATUS.md`.
- Other unlanded steps have lower numbers too: `20261224000200` and `20261224000500` (idecide), `20261224005000` (pt3a). If this lands first, they need new ones.
- `STATUS.md` asks for `20261223160000_pxrep_01_reports.sql` to be run once more after the new API is up. Do that before this step, or run this step again after it.
- Land it as one new commit. The branch's older history holds commits whose author name the repository's rules do not allow.
- The step hides places and events whose sources are already off, as soon as it runs. No source was switched off or purged on any database except made-up ones in local test databases.

## Tests

On the merge with main `936f6ee3e`:

- `apps/admin` unit: `Test Files  17 passed (17)`, `Tests  155 passed (155)`
- `apps/admin` database: `Test Files  9 passed (9)`, `Tests  236 passed (236)`
- `apps/api`, every file of its main suite, in three parts on three databases:
  `Test Files  48 passed (48)`, `Tests  566 passed | 1 expected fail (567)`;
  `Test Files  48 passed (48)`, `Tests  587 passed | 9 expected fail (596)`;
  `Test Files  48 passed (48)`, `Tests  664 passed (664)`
- `apps/api` Ask: `Test Files  1 failed | 14 passed (15)`, `Tests  1 failed | 122 passed (123)`. Main: `1 failed | 13 passed (14)`, `Tests  1 failed | 116 passed (117)`; the same test.
- `apps/api` WhatsApp, run alone: `Test Files  5 failed | 3 passed (8)`, `Tests  8 failed | 65 passed (73)`. Main: the same line and the same eight tests.
- Type checks and lint of `apps/api` and `apps/admin`: clean.
- `apps/admin/scripts/b08-suite.sh`: exit 0 (its limit is above).

On the branch with main `90af6932a` (the newer main changes none of this code, except shared contracts and `services/notify`):

- `apps/api` modules: takes `Tests  143 passed (143)`, advisory `Tests  39 passed (39)`, consents `Tests  31 passed (31)`, seen `Tests  20 passed (20)`,
  freshness `Tests  20 passed (20)`, editorial `Tests  6 passed (6)`
- `services/discovery` on a real database: `1704 passed, 1 skipped`; offline: `1559 passed, 146 skipped`
- `supabase test db`, every file: `Files=68, Tests=5551`, `Result: PASS`
- `services/vendor-import` with its database: `84 passed`. `services/own-import`: `41 passed, 3 skipped` (its database tests need a founder account).
  Both ran outside their Docker image, which could not be built here.

The suites pass on findings 1 to 3 because no test covers them.

Not run: browser tests, `services/notify`, `services/ingest` and `services/warehouse` (not changed by this work).

Verdict: one major left. The fix is one line and was tried; it needs its own test. No further round follows, so the orchestrator or Nilay decides.
