# idecide-suggest-rev: hand-over

Status: finished

Task: first review of typed suggestions on an "I decide" plan (IDECIDE-SUGGEST). Report only. 23 Dec 2026.
Ran as: opus, effort high (as launched).

## Founder said

Nothing typed in this session.

## Result

`.review/idecide-suggest-r1.md`: 0 blockers, 2 majors, 9 minors. Tests: pass.

1. Major: when the organiser changes, the next organiser reads words the guest was told only the first one would see. A small change to one trigger closes it. No screen found does this today; the API does.
2. Major: "5 typed per guest" and "20 joins an hour" start again when a guest deletes their data. Main's new deletion and this branch meet here. The fix has a pattern in the code already (Ask Tilly's cap per plan).

The database step can be renumbered: nothing depends on the old number. Built and tested both ways. Look again at landing that no newer step changes `private.retention_sweep()` or `reports_target_table_check`.

## What changed

Two files: the report and this hand-over. No code, no merge pushed.

## Tests run

Branch `5ad3990ea` merged locally with main `ce05c6e89`.

- Types (contracts, api, web, admin) and lint (changed files): clean. Web production build: clean.
- Contracts: `Tests 354 passed (354)`.
- API with the database, 21 files in five runs: `58 passed (58)`, `121 passed (121)`, `37 passed (37)`, `48 passed (48)`, `17 passed (17)`.
- Web: `336 passed (336)` and `564 passed (564)`. Admin unit: `119 passed (119)`.
- Database tests: 11 files under the old number, 4 under a new one, none failed. The typed-words file: 43 ok.
- Browser walks on the real API: `8 passed (1.3m)`, `4 passed (39.1s)`.

## Done when

| Line | Result |
| --- | --- |
| Hand-over and task read, branch merged locally with main, not pushed | Done |
| What a guest can write and who sees it | Done: finding 1; the rest is right |
| Limits and abuse controls | Done: findings 2 and 3 |
| Report and removal | Done: findings 4, 6 and 7 |
| Deletion of a guest's data | Done: finding 5; "Delete my data" itself is right |
| No personal data to the wrong person | Finding 1 is the one case |
| Does anything depend on the old database number | No |
| Diff tests with the database, and type checks | Done, all pass |
| No steps to abuse anything in the report | Done |
| Counts and "Tests:" at the top of the report | Done |

## Known limits

- Not run: the full suites, the admin database tests, the phone app's tests, the first-screen size check.
- The local database ran without the sign-in and storage servers. These tests do not use them.

## For Nilay

1. How many typed texts may one plan take in all? The fix for finding 2 needs a number.
2. If a guest changes a text before the organiser can report it, should the desk still hear of it, without the words?

## Left

- A fix round for the two majors, then a second check.
- One thing on main, not from this branch: after a change of organiser, the new one's first name shows on the link without their yes.
