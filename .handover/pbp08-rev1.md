# pbp08 review, round 1: hand-over

Status: finished
Model and effort: opus, high
Branch: oracle/pbp08-rev1-a1 (from oracle/pbp08 at 93639270)
Started: 2026-12-04 00:44 EAT

## Result

Report: `.review/pbp08-r1.md`. 6 findings: 0 blockers, 1 major, 5 minors. Verdict: fix needed.

- The major: the check reads only `services/agents`, so paid calls in `apps/api` (page reader, speech to text, submission
  extraction) and the real WhatsApp sender in `services/whatsapp` are not in the map, and a new call there passes the test.
- The minors: discovery's nightly model step has no line; the network and paid-method patterns miss common code shapes;
  a one-line model call can borrow the next call's limits; three budgets and two rungs do not match the code or the ladder.
- The earned check (decision 144 (6)) passed: definition of done with a test per edge case, counts pasted, self-check.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts` (gate, `timeout 900`): `Tests  16 passed (16)`.
- `pnpm --filter @tonightly/agents typecheck` (gate, `timeout 900`): pass.
- Not run: the full package suite and lint (not in this brief's list). No GitHub Actions.

## Founder said

nothing
