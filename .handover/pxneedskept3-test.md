# pxneedskept3-test

Status: finished

## Run as
Effort: medium, as set in the brief. The model is reported in the session chat, not in this public file.

## What changed
Only two new files: this hand-over and `.review/pxneedskept3-test.md`. No code or test changed. `STATUS.md` was left as it is, since this check only runs tests.

## Tests run
- `needsKept.test.tsx` on d0d409558, three times. Each run: `Test Files  1 passed (1)`, `Tests  8 passed (8)`.
- The same file on 099d17f03 (not committed), the one named test: `Test Files  1 failed (1)`, `Tests  1 failed | 7 skipped (8)`. Run twice (the second to print the full received value), same counts.
- No other tests, and no full suite.

## Done when
- Shared packages built first: yes (through the package manager; `turbo` did not start here).
- (1) Three runs on d0d409558 all pass: yes.
- (2) The named test on 099d17f03 fails with shellfish missing: yes.
- Full expected and received values for every failure: yes, in the report.
- Report in `.review/pxneedskept3-test.md`, neutral words: yes.

## Known limits
- Run in a cloud container on Node 22.24.0, not on a phone or simulator.
- The branch for this session was set by the launcher and does not follow the repo's branch naming rule. Rename it when landing, as the repo rules describe for such branches.

## Left
Nothing for this check.
