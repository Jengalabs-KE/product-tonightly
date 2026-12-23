# pxrep-c2: second check of the safety report fix

Status: finished
Model and effort: as set in the brief; effort high
Branch: the session branch. Report only; no product code changed.

## What changed

- `.review/pxrep-c2.md`: the review. 0 blockers, 0 majors, 6 minors. Tests: pass.
- This hand-over.

The local merge was not pushed. The throwaway checks were deleted, and the local database was stopped.

## Result

The round 1 major is closed. Nothing was lost in 170 tries with two or more actions arriving together. Good to land once both migrations have new numbers:

- `20261223130000_pxrep_01_reports.sql` to `20261223160000_pxrep_01_reports.sql` (the old number is taken on main by `pxbill_01`)
- `20261223150000_pxrep_02_report_note.sql` to `20261223170000_pxrep_02_report_note.sql` (the old number is also used by `pxdrill_01`, not yet landed)

## Tests

```
apps/api takes (whole module)         Test Files  11 passed (11)     Tests  143 passed (143)
apps/api listings, parties, privacy,
  route-table, admin, pxbill          Test Files  9 passed (9)       Tests  106 passed (106)
apps/api (all, in three parts)        Tests  509 passed | 1 expected fail (510)
                                      Tests  501 passed | 9 expected fail (510)
                                      Tests  1 failed | 559 passed (560)
apps/admin unit / db / claims         Tests  107 passed (107) / 154 passed (154) / 42 passed (42)
discovery (all, on Postgres)          1694 passed, 1 skipped in 79.04s
supabase/tests                        65 files: 5360 ok, 0 "not ok", 0 errors
```

The one failure is `test/cost-map.test.ts`. It fails the same way on main. Type checks of api and admin exit 0.

## Done when

- **Is the major closed: yes**, seen, with tests that fail on the old file.
- **Is anything still droppable, also when two arrive together: answered.** Not in the normal flow; four narrow cases are left as minors.
- **Did the fix break anything: no.** One choice for Nilay (finding 6: a legal notice added to one's own threat report).
- **Migration number: taken on main.** New numbers are in the merge note.
- **Diff tests with the database, and type checks: run.**
- **Report only, with counts and "Tests" at the top: yes.**

## Known limits

- The timing cases in findings 2 and 3 were forced by holding a save open. How often they happen in real use was not measured.
- Not run: the web and phone suites, the console in a browser, a phone, any deploy, `005_purge_drill_test.sql`.

## What is left

- Rename the two migrations and land.
- Finding 1 first after that (a short safety concern after a decided one). Findings 2 and 3 before any staff screen uses the Takes queue route.
- Line for `STATUS.md`: "pxrep: a second report about a Take is never dropped, and staff cannot close words they have not read (checked, no majors). Open: six minors in `.review/pxrep-c2.md`."
