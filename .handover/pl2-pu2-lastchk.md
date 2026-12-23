# pl2-pu2-lastchk: the last check of pu2 (switching off a place source)

Status: finished

Model: opus, the one the brief named. Effort: high.

## Result

**No blockers, one major, two minors.** The report is `.review/pl2-pu2-lastchk.md`.

- The major from the last check is closed for the map, search and everyone outside the plan.
- It is still open for members of a plan that chose the place. They get the right name with a map point in the middle of the city, and the plan's
  Directions button uses that point. On main they get no place at all.
- The fix is one line in `plan_kept_place`. It was tried on a scratch copy and worked. It needs its own test.

## What changed

Only two files on this branch: the report and this hand-over. No code changed. The merge and the test cases stayed on the local machine.

## Tests run

- Admin: `Tests  155 passed (155)` (unit), `Tests  236 passed (236)` (database)
- API main suite, in three parts: `Tests  566 passed | 1 expected fail (567)`, `Tests  587 passed | 9 expected fail (596)`, `Tests  664 passed (664)`
- API Ask: `Tests  1 failed | 122 passed (123)`. API WhatsApp: `Tests  8 failed | 65 passed (73)`. The same nine tests fail on main.
- API takes, advisory, consents, seen, freshness, editorial: all passed (259 tests)
- Discovery: `1704 passed, 1 skipped` on a database, `1559 passed, 146 skipped` offline
- `supabase test db`: `Files=68, Tests=5551`, `Result: PASS`
- Vendor import: `84 passed`. Own import: `41 passed, 3 skipped`
- Type checks and lint of `apps/api` and `apps/admin`: clean

## Done when

The brief has no "done when" list. Its points, line by line:

- Fix branch merged locally with main, not pushed: yes, main at `936f6ee3e`.
- Each named major checked: yes. One, closed in part.
- Did the fix break anything: nothing new found. What it left open is finding 1.
- Faults already on main named apart: yes.
- All tests of each changed package, and type checks: yes. Some ran before main moved; the report says which.
- Landing needs and step numbers: yes, in the report. One clash with an unlanded branch.
- Report only, with counts at the top: yes.

## Known limits

- The screens were read, not opened in a browser. The API answer they use was run.
- The fix was run only against the case itself and the 82 `sourcequality` tests.
- The nine failing tests were compared with main, not explained.

## What is left

- Orchestrator or Nilay: make the one-line fix with a test, or land with the major known.
- Before landing: settle the clash over `admin_report_decide` with the idecide phone branch, and the step numbers of the other unlanded branches.
- This session's branch name does not follow the repository's naming rule. Nothing was pushed anywhere else.
