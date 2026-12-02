# Hand-over: p9huddle rev1 (review round 1)

Status: finished
Model and effort: opus (Opus 5.5), high

## What I did

I reviewed `oracle/p9huddle` (c7642f7) against `main` at 1788b1b94, to the G0 spec on `origin/oracle/p7spec` (`docs/product/04`, `plan/12` sections 1.0 to 1.10). The report is `.review/p9huddle-r1.md`.

## Result

- Round 1: 12 findings. 0 blockers, 2 majors, 9 minors, 1 low.
- Verdict: **fix needed**.
- Tests: pass.

Major 1: picks are dropped when the vote opens. The spec's own example (B 3 picks, C 2 In) gives C instead of B.

Major 2: "everyone passes on everything" returns a winner and locks on it at K2. The spec says Tilly offers 2 new places instead.

## Checks run

- In `packages/huddle-engine`: typecheck, lint and tests pass (169 tests).
- `apps/api` typecheck passes.
- `apps/api` tests were not run. They need the Docker database, which this cloud session does not have.
- I ran 22 attack cases in a temporary test file, then deleted it. It was never committed.

## Files

- `.review/p9huddle-r1.md`
- `.handover/p9huddle-rev1.md`

## Founder said

(nothing)
