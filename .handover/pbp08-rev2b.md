# Hand-over: pbp08, part rev2b (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pbp08-rev2b-a1-iohnav, cut from origin/oracle/pbp08 (753a1ff2)

## Result

Report: `.review/pbp08-r2.md`. Findings 3, blockers 0, majors 0. Tests: pass. Verdict: minors only.

- Major 1 (`WhatsAppSend.send`): fixed. All ten real senders listed and found; priced at marketing 0.0248 with utility
  0.004, both read from `rates.ts` by a test; the changed price assertion is not a weakening.
- Major 2 (check not run in the lean path): fixed for every package with code today (dry runs and a red wiring test
  confirm it; the cache hash changes with scanned code).
- New minors: the WhatsApp patterns miss reshaped or renamed calls (1); a brand-new service alone is not checked by the
  lean command, the limit fix2 named, which needs Nilay's call on rule 11 (2); a change only to
  `scripts/cost-map-check.mjs` runs no test (3).

## Checks run

- Cost map test in agents (35 passed), whatsapp-gateway, notify, payments, trust (1 passed each).
- `apps/api/test/cost-map.test.ts` ran with `TEST_DB_REUSE=1` (no database needed): 1 passed.
- agents typecheck and lint: pass.
- The agents check on a scratch worktree of main 7cc048bb with the fix files: 35 passed.
- Attacks and dry runs on untracked files, all removed; nothing from them committed.
- Not run: full suites, the api suite with its database, CI.

## Founder said

(nothing)
