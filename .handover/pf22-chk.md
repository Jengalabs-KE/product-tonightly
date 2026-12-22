# pf22-chk: check of the report and claim links fix, round 2

Status: finished

- Ran as: model opus, effort high, as the brief set.
- Checked: `origin/claude/tonightly-first-screen-fix-6v7d01` at `340ced06` against `origin/main` at `76cfb9e5`, on a local merge that was not pushed.
- Result: 0 blockers, 0 majors, 6 minors. Verdict: ready to land. The report is `.review/pf22-c1.md`.

## What changed

Two files on this branch: `.review/pf22-c1.md` and this one. No product code. The fix branch and main were not touched.

## Tests run

```
packages/contracts (all)            Test Files  22 passed (22)     Tests  315 passed (315)
apps/api listings, route-table,
  privacy, parties                  Test Files  7 passed (7)       Tests  79 passed (79)
apps/api takes (whole module)       Test Files  10 passed (10)     Tests  130 passed (130)
apps/web (all)                      Test Files  107 passed (107)   Tests  1787 passed (1787)
apps/web first-screen-check.mjs     58 measured, 0 over 300.0 KB   Budget kept.
apps/admin unit                     Test Files  10 passed (10)     Tests  95 passed (95)
apps/admin db                       Test Files  8 passed (8)       Tests  148 passed (148)
apps/admin claims (unit and db)     Test Files  2 passed (2)       Tests  42 passed (42)
apps/mobile (all), second run       Test Files  114 passed (114)   Tests  1827 passed | 2 skipped (1829)
apps/mobile (all), first run        Test Files  1 failed | 113 passed (114)   Tests  1 failed | 1826 passed | 2 skipped (1829)
apps/mobile me/screens.test alone   Test Files  1 passed (1)       Tests  50 passed (50)
```

- The one failure in the first phone run was `me/__tests__/screens.test.tsx` ("off then on brings WhatsApp back too"). This branch does not touch it. Another suite was running at the same time. It passed alone and in the second full run.
- Typecheck: contracts, api, web, admin and mobile all exit 0. Lint of the changed files printed no problems.
- Before the clean runs, some API and web test files could not start because the shared packages were not built in the fresh copy. They were built and every file was run again.
- Not run: the rest of the API suite, `services/notify`, the discovery service, the browser tests, and the phone app on a device.

## Done when

- Are the four majors closed: yes, all four. Each was run here, not only read.
- Is each minor closed as said: yes for 5, 7 to 12 and 17. 6 is closed with one small gap (finding 3). 15 is closed in part, as the hand-over says. 13, 14 and 16 are still open, as said.
- Did the fix break anything near it: two small things. Party safety reports now sort last in the staff list (finding 2; no screen sends them today). The old API cannot file system reports on the new index (finding 5; start the new API first).
- How to settle merge conflicts: none today. What to keep if main moves, and for the pf20 branch, is in the report.
- No two migration files share a number: yes, checked on the merge (129 files).
- Contracts, API (files touched), web, admin and phone tests, typecheck and the first-screen check: run, counts above.
- Report written, nothing fixed: yes.

## Known limits

- The timing cases in finding 1 were run against the API and the database, not by clicking in the staff console.
- Browser tests were not run again. The fix session ran the report and claim ones.
- This branch's name breaks the naming rule in CLAUDE.md (decision 146). The brief assigned it.

## What is left

Landing, by the orchestrator. Then findings 1 and 2; finding 2 before any "Report this party" button ships.

No Founder messages were typed in this session.
