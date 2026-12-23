# pwfix-needs-chk hand-over

Status: finished

Ran as: the model and effort set in the brief. The model is not named here, because no AI vendor or tool may be named in a file.

## What changed

Only two files: `.review/pwfix-needs-chk.md` (the report) and this one. No code changed. The merge with `oracle/stack-1224d` was local and not pushed.

## Result

Blockers 0, majors 1, minors 4. Tests: pass.

- Walk major B is fixed: the limits are saved to the account and can be changed in Me.
- One privacy fault remains in the sign-up saves. It is unlikely in daily use. Details are held back.

## Tests run

- Phone: `Tests 402 passed (402)`, shell and place `Tests 382 passed (382)`, against the real server code `Tests 5 passed (5)`
- Server: `Tests 149 passed (149)`, `Tests 196 passed (196)`, `Tests 205 passed (205)`, consent switch `Tests 31 passed (31)`
- Contracts: `Tests 362 passed (362)`
- Type checks and lint of the changed files: clean.
- Extra local checks, not committed: 5 passed, 6 failed. Each failure is a finding in the report.

## Done when

- Limits saved and changeable: checked, yes.
- Nothing of one person's choices reaches another account on the phone: checked, not fully. Major 1.
- Nobody's limits filled in without their yes: checked, none are.
- Hunt for a fault like walk major A: done. One remains.
- Tests of changed files and neighbours, type checks: done.
- Report written, with no steps: done.

## Known limits

- No real phone and no browser walk.
- Whether the remaining fault is the walk's own major A is not known.

## What is left

- Fix major 1, and minor 1 with it. Then check again.
- Do not run the consent clean-up with `--delete` once this is live, until minor 3 is fixed.
