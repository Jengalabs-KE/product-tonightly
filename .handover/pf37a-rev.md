# pf37a-rev: review of account deletion completeness

Status: finished
Model: opus, effort: high
Branch: `claude/pf37a-rev-mc1krb`

## Result

Round 1: 0 blockers, 1 major, 6 minors. Not ready to land. The review is in `.review/pf37a-r1.md`.

The major: when the payer of an unfinished bill deletes their account or leaves the Plan, nobody can read that bill any more. The brief says the others keep reading it.

## What changed

- `.review/pf37a-r1.md` and this file. No product code was touched. The local merge was not pushed.

## Tests run

On a local merge with `origin/main` at `d77526244`:

- Database, all files: `Files=64, Tests=5362` `Result: PASS`
- API, five runs: `Tests  75 passed (75)`, `Tests  46 passed (46)`, `Tests  107 passed (107)`, `Tests  86 passed (86)`, `Tests  18 passed (18)`
- Contracts: `Tests  315 passed (315)`
- Web (`night`, `(guest)`): `Tests  372 passed (372)`
- Phone (`features/night`): `Tests  167 passed (167)`
- Typecheck: contracts, api, web and mobile exit 0
- First screen: `58 measured, 0 over 300.0 KB`

## Done when

- Independent review on a local merge, not pushed: yes.
- Every check in the brief done: yes, listed in the review.
- Tests in the brief run: yes, all pass.
- How to settle a merge conflict: yes. There is none today; the review says what to keep if one comes.
- `.review/pf37a-r1.md` written: yes.

## Known limits

- Finding 5 comes from reading the code. It was not run.
- No fix was tried.
- Not run: lint, the rest of the API, web and phone suites, a real phone, real file storage.
- `scripts/db-start.sh` stopped on this machine's Docker version when its network did not exist yet. The network was made by hand with the same localhost-only setting. Not part of this task.

## What is left

- Fix finding 1, then a second round.
- If "keep reading the bill" was meant for settled bills only, Nilay can say so, and no major is left.
- Findings 3, 4 and 7 are also on main. They can go in this fix or a later one.
