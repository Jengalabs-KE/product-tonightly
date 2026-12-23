Round: one short check of the last fix
Blockers: 0
Majors: 0
Minors: 4 (all carried over from the last check, none new)
Tests: pass (one API test fails, and it fails the same on `main` alone)

Reviewed: `claude/pt3a-onefix-waq0ty` at 961bbe65c, merged locally with `main` at 40d5c1d1a (merge not pushed, no conflicts). This session did not write the code.

`main` moved to 909259897 during the check. That step changes web pages only, no file this work touches, and the merge with it is also clean. The tests were not run again there.

In short: the major is closed, the fix touched only what it should, and it breaks nothing in the API. It can land.

## Is the major of the last check closed? Yes

The major: `apps/api/test/guests/my-data.test.ts` went red, because a deleted guest's ID is now kept on purpose in `private.guest_deletion_list`.

| What I checked | What I saw |
| --- | --- |
| The fixed test file on the merged tree | 30 passed |
| `main`'s old test file on the same database | 13 failed, 17 passed: the major was real, and the fix is what closes it |
| The ID may be in the deletion list only | Yes. The test expects that one table and no other |
| The name, words and token may be nowhere, the list included | Yes. The list is not left out of any search |
| Does the test still catch a leak? | Yes. In a throwaway database I made a deletion leave the guest's name in one extra table: 12 of 30 fail |

## Did only the test file change? Yes

I made the fix branch's own merge again. The result is the same, file for file, so nothing was slipped into it. After that merge the branch changes:

- `apps/api/test/guests/my-data.test.ts`: the fix.
- The database step, now `20261224020600_pt3a_01_deletion_list.sql`: a rename, content 100% the same.
- `infra/monitoring/README.md`: one line, the file name of that step. It belongs to the new number.
- Its own hand-over note.

Against `main`, the test file is the only TypeScript file this work changes.

## Findings

None new. These four are the last check's findings 2 to 5. The fix was not asked to close them. I read the lines again: all four are still there.

1. [minor] infra/monitoring/deletion-list.sh, docs/runbooks/restore.md **A guest who joined again after a link reset and then deleted their data can come back after a restore, and nothing says so.**
2. [minor] docs/legal/19-tester-privacy-check.md:12, :78, :79, :247, docs/runbooks/takedown-drill.md:116 **These pages still state the old backup rules.**
3. [minor] apps/web/app/(guest)/_components/guest/MyData.tsx:62 **The page that tells a guest what stays does not name the new list.** The wording is Nilay's.
4. [minor] infra/monitoring/crontab.example:20 **The comment says the nightly job "prunes only that folder".** It also removes old deploy dumps from the folder above.

Round 1's minors 5 to 12 are also still open. As before, they are not counted here.

## Already on `main`, not from this work

- `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Failed 3 of 3 times on the merged tree and 2 of 2 on `main` alone, with the same message. I ran it at about 21:00 Nairobi time. `docs/OPEN-ITEMS.md` already lists this file as failing in the evening. That entry counts nine tests; I saw one. I did not look for the cause.
- The two WhatsApp tests that the fix's hand-over names as failing on `main` pass now. `main` changed both test files since.

## Tests run, on the merged tree

Every database was built from all 144 steps, with the new number. `main` alone has 143.

| What | Result |
| --- | --- |
| `apps/api`, all 145 files, in four parts | 1,885 passed, 1 failed (above), 10 expected failures |
| `apps/api/test/guests`, again alone | `Test Files  10 passed (10)`, `Tests  152 passed (152)` |
| takes | `Tests  143 passed (143)` |
| ask | `Tests  118 passed (118)` |
| seen | `Tests  20 passed (20)` |
| whatsapp | `Tests  82 passed (82)` |
| whatsapp/test-offline, with a scratch database | `Tests  29 passed (29)` |
| whatsapp/test-offline, without one | `Tests  20 passed, 9 skipped (29)` |
| freshness | `Tests  20 passed (20)` |
| editorial | `Tests  6 passed (6)` |
| advisory | `Tests  39 passed (39)` |
| consents | `Tests  31 passed (31)` |
| Database tests: deletion list, guest deletion, coverage | `Files=3, Tests=1953`, `Result: PASS` |
| `infra/staging/test-staging.sh` | exit 0, 165 ok, 0 FAIL |
| `infra/monitoring/test.sh` | `Result: 91 passed, 0 failed` |
| Type check of `apps/api` | exit 0 |
| Lint of the changed test file | clean |

Not run: the other database tests, `infra/monitoring/test-backup.sh`, `services/ingest`, and the other packages' own tests. The last check ran the first three on the earlier merge, and all passed.

## For landing

- `20261224020600` is the last step on the merged tree, and no pushed branch uses the same number. Three pushed branches hold 020300, 020400 and 020500. I read which functions they change: none replaces one that this work adds or changes.
- The steps for a person on the server are in `.review/pt3a-lastchk.md` on `claude/pt3a-lastchk-review-e8ulpn`, "For landing". They have not changed.

Verdict: clean, ready to land
