# pxpriv2-rev: check of pxpriv2, round 1 of 2

Status: finished
Ran as: the model named in the brief, effort high. No helpers.
Reviewed: `ec1d5e675`. Made-up data only, on a local throwaway database. No real database was touched.

## Result

Blockers 0, majors 1, minors 7 (2 of them low, 2 on main too). May it land: **no**, not before finding 1 is repaired or the owner confirms it as it is.

The major: an event entry that still waits for a person goes 12 months after it was sent, even when its night is still to come or somebody worked on it yesterday. The repair is two conditions in one function. It was tried and works.

## What changed

- `.review/pxpriv2-r1.md`: the report, with ready rows for docs/OPEN-ITEMS.md.
- This file. No code, no test and no other paper was changed.

## Tests run

| What | Count |
| --- | --- |
| database from zero | 171 steps, last `20261224090600` |
| all SQL tests | `files 81 tests 6015 failed 0` |
| the new SQL test on the database before the step | red, as it should be |
| `supabase/scripts/concurrency-check.sh` | 14 of 14 ok, `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| apps/api, 8 files that touch the clean-up or its tables | `Test Files 8 passed`, `Tests 130 passed` (three runs: 45, 59, 26) |

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local database was stopped.
- Every kind of entry just before and after, twice in a night, two runs at once: yes, report part 1.
- What must stay, what can stay for ever: yes, part 2.
- Rights, and the step over many rows: yes, part 3.
- From zero, over a filled database, new tests red without the change, older ones none weaker: yes, part 4.

## Known limits

- The SQL tests ran with the plain database client on four copies side by side, not with the usual command. Plans and counts were compared for each file.
- The rest of the API tests, and the WhatsApp, website and console tests, were not run.
- The branch names of this check and of the piece have a word that repo rule 8 forbids. The session gave them. Rename them when they land.

## Left

- Repair finding 1, then round 2.
- For the owner: is 12 months right for an entry that never became a listing, and should a refused one's contact wait for its own 12 months?
