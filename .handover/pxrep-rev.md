# pxrep-rev: first review of the safety report work

Status: finished
Model and effort: opus, high
Branch: the session branch (its assigned name names a vendor; land it under a neutral name, decision 146).

## What changed

- Added `.review/pxrep-r1.md`, the report: 0 blockers, 1 major, 6 minors. Tests: pass.
- Added this hand-over. No code was changed. The local merge was not pushed.

## The result

- The four findings of `.review/pf22-c1.md` are fixed, also when a safety concern and a staff decision arrive together (150 tries, none lost).
- One major is left: a safety concern added to the same person's earlier report about a Take can be dropped. It is on main today and is not caused by this work.

## Tests run

```
apps/api listings, privacy, parties,
  route-table, admin                 Test Files  8 passed (8)      Tests  97 passed (97)
apps/api takes (whole module)        Test Files  3 passed (3)      Tests  62 passed (62)
                                     Test Files  7 passed (7)      Tests  71 passed (71)
apps/admin unit                      Test Files  13 passed (13)    Tests  107 passed (107)
apps/admin db                        Test Files  8 passed (8)      Tests  154 passed (154)
apps/admin claims                    Test Files  2 passed (2)      Tests  42 passed (42)
discovery (all, on Postgres)         749 passed in 39.86s
                                     945 passed, 1 skipped in 40.65s
supabase/tests (6 files)             0 "not ok", 0 errors on a fresh database
apps/api (all)                       Tests  1 failed | 1535 passed | 10 expected fail (1546)
```

The one failure (`test/cost-map.test.ts`) fails on main too.
Type check: api and admin exit 0. Lint of the changed folders exits 0.

## Done when

- Reviewed the build branch merged locally with main, merge not pushed: yes.
- Checked against findings 1 to 4 of `.review/pf22-c1.md`: yes, all four closed.
- Musts checked:
  - no safety concern closed by a decision on older words, also together: met, with one narrow gap for another person's report on the same Take (minor).
  - party reports carry a category and due time: met.
  - no report lost: not met for Takes (the major).
  - no report shown to the wrong person: met.
- Diff tests with the database, and type checks: run, pass.
- No steps to abuse anything in the report: yes.
- Report only, with counts and "Tests" at the top: yes.

## Known limits

- The console was not opened in a browser, and no phone was tried.
- The web and phone suites were not run. No file there changed.
- "Together" was tested with small time offsets on one machine, not under real load.
- The full API suite ran by mistake, not by plan. Its result is reported all the same.

## What is left

- Fix the major (Takes), and the minors if wanted, then a second review.
- A separate small fix on main for the cost map test.
