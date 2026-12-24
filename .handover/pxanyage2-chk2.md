# pxanyage2-chk2: second check of the age-rating branch, after the fix

Status: finished
Model and effort: the model the brief set, high, as the brief set them. The session cannot confirm its own effort setting. No helpers.
Kind: review. No `## Founder said`: Nilay typed nothing here.
Branch: `pxanyage2-chk2-9z5wfk`

Report: `.review/pxanyage2-chk2.md`

## Result

Blockers 0, majors 2, minors 10. Tests: fail. **One more small fix, then land.**

The four old majors are closed. The fix brought two new ones:

1. **"No bars" now gives only bars.** "Dinner, no bars" gave 5 bars; before the fix it gave 5 food places. It always happens for a guest asking on a plan link, and for everyone when the model is off, failing or over its budget.
2. **Food events called "supper club" are dropped from web finds**, because any "club" is taken for a nightclub. Four agent tests fail because of it.

Also fix before landing: `packages/ranking/sql-tests/b25_001_rights_test.sql` needs `is_kept_out` on its list (minor 2).

## What changed

- Merged `pxanyage2-fix1-525s0m` (`e18fa9c26`) with `origin/main` (`b474be546`). No clash: main was already inside it. The merge is `073b8fd27`.
- Wrote the report and this file. No product file was changed.

## Tests run

- API, whole: `Tests  825 passed (825)`, `Tests  831 passed | 9 expected fail (840)`, `Tests  781 passed (781)`
- API ask: `Tests  161 passed (161)`. API advisory: `Tests  2 failed | 37 passed (39)`, the same 2 on main
- API takes 154, freshness 20, editorial 6, consents 31, whatsapp 108, seen 20, all passed
- agents: `Tests  4 failed | 2777 passed (2781)`; the 3 files that fail pass on main, `Tests  93 passed (93)`
- ranking: `Tests  380 passed (380)`; database `Tests  140 passed (140)`; SQL `total 299 checks, 1 failed` (main: 0 failed)
- database rules: `Files=75, Tests=5846`, `Result: PASS`
- importers: `1166 passed`
- notify: `Tests  292 passed (292)`; database `Tests  126 passed (126)`
- core 6, contracts 378, tokens 22, store text and age 82, ui-web 1405, ui-native 1366, site 38, all passed
- web: `Tests  2836 passed (2836)`
- phone: `Tests  1 failed | 2479 passed | 2 skipped (2482)`; that file again, twice: `Tests  15 passed (15)`
- type checks: `Tasks:    17 successful, 17 total`
- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 298.4 KB.`

## Done when

- Both files read, branch merged with main and pushed, each clash named: done, no clash.
- The four majors closed: yes.
- Bars found when asked for in plain words: yes for the plain words; no when a dish is named too (minor 1).
- Bars not offered unasked: yes when they are not mentioned; no when the person refuses them (major 1).
- Store answers true and complete: true but for the "Ask Tilly" row, because of major 1. Complete for Nilay's choice; Apple's ratings for Brazil, Korea and Vietnam are missing (minor 3).
- Tests, database tests, type checks, first-screen check: done.
- Report written: done.

## Known limits

- Tilly was tried on her written rules only. There was no model key, and I do not know which setting the live site uses.
- The real place data was not looked at.
- The brief gave this session a branch name that the repository's naming rule does not allow. I pushed only there, as told. Rename it when it lands.

## What is left

- Fix the 2 majors and the `b25_001` list, then run the whole agents suite and the ranking SQL checks, not only the tests beside the change.
- On main: fix `apps/api/src/modules/advisory/test/tilly.test.ts`, as the first check said.
- For Nilay: choose "Frequent" (18+) or "Infrequent" (13+) for alcohol in Apple's form. Until major 1 is fixed, "Infrequent" is harder to defend.
