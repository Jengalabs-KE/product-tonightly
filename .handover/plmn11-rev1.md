# plmn11 rev1 hand-over

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/plmn11-rev1-a1-02xoer, started from oracle/plmn11 at fd666e1. No earlier attempt to copy.

## Result

The report is in `.review/plmn11-r1.md`. Round 1 has 13 findings: 0 blockers, 1 major, 10 minors and 2 lows. Tests: pass. Verdict: fix needed.

- **Major (1):** `scripts/cost-map-check.mjs` now fails a passing run whenever `FORCE_COLOR` is set, because colour codes break the `Tests N passed` match. Proof: `FORCE_COLOR=1 node scripts/cost-map-check.mjs` exits 1 on 54 passing tests. The five wiring tests pass their own environment to the script. I could not check turbo here, because its binary would not start in this container. If turbo sets `FORCE_COLOR` in a terminal, the lean command fails for apps/api, notify, payments, trust and whatsapp, and this becomes a blocker.
- **Minors:** the script's new rules have no test; an apostrophe in a comment breaks `callWindow`; strings with `/*` or ` // ` hide a fetch from the network check; a ternary with the operators at the line ends hides a fetch; WhatsApp, alias, destructure and SDK gaps (and some harmless lines that now fail); Costed methods are matched by name only; `providers.ts` is allowed whole although the paid SMS adapter will go there; the Python scan is narrow.
- **The ten fix findings:** each has a stated answer under "The ten fix findings" in the report. 1, 2 and 9 are fixed. 3, 6 and 7 are fixed in part. 8 is fixed by method name only. 5 is fixed for model and tool calls. 10 is hardened, but has a regression and no test. 4 is not done, and the reason holds. The reasons for what was left (4, 6, 7, 10) hold. 7's alias and assignment gaps were not named.

## Tests run

All runs were wrapped in `timeout 900`. In `services/agents`: vitest 54 passed, tsc clean, eslint clean on the two files. At the root: `node scripts/cost-map-check.mjs` 54 passed. The five wiring tests ran through a root vitest run (6 files, 59 passed). A bad run with a temporary unlisted fetch fails correctly. turbo: not run (would not start here). No database tests apply.

`pnpm install --frozen-lockfile` exited 1 only because the esbuild and sharp build scripts were not approved. Every package was installed, and the tests ran.

## Files changed

- .review/plmn11-r1.md (new)
- .handover/plmn11-rev1.md (new)

The temporary probe files (`services/agents/test/zz-probe.test.ts`, `services/notify/src/zz-probe.ts`) were deleted and never committed.

## Founder said

Nothing typed in this session.
