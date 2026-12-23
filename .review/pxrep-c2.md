# pxrep, safety reports are read before they are closed: check of the first fix

Round: 2
Findings: 6
Blockers: 0
Majors: 0
Minors: 6 (1 still open from round 1, 5 new)
Tests: pass (one test file fails, and fails the same way on `main`)
Verdict: good to land, with new migration numbers (see "Merge note")

Reviewed: the fix branch at `8ef5172c1`, merged locally with `origin/main` at `8b122059c` (clean merge, not pushed), against `.review/pxrep-r1.md`.
Reviewer: a fresh session that did not write this code.
"Seen" means run here against a local database, with made-up data. "Read" means found in the code and not run.

## The questions asked

| Question | Answer |
|---|---|
| Is the major closed? | **Yes.** A second report about a Take moves up by how serious it is, not by the clock, and every word is kept. Seen for a day-old spam report, a threat then a safety concern, and safety twice. The new Takes tests fail 7 of 50 with the old file put back, and pass now. |
| Is any safety concern or report still droppable? | **Not in the normal flow.** Four narrow cases are left (findings 1 to 4). In finding 1 the person is told. In the other three they are not, but no screen uses those routes today. |
| Also when two arrive together? | **None lost** in 170 tries (table below). Two forced timings can still close words nobody read (findings 2 and 3). |
| Did the fix break anything? | **No.** One result of it needs a choice by Nilay (finding 6). |
| Is the migration number taken on main? | **Yes.** `20261223130000` is used on main by `pxbill_01`. Seen: the local stack stops with "duplicate key … (20261223130000) already exists". |

Both sent together:

| What | Tries | Lost | Staff decision refused | Staff decision went through |
|---|---|---|---|---|
| Take, from spam to safety | 40 | 0 | 20 | 20 |
| Take, a phone-number report while staff remove the Take for another report | 40 | 0 | 0 | 40 |
| Take, four reports from one person at once | 20 | 0 | no decision in this one | |
| Place, from "wrong hours" or safety to new safety words | 40 | 0 | 8 | 32 |
| Party, from spam to safety | 30 | 0 | 0 | 30 |

"Lost" means the new words were not on an open report afterwards. With the row locks taken out, one test fails for each of Takes, places and parties, so the tests hold the locks.

## The findings of round 1

| # | Result |
|---|---|
| 1 (major) | **Closed.** |
| 2 | **Still open**, as the hand-over says. See finding 2. |
| 3 | **Closed.** Nothing is cut. A full report answers "this last message wasn't added". |
| 4 | **Closed** when the harassment comes with words of its own. Two edge cases: findings 4 and 5. |
| 5 | **Closed** for places, events, parties and Takes. |
| 6 | **Closed.** The party test fails without the lock. |
| 7 | **Closed.** The helper is in `apps/api/src/lib/report-note.ts`. |

## Findings (all minor)

1. [minor] `apps/api/src/modules/listings/routes.ts:59`. **After a safety report on a place is decided, a short new safety concern within 24 hours may not be filed.**
   - Why: new words count as "said before" when they are any part of the old note. The fix stopped this for open reports (`hasLines`), but not here.
   - Seen: the decided note said "The fire exit is locked". A new safety concern saying "fire" was not stored. A new safety concern with no words was not stored either.
   - Also seen: "Something else: someone was hurt here", sent after a "wrong hours" report was decided, was not stored. Only the reason "Safety concern" passes the 24-hour wait. That is how it works on main.
   - Why minor: the person is told ("We checked your last report on this page. You can send another a day after that one."), and any new words under "Safety concern" are filed.
   - Smallest fix: compare whole lines, as `hasLines` does, and file a safety concern without words as a new report. Then add a test for each. **Do this one first.**

2. [minor, open from round 1] `apps/api/src/modules/takes/moderation.ts:374-378,404-414`. **Another person's words can be closed unread if they are being saved while the queue is read.**
   - Seen, with the save held open on purpose: a removal closed a second person's report whose new safety words were not on screen. It holds for words added to a report, not only for new reports.
   - Why minor: normally the gap is a few milliseconds, and no screen calls this route (searched). It becomes a major when a staff screen does.
   - Smallest fix: as in round 1. Send back the IDs and versions that were shown, and close only those.

3. [minor] `apps/api/src/modules/takes/moderation.ts:500-501`. **An appeal that is won closes the hidden report without checking for new words.**
   - Seen, with the order forced: staff hid a Take at the same moment as the reporter added a safety concern. The concern was kept and stayed in the queue. The author's appeal was then won, and the report closed as "appeal_overturned". The appeal list does not show the report's words.
   - Why minor: once a Take is hidden, a new report on it is refused and the person is told, so both must arrive together. No screen calls this route (searched). The staff console's own appeal does not close open reports (read).
   - It is on main today. It becomes a major together with finding 2.
   - Smallest fix: close only reports not changed since the hide. Leave the others open.

4. [minor] `apps/api/src/modules/parties/routes.ts:410-411`. **A party report without words is dropped when its reason already appears somewhere in the earlier words.**
   - Seen: "harassment: He ignores safety", then "safety" without words: nothing was added. "safety: harassment by the door staff", then "harassment" without words: nothing was added, and no one-hour first look was set. The person gets a normal answer both times.
   - Why minor: the report is already in the urgent part of the list, and no screen calls this route yet.
   - Smallest fix: compare whole lines with `hasLines`, and set the first-look time whenever harm is added.

5. [minor] `apps/api/src/lib/report-note.ts:21`, used by Takes and parties. **When a report is full, a new threat or harassment that does not move it up is refused, and no first look is set.**
   - Seen on a Take: a second threat on a full report got 409. Read: the same holds for a threat added to a full legal notice, and for harassment added to a full party safety report. In those two, the one-hour first look is not set.
   - Why minor: it takes about seven messages of full length from one person. The report is already urgent, and the person is told.
   - Smallest fix: set the first-look time even when the words do not fit, or let words about harm use the space kept above 3,800 characters. That space is limited too, so keep a last limit.

6. [minor, a choice for Nilay] `apps/api/src/modules/takes/moderation.ts:180,203-208`. **A legal notice added to one's own threat report takes that report away from moderators.**
   - Seen: a threat report with a one-hour first look became "legal" when the same person added a legal notice. A moderator who then tried to hide the Take got "Legal notices are decided by the founder". Before the fix, the legal notice was dropped and the moderator could act.
   - The hand-over says so and asks for a choice. The words, the first-look time and the due time are kept.
   - Why minor: neither the phone app nor the venue page offers "legal" as a reason, and nothing is lost.
   - Safest choice: let moderators hide such an item at once, and leave the final decision with the founder.

## Merge note, for whoever lands it

- **Merge conflicts:** none with main at `8b122059c`, where the tests ran. Main has since moved to `d826d8c9c` (venue claim pages). With that, only `STATUS.md` conflicts: keep both entries. The two share no other file, and that change has no migration. The tests were not run again on it.
- **Give both migrations new numbers.** Rename the files; their contents stay as they are:
  - `20261223130000_pxrep_01_reports.sql` to **`20261223160000_pxrep_01_reports.sql`**. The old number is on main (`pxbill_01`).
  - `20261223150000_pxrep_02_report_note.sql` to **`20261223170000_pxrep_02_report_note.sql`**. The old number is also used by `pxdrill_01` on a branch not yet landed, although the hand-over says no other branch uses it.
  - Both new numbers are free on every pushed branch today. No test or script names the old ones; they find the files by `_pxrep_`.
- Tested with these new numbers: 135 migrations applied in order on an empty database. Both pxrep files ran again without trouble.
- **Order:** both migrations, then API and console straight after, then discovery. The new API needs the longer note.
- **After the new API is up, run `20261223160000_pxrep_01_reports.sql` once more** (the hand-over gives the old name).
- Land under a name without a vendor (decision 146), as one new commit.
- **Not from this work:** `test/cost-map.test.ts` fails on main too, with the same four checks and the same line about `apps/api/src/lib/limits.ts`. Seen on both.

## Tests

On fresh local databases built from all 135 migrations, with the new numbers.

```
apps/api takes (whole module)         Test Files  11 passed (11)     Tests  143 passed (143)
apps/api listings, parties, privacy,
  route-table, admin, pxbill          Test Files  9 passed (9)       Tests  106 passed (106)
apps/api (all, in three parts)        Tests  509 passed | 1 expected fail (510)
                                      Tests  501 passed | 9 expected fail (510)
                                      Tests  1 failed | 559 passed (560)
  the one failure, on main alone      Tests  4 failed | 50 passed (54)
  the same, on the merge              Tests  4 failed | 50 passed (54)
apps/admin unit                       Test Files  13 passed (13)     Tests  107 passed (107)
apps/admin db                         Test Files  8 passed (8)       Tests  154 passed (154)
apps/admin claims                     Test Files  2 passed (2)       Tests  42 passed (42)
discovery (all, on Postgres)          1694 passed, 1 skipped in 79.04s
discovery test_schedule.py            19 passed in 9.03s
supabase/tests                        65 files: 5360 ok, 0 "not ok", 0 errors
```

With parts of the work taken out, to see that the tests catch it:

```
Takes file as before the fix          Tests  7 failed | 43 passed (50)
row lock out, Takes                   Tests  1 failed | 49 passed (50)
row lock out, places                  Tests  1 failed | 29 passed (30)
row lock out, parties                 Tests  1 failed | 27 passed (28)
```

- Type check: api and admin exit 0. Lint of the changed folders in api and admin exits 0.
- Not run: `005_purge_drill_test.sql` (it needs its own empty database; this work does not touch it), the web and phone suites (no file there changed), the console in a browser, a phone, any deploy.
