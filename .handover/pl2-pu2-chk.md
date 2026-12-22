# pl2-pu2-chk: check of the second fix of pu2 (switching off a place source), round 3

Status: finished

Model: the one the brief named. Effort: high.

## Result

Fix needed: 0 blockers, 1 major, 2 minors. The report is `.review/pl2-pu2-c1.md`.

- The round 2 major is closed for ordinary sources. It is still open for our own scrapers and vendors: a place taken down from a
  paused own scraper becomes public again when any other source is switched on.
- The round 2 minor (rollback script) is closed.
- The fix opened one minor: a purged place can now be booked by a plan that never chose it.
- The migration is `20261222170000`. No two files share a number on the merged tree.

## What changed

Only `.review/pl2-pu2-c1.md` and this file. No code. The merge was local and was not pushed.

## Tests run

On the local merge of the branch at `118057f8` with main at `8b1ecd66`:

- Admin `sourcequality quality rights`: `Test Files  3 passed (3)`, `Tests  128 passed (128)`
- Admin all database tests: `Test Files  9 passed (9)`, `Tests  218 passed (218)`
- API contract `source-switch-paths places-switched-off-search plans-repick-asks`: `Test Files  3 passed (3)`, `Tests  38 passed (38)`
- API Ask `event-source-switch`: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- `supabase test db`: `Files=63, Tests=5344`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0

## Done when

- Both round 2 points checked: yes. The major is part closed, the minor is closed.
- Checked whether the fix broke anything near it: yes, one minor found.
- Migration number checked: yes, no clash.
- Admin database, API contract and migration database tests run: yes, all pass.
- `.review/pl2-pu2-c1.md` written with the report lines asked for: yes.

## Known limits

- Not run: the full API suite, discovery's Python tests, lint, typecheck, browser tests.
- The suggested fix for the major was tried on a scratch database only. It is not in any branch.
- The assigned branch name breaks the repository's branch naming rule. Land under another name.

## What is left

- Fix finding 1, with a test for an own scraper and for a vendor. Fix findings 2 and 3, or list them as known limits.
- Then one more short check of that change.

## Founder said

Nothing typed in this session.
