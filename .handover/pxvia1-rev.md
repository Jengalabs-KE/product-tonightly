# pxvia1-rev: check of pxvia1, round 1 of 2

Status: finished
Model and effort: opus, high. Branch: `pxvia1-rev-yjebnc`. Reviewed commit: ac3ea67fe.

The report is `.review/pxvia1-r1.md`. **Verdict: may it land: no.** 0 blockers, 1 major, 5 minors.

**The major:** when a partner's event joins a listing another source made first, the page says "via PARTNER" but the link opens the first source's page. Seen with the real reader and writer on a local database. A small fix on the server was tried and works; it is written in the report.

## What changed

Only two files on this branch: the report and this hand-over. No code was changed. The fixes that were tried were taken out again.

## Tests run

| What | Count |
| --- | --- |
| Whole website, alone, on the reviewed commit | Test Files  233 passed (233), Tests  3119 passed (3119). First screens: 67 measured, 0 over 300.0 KB |
| Whole phone app, alone, on the reviewed commit | Test Files  195 passed (195), Tests  3091 passed, 2 skipped (3093) |
| API, 19 files on events and sources, merged with main at c54ae9121 | Test Files  19 passed (19), Tests  276 passed (276) |
| Contracts, merged | Test Files  30 passed (30), Tests  378 passed (378) |
| Website events pages, own settings, merged | Test Files  4 passed (4), Tests  25 passed (25) |
| New tests without the change | API 6 of 7 red, website 3 of 4, phone 5 of 6 |
| Page sizes, main and merged, both built here | 0 over 300 KB on both |

The first start of the website run is not counted: the shared packages were not built yet, so its files could not load. It was run again in full.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local database, its container service and the page servers are stopped.
- The five points of the task: 1 to 5 each have a section in the report.

## Known limits

- No real phone and no real screen reader. The phone app was its web build.
- Two more ways to the major were read in the code, not run.
- Main moved by one commit during the check. The work merges with it, but no test was run on that merge.

## Left

- The builder fixes the major and adds a test for it. Then round 2.
- Five rows for `docs/OPEN-ITEMS.md` are ready in the report. The orchestrator adds them at landing.
