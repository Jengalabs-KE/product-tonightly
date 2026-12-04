# Hand-over: pbp08 rev2 (review round 1)

Status: finished
Model and effort I ran as: opus, high

What I did: reviewed oracle/pbp08 (a83326d4) against main (5f50a40d) and the plan row `pbp08`, and wrote
`.review/pbp08-r1.md` anew as round 1 (it replaces the earlier rev1 report, which I read first).
- Earned check: passed (definition of done with a test per edge case, full lint, typecheck and test counts, self-check
  with known limits).
- Old major (scan read only the agents package): fixed for what it asked. Evidence in the report.
- Attack on the fix: 15 made-up unlisted calls on a scratch copy; only the control in `services/agents/src` was caught.
- Merge with main: the two files on a scratch checkout of origin/main still pass (25 of 25).
- Result: 9 findings, 0 blockers, 2 majors (the WhatsApp line's callers and price; the widened check does not run in
  the lean test path when only apps/api or other services change), 7 minors (old minors 2 to 6 still hold, plus scan
  scope and helper depth). Verdict: fix needed.

What ran (scratch worktrees in the session scratchpad, nothing committed from them):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: `Tests  25 passed (25)`
- `pnpm --filter @tonightly/agents typecheck`: pass
- `pnpm --filter @tonightly/agents lint`: pass
- `turbo run test --filter='...[HEAD]' --dry=json` (dry run only, nothing executed) to check which packages the lean
  command picks.
No GitHub Actions run or changed. Files changed: `.review/pbp08-r1.md`, `.handover/pbp08-rev2.md`.

## Founder said

nothing
