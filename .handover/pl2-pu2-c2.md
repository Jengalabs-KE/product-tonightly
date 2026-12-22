# pl2-pu2-c2: check of the third fix for pu2 (round 4)

Status: finished

Model: the one the brief named. Effort: high.

## Result

**Fix needed: no blockers, one major, one minor.** The report is `.review/pl2-pu2-c2.md`.

- All three points from round 3 are closed.
- New major: after a vendor purge, a place that another source names without a map point goes live at the centre of the city when that
  source is switched on. On main it stays hidden.
- New minor: members of a decided plan see such a place as "Listing removed" until then.

## What changed

Only two files on this branch: the report and this hand-over. No code changed. The merge and the test cases stayed on the local machine.

## Tests run

- Admin database: `Test Files  9 passed (9)`, `Tests  222 passed (222)`
- API contract, six files: `Test Files  6 passed (6)`, `Tests  85 passed (85)`
- API Ask: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- `supabase test db`: `Files=63, Tests=5344`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0
- Vendor import: `84 passed`. Own import: `41 passed, 3 skipped` (its database tests need a founder account).
- The first API and Ask runs did not start, because two shared packages were not built yet. They were built and both runs repeated; the
  lines above are the repeats.

## Done when

- Each round 3 point checked: yes, all closed.
- Did the fix break anything near it: yes, finding 1 (major) and finding 2 (minor). B27 market hiding and takedowns hold.
- Migration numbers: no two files share one.
- The tests the brief named were run: yes.
- Report written, nothing fixed: yes.

## Known limits

- The smallest fix for finding 1 was tried on a scratch copy only, and not for its third place (a name added later). The fix for finding 2 was not tried.
- Not run: the full API suite, discovery's Python tests, lint, typecheck, browser tests.

## What is left

- This was the last round allowed. The orchestrator or Nilay decides: make the small fix and check only that, or land with the major known.
- The branch this session was given does not follow the `cloud/tonightly-<task>` naming rule. Nothing was pushed anywhere else.
