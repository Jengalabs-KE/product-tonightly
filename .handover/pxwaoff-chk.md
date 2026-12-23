# pxwaoff-chk: check of WhatsApp off reaching the gateway

Status: finished
Model and effort: as set in the brief (effort high)

## Founder said

(nothing)

## Result

No blockers, 3 majors, 2 minors. Tests: pass. Full report: `.review/pxwaoff-chk.md`.

The change is right and can land. **Do not merge the branch as it is:** cherry-pick `0cbb97084`, `8e1c965da` and `18a01f256` onto the stack. A plain merge gives conflicts and brings a migration in twice, which stops the deploy.

## What changed

Only this file and `.review/pxwaoff-chk.md`. No product code. The merge was local and was not pushed.

## Tests

On the merge of `18a01f256` with `oracle/stack-1224d` (`7debf0ce3`):
- WhatsApp in the API: `Tests  20 passed (20)`, `Tests  25 passed (25)`, `Tests  50 passed (50)`
- Consents: `Tests  41 passed (41)`; unit: `Tests  31 passed (31)`
- WhatsApp without a database: `Tests  28 passed | 9 skipped (37)`; the skipped file on a scratch database: `Tests  9 passed (9)`
- WhatsApp service: `Tests  870 passed (870)`
- Database tests: `Files=6, Tests=2334`, `Result: PASS`
- Type checks and lint of what changed: clean
- My own test, not in git: `Tests  25 passed (25)`; without the change: `Tests  17 failed | 8 passed (25)`

## Done when

- Hand-over read, branch merged locally with the stack, not pushed: yes.
- Off in Settings reaches the gateway for every way a person joined: yes for all 9 live ways. No for the 1:1 plan flow, which is off in production.
- Nothing is sent afterwards: yes.
- Retries end safely: they end. After the sixth failed try the person keeps getting messages until the clean-up is run by hand. This is old.
- Nobody else's consent changes: yes.
- Tests of the changed files and neighbours, database tests, type checks: yes.
- Report with blockers, majors, minors and tests: yes.

## Known limits

- Sent to a stand-in for WhatsApp, never to the real service.
- The 1:1 plan flow was tried with its own database step added by hand to a scratch database.
- The suggested fixes were not tried.

## Left

- Landing, by the orchestrator.
- A small job: an off job is tried again until it works (finding 2).
- Before `WA_PEOPLE_FLOW=1`: finding 3.
- The two minors, when someone is next in those files.
