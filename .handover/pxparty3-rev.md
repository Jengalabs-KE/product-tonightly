# pxparty3-rev: check of pxparty3, round 1 of 2

Status: finished

Ran as: opus, effort high asked for by the brief. The session's own setting for effort could not be read from inside.

Reviewed: 9bb9297c1 against 55539472e and main at 62f5eddc1. The report is `.review/pxparty3-r1.md`.

## Result

- May it land: yes. Blockers 0, majors 1, minors 1. Both are older than this change. The minor is on main too. The major is not: it came with 55539472e, the starting point.
- The major: more people can be let in than the host's limit, when places that stopped counting for a while count again. It must be fixed before parties are switched on.

## What changed

- `.review/pxparty3-r1.md` and this file. No code. The two rows for `docs/OPEN-ITEMS.md` are in the report, not added.

## Tests run (on 9bb9297c1; database built from all 171 migrations)

    API, test/parties:                 Test Files  5 passed (5)   Tests  79 passed (79)
    Web, party tests:                  Test Files  7 passed (7)   Tests  158 passed (158)
    Phone, src/features/party:         Test Files  6 passed (6)   Tests  91 passed (91)
    Shared package, parties switch:    Test Files  1 passed (1)   Tests  2 passed (2)

- 160 pairs of answers at the same moment: 0 with too many places, 0 with a wrong sentence.
- The new tests are red without their change. The counts are in the report.
- The site's one privacy test file was tried with the wrong runner and found no tests. The change does not touch the site.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The database and the copies made for this check are gone.

## Known limits

- No browser, phone or old build was opened. More under "Not checked:" in the report.
- The assigned branch does not follow the repository's branch naming rule. It was used as assigned.

## What is left

- Land pxparty3. 55539472e is 6 commits ahead of main, so those come along, and the major with them. Parties are off.
- Add the two rows, and plan the fix of the major.
