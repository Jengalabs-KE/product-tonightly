# pxrep: safety reports are read before they are closed, and never come last

Status: finished
Model and effort: opus, medium
Branch: `claude/pxrep-build-402w5i` (the session's assigned name; land it under a neutral name, decision 146). Not merged with main's two newest commits; a trial merge had no conflicts.

All four findings of `.review/pf22-c1.md` were still true on main. Nothing was skipped.

## What changed

1. **A decision only settles the words staff read.**
   - Console: the Moderation page sends the report's `updated_at` with the decision. `private.admin_report_decide` refuses it when the report has changed, or when no version is sent. This covers every kind of report. Staff read "This report has changed since you opened it. Reload the page and read it again before you decide."
   - Takes API: each queue item has a `version`; `staffDecideReport` now needs it and answers 409 when the report has changed. A decision also no longer closes another person's report that came in after the queue was read. No web or phone screen calls this route today (searched).
   - Reporting a place or event: the open report is locked while words are added. If staff decide it first, the safety concern is filed as a new report. New safety words sent after a safety report was decided are filed too; the same words again are still a repeat.
   - Reports about Takes already filed a new report after a decision; a test now holds that.
2. **Party reports** are saved with a category and due times. A safety worry or harassment added to the same person's open report moves it up (before, it was thrown away), and the earlier words stay in the note. The migration gives open party reports the same, counted from when they were filed.
3. **Moving up to safety** writes the first fact in the note ("Also: It has closed.").
4. **The freshness check** counts different people per listing (`private.field_report_people`). The discovery role gets a number only and still cannot read who reported.

Migration: `20261223130000_pxrep_01_reports.sql`. Main's newest is `20261223110000`; `20261223120000` is used by another branch (pt1). Safe to run again.

## For whoever lands it

- **Deploy order:** the migration first, then the API and the console straight after, then discovery.
  - Between the migration and the new console, the old console cannot decide reports (it gets an error; nothing is lost).
  - Discovery's new code needs the migration.
  - A party report filed by the old API in that gap has no category. Running the migration file again fixes it.
- **Rolling back the console or API** also needs the old four-argument `admin_report_decide` back (`20261202170000_b21_01_admin_actions.sql`).
- **Files outside the brief's list, each needed by an item:** `apps/api/src/modules/takes` (moderation, contract, README, tests), `apps/admin/src/contract/admin.ts`, `apps/admin/src/lib/columns.ts`, the Moderation page, `apps/admin/scripts/db-apply.sh`, the admin test harness, `services/discovery/src/discovery/monitor.py`.
- `apps/admin/src/server` needed no change: the party fix is in what is saved, not in the order.

STATUS.md line:

> ## 23 Dec 2026: safety reports are read before they are closed (pxrep), ready for review
>
> Staff cannot close a report that changed after they opened it. Party safety reports now come first. A report moved up to safety keeps its first fact. The freshness check counts people, not rows. Deploy: migration, then API and console, then discovery.

## Tests

Only the changed files and those beside them, on a local database built from all 133 migrations, with made-up data.

```
apps/api listings, privacy            Test Files  2 passed (2)    Tests  40 passed (40)
apps/api parties                      Test Files  3 passed (3)    Tests  31 passed (31)
apps/api takes: moderation, text-hold Test Files  2 passed (2)    Tests  53 passed (53)
apps/api route-table                  Tests  11 passed (11)
apps/admin db: actions, review-fixes,
  rights                              Test Files  3 passed (3)    Tests  105 passed (105)
apps/admin unit: moderation, contract Test Files  2 passed (2)    Tests  15 passed (15)
discovery test_schedule.py (Postgres) 19 passed
supabase/tests 001_coverage (1861 checks), b30_takes (52 checks): no "not ok", no errors
```

Type check: api and admin exit 0. Lint of the changed folders exits 0.

`text-hold` "stay hidden until both are cleared" fails when the same test database is used twice. Main's code fails the same way (8 of 8 runs): the repeated text looks like a copied review and adds a third report. It passes on a fresh database, which is the normal way to run it.

Not run: the full suites, the console in a browser, any deploy.

## Done when

- **Each item has a test that failed first and passes now: yes.**
  - 1, places and events: failed on main's code. The old function takes no version, so a small stand-in accepted one and ignored it, as main does.
  - 1, Takes: main refuses the new field, so these two were shown to fail with the new checks switched off.
  - 2: the category test and the move-up test failed on main's code. The "several at once" test already passed there. The test for party reports already saved needs the migration; it was not run without it.
  - 3 and 4: failed on main's code (4 counted 5 for one person, expected 1).
- **Type check clean: yes.**
- **What only a real phone can show:** nothing here changes a phone screen, and none was tried. To look at by hand: report a place from a phone, add a safety concern while a staff member has the Moderation page open, and check that the staff member sees the refusal and, after a reload, the new words.

## Known limits

- **Takes, older and not changed:** a second report from the same person with the same or lower urgency is not stored, even with new words (for example "safety" first without a note, then with one). Moving a Take report up replaces the first reason, and its note if a new one is sent. Worth its own small task.
- A note holds 500 characters. If the new safety note fills it, the first fact is only in `field_reports`. On a full party note, older words are cut first.
- Takes: another person's report saved in the same few milliseconds as the queue is read can still be closed with it.
- After a place or event report is decided, a new report that is not about safety is still answered "we checked" for 24 hours and not stored (the existing rule).
- In the freshness check, deleted accounts count as one person per listing.

## What is left

A review by a fresh session, then landing.
