# pt3a-onechk hand-over

Status: finished
Model and effort: as the brief set them, effort high. The model is named in the session's chat report, not in git.

## In short

The last fix of pt3a is good. 0 blockers, 0 majors, 4 minors, all four carried over from the check before. The report is `.review/pt3a-onechk.md`.

## What changed

- `.review/pt3a-onechk.md`: the report.
- `.handover/pt3a-onechk.md`: this file.
- No code. The merge of `claude/pt3a-onefix-waq0ty` (961bbe65c) with `main` (40d5c1d1a) was local and is not pushed.

## Tests run, on the merged tree

- `apps/api`, all, in four parts:
  - `Tests  504 passed | 1 expected fail (505)`
  - `Tests  370 passed | 5 expected fail (375)`
  - `Tests  1 failed | 503 passed | 4 expected fail (508)`
  - `Tests  508 passed (508)`
- The one failure is in `plans-late-close.test.ts`. Alone, merged: `Tests  1 failed | 32 passed (33)`. On `main` alone: `Tests  1 failed | 32 passed (33)`, the same test and message.
- `my-data.test.ts`: `Tests  30 passed (30)`
- `test/guests`: `Tests  152 passed (152)`
- Modules: takes `143 passed (143)`, ask `118 passed (118)`, seen `20 passed (20)`, whatsapp `82 passed (82)`, whatsapp/test-offline `29 passed (29)`, freshness `20 passed (20)`, editorial `6 passed (6)`, advisory `39 passed (39)`, consents `31 passed (31)`
- Database tests, three files: `Files=3, Tests=1953`, `Result: PASS`
- `infra/monitoring/test.sh`: `Result: 91 passed, 0 failed`. `infra/staging/test-staging.sh`: exit 0, 165 ok, 0 FAIL
- Type check of `apps/api`: exit 0

## Done when

- The major of the last check is closed: yes
- Only the test file changed beyond the merge and the step number: yes. One README line names the step's file, and it follows the number
- The API tests, all modules included, pass or fail only as on `main`: yes
- Report only, with the counts and "Tests: pass/fail" at the top: yes
- The merge is not pushed: yes

## Known limits

- `main` moved to 909259897 during the check (web pages only). The merge with it is clean; the tests were not run again there.
- The other database tests, `test-backup.sh`, `services/ingest` and the other packages' tests were not run again.
- The cause of the failing `plans-late-close` test was not looked for. It is already in `docs/OPEN-ITEMS.md`.
- `STATUS.md` is not changed here: the merge session updates it when this lands.

## What is left

- Land `claude/pt3a-onefix-waq0ty`.
- The four minors in the report, and round 1's minors 5 to 12.
- The steps for a person on the server, before backups run ("For landing" in the last check's report).
